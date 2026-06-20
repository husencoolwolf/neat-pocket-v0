import { Hono } from 'hono';
import { requireAuth } from '../middlewares/auth.js';
import { Label } from '../models/label.js';

const labelRouter = new Hono();
labelRouter.use('*', requireAuth);

labelRouter.get('/', async (c) => {
  try {
    const userId = c.get('userId');
    const labels = await Label.find({ userId });
    return c.json({ data: labels });
  } catch (e) {
    return c.json({ error: e.message }, 500);
  }
});

labelRouter.post('/', async (c) => {
  try {
    const userId = c.get('userId');
    const body = await c.req.json();
    if (!body.name) {
      return c.json({ error: 'Missing name' }, 400);
    }
    const label = new Label({ userId, name: body.name, color: body.color || '#6366f1' });
    await label.save();
    return c.json(label, 201);
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

labelRouter.put('/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const body = await c.req.json();
    const label = await Label.findOneAndUpdate({ _id: id, userId }, body, { new: true });
    if (!label) return c.json({ error: 'Label not found' }, 404);
    return c.json(label);
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

labelRouter.delete('/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const res = await Label.deleteOne({ _id: id, userId });
    if (res.deletedCount === 0) return c.json({ error: 'Label not found' }, 404);
    return c.json({ status: 'success' });
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

export default labelRouter;
