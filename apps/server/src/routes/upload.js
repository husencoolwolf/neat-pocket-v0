import { Hono } from 'hono';
import { requireAuth } from '../middlewares/auth.js';
import { optimizeAndSaveImage } from '../services/image.service.js';

const uploadRouter = new Hono();
uploadRouter.use('*', requireAuth);

/**
 * Handles image file upload, optimizes it to WebP, creates an Attachment record for the authenticated user,
 * and returns attachment metadata and streaming URLs.
 *
 * @param {import('hono').Context} c - Hono context object.
 * @returns {Promise<Response>} HTTP 201 response with attachment details or error response.
 */
uploadRouter.post('/', async (c) => {
  try {
    const body = await c.req.parseBody();
    const file = body['file'] || body['attachment'];

    if (!file || typeof file === 'string') {
      return c.json({ error: 'No valid file uploaded' }, 400);
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const userId = c.get('userId');
    const result = await optimizeAndSaveImage(buffer, file.name || 'attachment.jpg', userId);

    return c.json({
      data: {
        _id: result.attachment?._id,
        filename: result.attachment?.filename,
        storedFilename: result.storedFilename,
        size: result.attachment?.size,
        viewUrl: result.url,
        downloadUrl: `/api/attachments/${result.attachment?._id}/download`
      }
    }, 201);
  } catch (err) {
    console.error('File upload error:', err);
    return c.json({ error: err.message || 'Failed to upload file' }, 500);
  }
});

export default uploadRouter;
