import { Hono } from 'hono';
import { requireAuth } from '../middlewares/auth.js';
import { optimizeAndSaveImage } from '../services/image.service.js';

const uploadRouter = new Hono();
uploadRouter.use('*', requireAuth);

uploadRouter.post('/', async (c) => {
  try {
    const body = await c.req.parseBody();
    const file = body['file'] || body['attachment'];

    if (!file || typeof file === 'string') {
      return c.json({ error: 'No valid file uploaded' }, 400);
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const result = await optimizeAndSaveImage(buffer, file.name || 'attachment.jpg');

    return c.json({ url: result.url }, 201);
  } catch (err) {
    console.error('File upload error:', err);
    return c.json({ error: err.message || 'Failed to upload file' }, 500);
  }
});

export default uploadRouter;
