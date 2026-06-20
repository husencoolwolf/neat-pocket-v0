import { Hono } from 'hono';
import { requireAuth } from '../middlewares/auth.js';
import { Pocket } from '../models/pocket.js';
import { PocketEntry } from '../models/pocket_entry.js';
import { createTransaction } from '../services/finance.service.js';

const pocketRouter = new Hono();
pocketRouter.use('*', requireAuth);

pocketRouter.get('/', async (c) => {
  try {
    const userId = c.get('userId');
    const pockets = await Pocket.find({ userId });
    return c.json({ data: pockets });
  } catch (e) {
    return c.json({ error: e.message }, 500);
  }
});

pocketRouter.post('/', async (c) => {
  try {
    const userId = c.get('userId');
    const body = await c.req.json();
    if (!body.name || !body.kind) {
      return c.json({ error: 'Missing name or kind' }, 400);
    }

    if (body.isDefault) {
      await Pocket.updateMany({ userId }, { isDefault: false });
    }

    const pocket = new Pocket({ userId, ...body });
    await pocket.save();
    return c.json(pocket, 201);
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

pocketRouter.put('/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const body = await c.req.json();

    if (body.isDefault) {
      await Pocket.updateMany({ userId }, { isDefault: false });
    }

    const pocket = await Pocket.findOneAndUpdate({ _id: id, userId }, body, { new: true });
    if (!pocket) return c.json({ error: 'Pocket not found' }, 404);
    return c.json(pocket);
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

pocketRouter.delete('/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const res = await Pocket.deleteOne({ _id: id, userId });
    if (res.deletedCount === 0) return c.json({ error: 'Pocket not found' }, 404);
    return c.json({ status: 'success' });
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

pocketRouter.get('/summary', async (c) => {
  try {
    const userId = c.get('userId');
    const pockets = await Pocket.find({ userId });
    let totalBalance = 0;
    pockets.forEach(p => {
      totalBalance += p.currentBalance;
    });
    return c.json({ totalBalance, count: pockets.length });
  } catch (e) {
    return c.json({ error: e.message }, 500);
  }
});

pocketRouter.get('/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const pocket = await Pocket.findOne({ _id: id, userId });
    if (!pocket) return c.json({ error: 'Pocket not found' }, 404);
    return c.json(pocket);
  } catch (e) {
    return c.json({ error: e.message }, 500);
  }
});

pocketRouter.get('/:id/entries', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const entries = await PocketEntry.find({ pocketId: id, userId }).sort({ date: -1 });
    return c.json({ data: entries });
  } catch (e) {
    return c.json({ error: e.message }, 500);
  }
});

pocketRouter.post('/:id/topup', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const body = await c.req.json();
    if (!body.amountIdr) return c.json({ error: 'Missing amountIdr' }, 400);

    const result = await createTransaction({
      userId,
      type: 'saving',
      amount: body.amountIdr,
      category: 'Savings',
      note: body.note || 'Pocket Topup',
      date: body.date,
      pocketId: id
    });
    return c.json(result, 201);
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

export default pocketRouter;
