import { Hono } from 'hono';
import { requireAuth } from '../middlewares/auth.js';
import { PaymentMethod } from '../models/payment_method.js';

const pmRouter = new Hono();
pmRouter.use('*', requireAuth);

pmRouter.get('/', async (c) => {
  try {
    const userId = c.get('userId');
    const methods = await PaymentMethod.find({ userId });
    return c.json({ data: methods });
  } catch (e) {
    return c.json({ error: e.message }, 500);
  }
});

pmRouter.post('/', async (c) => {
  try {
    const userId = c.get('userId');
    const body = await c.req.json();
    if (!body.name) {
      return c.json({ error: 'Missing name' }, 400);
    }

    if (body.isDefault) {
      await PaymentMethod.updateMany({ userId }, { isDefault: false });
    }

    const pm = new PaymentMethod({ userId, name: body.name, isDefault: !!body.isDefault });
    await pm.save();
    return c.json(pm, 201);
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

pmRouter.put('/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const body = await c.req.json();

    if (body.isDefault) {
      await PaymentMethod.updateMany({ userId }, { isDefault: false });
    }

    const pm = await PaymentMethod.findOneAndUpdate({ _id: id, userId }, body, { new: true });
    if (!pm) return c.json({ error: 'Payment method not found' }, 404);
    return c.json(pm);
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

pmRouter.delete('/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const res = await PaymentMethod.deleteOne({ _id: id, userId });
    if (res.deletedCount === 0) return c.json({ error: 'Payment method not found' }, 404);
    return c.json({ status: 'success' });
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

export default pmRouter;
