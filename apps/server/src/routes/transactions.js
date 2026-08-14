import { Hono } from 'hono';
import mongoose from 'mongoose';
import { requireAuth } from '../middlewares/auth.js';
import { createTransaction, deleteTransaction } from '../services/finance.service.js';
import { Transaction } from '../models/transaction.js';

const transactionRouter = new Hono();
transactionRouter.use('*', requireAuth);

/**
 * Retrieves a paginated list of transactions for the authenticated user based on query parameters.
 *
 * @param {import('hono').Context} c - The Hono context object containing request query params and user state.
 * @returns {Promise<Response>} JSON response containing transaction records array, current page, limit, and total count.
 */
transactionRouter.get('/', async (c) => {
  try {
    const userId = c.get('userId');
    const page = Math.max(1, parseInt(c.req.query('page') || '1', 10) || 1);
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
      if (startDate) {
        filter.date.$gte = typeof startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(startDate)
          ? new Date(`${startDate}T00:00:00.000Z`)
          : new Date(startDate);
      }
      if (endDate) {
        filter.date.$lte = typeof endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(endDate)
          ? new Date(`${endDate}T23:59:59.999Z`)
          : new Date(endDate);
      }
    }

    const transactions = await Transaction.find(filter)
      .populate('pocketId')
      .populate('labels')
      .populate('attachments')
      .sort({ date: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    const total = await Transaction.countDocuments(filter);

    return c.json({ data: transactions, page, limit, total });
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
});

/**
 * Creates a new transaction for the authenticated user after validating required input fields.
 *
 * @param {import('hono').Context} c - The Hono context object containing request body payload and user state.
 * @returns {Promise<Response>} JSON response containing the created transaction data (status 201) or error message (status 400).
 */
transactionRouter.post('/', async (c) => {
  try {
    const userId = c.get('userId');
    const body = await c.req.json();
    if (!body.type || body.amount === undefined || body.amount === null || typeof body.amount !== 'number' || !body.category) {
      return c.json({ error: 'Missing type, amount, or category' }, 400);
    }
    const data = await createTransaction({ userId, ...body });
    return c.json(data, 201);
  } catch (error) {
    return c.json({ error: error.message }, 400);
  }
});

/**
 * Deletes a specific transaction belonging to the authenticated user by its ID.
 *
 * @param {import('hono').Context} c - The Hono context object containing path parameters and user state.
 * @returns {Promise<Response>} JSON response containing the deletion result (status 200) or error message (status 400).
 */
transactionRouter.delete('/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const result = await deleteTransaction(id, userId);
    return c.json(result);
  } catch (error) {
    return c.json({ error: error.message }, 400);
  }
});

/**
 * Calculates monthly financial summary (income, expense, saving, net) for the authenticated user.
 *
 * @param {import('hono').Context} c - The Hono context object containing optional month and year query parameters.
 * @returns {Promise<Response>} JSON response with aggregated financial totals for the specified month (status 200 or 500).
 */
transactionRouter.get('/summary', async (c) => {
  try {
    const userId = c.get('userId');
    const month = parseInt(c.req.query('month') || new Date().getMonth() + 1, 10);
    const year = parseInt(c.req.query('year') || new Date().getFullYear(), 10);

    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0, 23, 59, 59, 999);

    const userObjId = typeof userId === 'string' ? new mongoose.Types.ObjectId(userId) : userId;

    const result = await Transaction.aggregate([
      {
        $match: {
          userId: userObjId,
          date: { $gte: start, $lte: end }
        }
      },
      {
        $group: {
          _id: null,
          income: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] } },
          expense: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] } },
          saving: { $sum: { $cond: [{ $eq: ['$type', 'saving'] }, '$amount', 0] } }
        }
      }
    ]);

    const summary = result[0] || { income: 0, expense: 0, saving: 0 };
    const net = summary.income - summary.expense - summary.saving;

    return c.json({ income: summary.income, expense: summary.expense, saving: summary.saving, net });
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
});

export default transactionRouter;
