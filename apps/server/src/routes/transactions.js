import { Hono } from 'hono';
import { requireAuth } from '../middlewares/auth.js';
import { createTransaction, deleteTransaction } from '../services/finance.service.js';
import { Transaction } from '../models/transaction.js';

const txRouter = new Hono();
txRouter.use('*', requireAuth);

txRouter.get('/', async (c) => {
  try {
    const userId = c.get('userId');
    const page = parseInt(c.req.query('page') || '1', 10);
    const limit = parseInt(c.req.query('limit') || '10', 10);
    const type = c.req.query('type');
    const category = c.req.query('category');
    const startDate = c.req.query('startDate');
    const endDate = c.req.query('endDate');

    const filter = { userId };
    if (type) filter.type = type;
    if (category) filter.category = category;
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }

    const txs = await Transaction.find(filter)
      .populate('pocketId')
      .populate('labels')
      .sort({ date: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    const total = await Transaction.countDocuments(filter);

    return c.json({ data: txs, page, limit, total });
  } catch (e) {
    return c.json({ error: e.message }, 500);
  }
});

txRouter.post('/', async (c) => {
  try {
    const userId = c.get('userId');
    const body = await c.req.json();
    if (!body.type || !body.amount || !body.category) {
      return c.json({ error: 'Missing type, amount, or category' }, 400);
    }
    const data = await createTransaction({ userId, ...body });
    return c.json(data, 201);
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

txRouter.delete('/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const result = await deleteTransaction(id, userId);
    return c.json(result);
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

txRouter.get('/summary', async (c) => {
  try {
    const userId = c.get('userId');
    const month = parseInt(c.req.query('month') || new Date().getMonth() + 1);
    const year = parseInt(c.req.query('year') || new Date().getFullYear());

    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0, 23, 59, 59);

    const txs = await Transaction.find({
      userId,
      date: { $gte: start, $lte: end }
    });

    let income = 0;
    let expense = 0;
    let saving = 0;

    txs.forEach(t => {
      if (t.type === 'income') income += t.amount;
      else if (t.type === 'expense') expense += t.amount;
      else if (t.type === 'saving') saving += t.amount;
    });

    return c.json({ income, expense, saving, net: income - expense - saving });
  } catch (e) {
    return c.json({ error: e.message }, 500);
  }
});

export default txRouter;
