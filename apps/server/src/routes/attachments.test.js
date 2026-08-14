import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import app from '../index.js';
import { User } from '../models/user.js';
import { Attachment } from '../models/attachment.js';
import { connectDB, disconnectDB } from '../lib/db.js';
import { generateTokens } from '../services/auth.service.js';

describe('Attachments Routes Integration', () => {
  let user1Token;
  let user1Id;
  let user2Token;
  let user2Id;
  let attachment1;
  let testFilePath1;
  const testFilename1 = 'test_sample_image.webp';
  const originalFilename1 = 'sample invoice.jpg';

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await Attachment.deleteMany({});

    // Create User 1 (Owner)
    const user1 = await User.create({
      name: 'Owner User',
      email: 'owner@example.com',
      passwordHash: 'hashedpwd123'
    });
    user1Id = user1._id.toString();
    user1Token = generateTokens(user1Id).accessToken;

    // Create User 2 (Other User)
    const user2 = await User.create({
      name: 'Other User',
      email: 'other@example.com',
      passwordHash: 'hashedpwd123'
    });
    user2Id = user2._id.toString();
    user2Token = generateTokens(user2Id).accessToken;

    // Ensure public/uploads directory exists
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    // Create dummy image file on disk
    testFilePath1 = path.join(uploadsDir, testFilename1);
    fs.writeFileSync(testFilePath1, Buffer.from('fake webp image binary content'));

    // Create Attachment record in DB owned by User 1
    attachment1 = await Attachment.create({
      userId: user1._id,
      filename: originalFilename1,
      storedFilename: testFilename1,
      mimeType: 'image/webp',
      size: 32
    });
  });

  afterAll(async () => {
    // Clean up created file from disk
    if (fs.existsSync(testFilePath1)) {
      fs.unlinkSync(testFilePath1);
    }
    await Attachment.deleteMany({});
    await User.deleteMany({});
    await disconnectDB();
  });

  describe('GET /api/attachments/:id/view', () => {
    it('returns HTTP 200 and Content-Disposition: inline; filename="..." header', async () => {
      const res = await app.request(`/api/attachments/${attachment1._id}/view`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${user1Token}`
        }
      });

      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('image/webp');
      const contentDisp = res.headers.get('content-disposition');
      expect(contentDisp).toBeDefined();
      expect(contentDisp).toContain('inline;');
      expect(contentDisp).toContain(`filename="${encodeURIComponent(originalFilename1)}"`);

      const content = await res.text();
      expect(content).toBe('fake webp image binary content');
    });

    it('returns 401 if unauthenticated', async () => {
      const res = await app.request(`/api/attachments/${attachment1._id}/view`, {
        method: 'GET'
      });
      expect(res.status).toBe(401);
    });

    it('returns 404 if user does not own the attachment', async () => {
      const res = await app.request(`/api/attachments/${attachment1._id}/view`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${user2Token}`
        }
      });
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.error).toBe('Attachment not found');
    });
  });

  describe('GET /api/attachments/:id/download', () => {
    it('returns HTTP 200 and Content-Disposition: attachment; filename="..." header', async () => {
      const res = await app.request(`/api/attachments/${attachment1._id}/download`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${user1Token}`
        }
      });

      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/octet-stream');
      const contentDisp = res.headers.get('content-disposition');
      expect(contentDisp).toBeDefined();
      expect(contentDisp).toContain('attachment;');
      expect(contentDisp).toContain(`filename="${encodeURIComponent(originalFilename1)}"`);

      const content = await res.text();
      expect(content).toBe('fake webp image binary content');
    });

    it('returns 404 if user does not own the attachment', async () => {
      const res = await app.request(`/api/attachments/${attachment1._id}/download`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${user2Token}`
        }
      });
      expect(res.status).toBe(404);
    });
  });

  describe('404 Responses for missing attachment ID or file missing on disk', () => {
    it('returns 404 when attachment ID does not exist in DB', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const res = await app.request(`/api/attachments/${nonExistentId}/view`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${user1Token}`
        }
      });
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.error).toBe('Attachment not found');
    });

    it('returns 404 when attachment ID is invalid format', async () => {
      const res = await app.request('/api/attachments/invalid-id/view', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${user1Token}`
        }
      });
      expect(res.status).toBe(404);
    });

    it('returns 404 when attachment record exists in DB but file is missing on disk', async () => {
      // Create Attachment record with a storedFilename that does not exist on disk
      const missingFileAttachment = await Attachment.create({
        userId: user1Id,
        filename: 'missing.jpg',
        storedFilename: 'non_existent_file_999.webp',
        mimeType: 'image/webp',
        size: 100
      });

      const res = await app.request(`/api/attachments/${missingFileAttachment._id}/view`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${user1Token}`
        }
      });
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.error).toBe('Attachment file not found');
    });
  });

  describe('POST /api/upload', () => {
    it('uploads file, creates Attachment record, and returns enriched data with downloadUrl', async () => {
      const formData = new FormData();
      const pngBuffer = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082', 'hex');
      const file = new File([pngBuffer], 'receipt_test.png', { type: 'image/png' });
      formData.append('file', file);

      const res = await app.request('/api/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${user1Token}`
        },
        body: formData
      });

      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.data).toBeDefined();
      expect(json.data._id).toBeDefined();
      expect(json.data.filename).toBe('receipt_test.png');
      expect(json.data.storedFilename).toMatch(/\.webp$/);
      expect(json.data.size).toBeGreaterThan(0);
      expect(json.data.viewUrl).toBe(`/api/attachments/${json.data._id}/view`);
      expect(json.data.downloadUrl).toBe(`/api/attachments/${json.data._id}/download`);

      // Cleanup uploaded file from disk
      const uploadedFilePath = path.join(process.cwd(), 'public', 'uploads', json.data.storedFilename);
      if (fs.existsSync(uploadedFilePath)) {
        fs.unlinkSync(uploadedFilePath);
      }
    });
  });
});
