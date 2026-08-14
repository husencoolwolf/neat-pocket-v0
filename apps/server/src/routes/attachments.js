import { Hono } from 'hono';
import fs from 'fs';
import { Readable } from 'stream';
import path from 'path';
import mongoose from 'mongoose';
import { requireAuth } from '../middlewares/auth.js';
import { Attachment } from '../models/attachment.js';

const attachmentRouter = new Hono();

attachmentRouter.use('*', requireAuth);

/**
 * Streams attachment file inline for viewing.
 * Verifies user ownership before streaming file from public/uploads.
 *
 * @param {import('hono').Context} c - Hono context object.
 * @returns {Promise<Response>} HTTP response streaming file content inline or error JSON.
 */
attachmentRouter.get('/:id/view', async (c) => {
  const id = c.req.param('id');
  const userId = c.get('userId');

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return c.json({ error: 'Attachment not found' }, 404);
  }

  const attachment = await Attachment.findById(id);
  if (!attachment) {
    return c.json({ error: 'Attachment not found' }, 404);
  }

  if (!attachment.userId.equals(userId)) {
    return c.json({ error: 'Attachment not found' }, 404);
  }

  const filePath = path.join(process.cwd(), 'public', 'uploads', attachment.storedFilename);
  if (!fs.existsSync(filePath)) {
    return c.json({ error: 'Attachment file not found' }, 404);
  }

  const nodeStream = fs.createReadStream(filePath);
  const webStream = Readable.toWeb(nodeStream);

  c.header('Content-Type', attachment.mimeType || 'image/webp');
  c.header('Content-Disposition', `inline; filename="${encodeURIComponent(attachment.filename)}"`);

  return c.body(webStream);
});

/**
 * Streams attachment file as an attachment download.
 * Verifies user ownership before streaming file from public/uploads.
 *
 * @param {import('hono').Context} c - Hono context object.
 * @returns {Promise<Response>} HTTP response streaming file as download attachment or error JSON.
 */
attachmentRouter.get('/:id/download', async (c) => {
  const id = c.req.param('id');
  const userId = c.get('userId');

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return c.json({ error: 'Attachment not found' }, 404);
  }

  const attachment = await Attachment.findById(id);
  if (!attachment) {
    return c.json({ error: 'Attachment not found' }, 404);
  }

  if (!attachment.userId.equals(userId)) {
    return c.json({ error: 'Attachment not found' }, 404);
  }

  const filePath = path.join(process.cwd(), 'public', 'uploads', attachment.storedFilename);
  if (!fs.existsSync(filePath)) {
    return c.json({ error: 'Attachment file not found' }, 404);
  }

  const nodeStream = fs.createReadStream(filePath);
  const webStream = Readable.toWeb(nodeStream);

  c.header('Content-Type', 'application/octet-stream');
  c.header('Content-Disposition', `attachment; filename="${encodeURIComponent(attachment.filename)}"`);

  return c.body(webStream);
});

export default attachmentRouter;
