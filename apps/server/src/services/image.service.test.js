import { describe, it, expect, vi, beforeEach } from 'vitest';

// Use vi.hoisted to declare mocks that must be available before modules are imported.
const { mockSharp, mockWebp, mockToFile, mockAttachmentCreate } = vi.hoisted(() => {
  const toFile = vi.fn().mockResolvedValue({ size: 12345 });
  const webp = vi.fn().mockReturnValue({ toFile });
  const sharp = vi.fn().mockReturnValue({ webp });
  const attachmentCreate = vi.fn().mockImplementation((data) =>
    Promise.resolve({
      _id: '64a7c967b2bf24fd4005058d',
      ...data
    })
  );
  return {
    mockSharp: sharp,
    mockWebp: webp,
    mockToFile: toFile,
    mockAttachmentCreate: attachmentCreate
  };
});

// Mock fs/promises so we don't write files during unit testing
vi.mock('fs/promises', () => {
  return {
    default: {
      mkdir: vi.fn().mockResolvedValue(undefined),
      writeFile: vi.fn().mockResolvedValue(undefined)
    }
  };
});

vi.mock('sharp', () => {
  return {
    default: mockSharp
  };
});

vi.mock('../models/attachment.js', () => {
  return {
    Attachment: {
      create: mockAttachmentCreate
    }
  };
});

// Import the service after hoisting and mocking setup
import { generateUniqueWebpFilename, optimizeAndSaveImage } from './image.service.js';

describe('Image Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('generateUniqueWebpFilename', () => {
    it('should generate a filename matching the expected regex with userId', () => {
      const userId = '64a7c967b2bf24fd4005058c';
      const filename = generateUniqueWebpFilename('my_receipt.jpg', userId);

      expect(filename).toMatch(/^64a7c967b2bf24fd4005058c_\d+_[a-f0-9-]+\.webp$/);
    });

    it('should default userPrefix to user when userId is not provided', () => {
      const filename = generateUniqueWebpFilename('my_receipt.jpg');

      expect(filename).toMatch(/^user_\d+_[a-f0-9-]+\.webp$/);
    });
  });

  describe('optimizeAndSaveImage', () => {
    it('should optimize and save image returning storedFilename and public URL without userId', async () => {
      const dummyBuffer = Buffer.from('dummy image content');
      const originalFilename = 'test-image.png';

      const result = await optimizeAndSaveImage(dummyBuffer, originalFilename);

      // Assert returns webp formatted storedFilename and public URL
      expect(result).toBeDefined();
      expect(result.attachment).toBeNull();
      expect(result.storedFilename).toMatch(/\.webp$/);
      expect(result.url).toMatch(/^\/uploads\/.*\.webp$/);
      expect(result.url).toBe(`/uploads/${result.storedFilename}`);

      // Verify sharp was called correctly
      expect(mockSharp).toHaveBeenCalledWith(dummyBuffer);
      expect(mockWebp).toHaveBeenCalledWith({ quality: 80 });
      expect(mockToFile).toHaveBeenCalled();

      // Verify destination path was passed to toFile
      const callArgs = mockToFile.mock.calls[0];
      expect(callArgs[0]).toContain('public/uploads');
      expect(callArgs[0]).toContain(result.storedFilename);
    });

    it('should create Attachment record and return attachment, storedFilename, and view url when userId is provided', async () => {
      const dummyBuffer = Buffer.from('dummy image content');
      const userId = '64a7c967b2bf24fd4005058c';
      const originalFilename = 'receipt.jpg';

      const result = await optimizeAndSaveImage(dummyBuffer, originalFilename, userId);

      expect(mockAttachmentCreate).toHaveBeenCalledWith({
        userId: '64a7c967b2bf24fd4005058c',
        filename: 'receipt.jpg',
        storedFilename: result.storedFilename,
        mimeType: 'image/webp',
        size: dummyBuffer.length
      });

      expect(result).toHaveProperty('attachment');
      expect(result.attachment).toBeDefined();
      expect(result.attachment._id).toBe('64a7c967b2bf24fd4005058d');
      expect(result).toHaveProperty('storedFilename');
      expect(result.storedFilename).toMatch(/^64a7c967b2bf24fd4005058c_\d+_[a-f0-9-]+\.webp$/);
      expect(result.url).toBe('/api/attachments/64a7c967b2bf24fd4005058d/view');
    });

    it('should handle originalFilename with path parts safely when creating Attachment record', async () => {
      const dummyBuffer = Buffer.from('dummy image content');
      const userId = '64a7c967b2bf24fd4005058c';
      const originalFilename = '../../../bad/path/receipt.jpg';

      const result = await optimizeAndSaveImage(dummyBuffer, originalFilename, userId);

      expect(mockAttachmentCreate).toHaveBeenCalledWith({
        userId: '64a7c967b2bf24fd4005058c',
        filename: 'receipt.jpg',
        storedFilename: result.storedFilename,
        mimeType: 'image/webp',
        size: dummyBuffer.length
      });

      expect(result.storedFilename).toMatch(/\.webp$/);
      expect(result.storedFilename).not.toContain('..');
      expect(result.storedFilename).not.toContain('/');
    });
  });
});

