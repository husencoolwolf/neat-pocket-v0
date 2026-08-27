import { Hono } from 'hono';
import mongoose from 'mongoose';
import { requireAuth } from '../middlewares/auth.js';
import { createTransaction, updateTransaction, deleteTransaction } from '../services/finance.service.js';
import { Transaction } from '../models/transaction.js';
import { Category } from '../models/category.js';
import { Subcategory } from '../models/subcategory.js';
import { Pocket } from '../models/pocket.js';

const transactionRouter = new Hono();
transactionRouter.use('*', requireAuth);

/**
 * Retrieves a paginated list of transactions for the authenticated user based on query parameters.
 * Supports search, multi-pocket, multi-label, multi-currency, amount range, and timeframe filters.
 *
 * @param {import('hono').Context} c - The Hono context object containing request query params and user state.
 * @returns {Promise<Response>} JSON response containing transaction records array, current page, limit, and total count.
 */
transactionRouter.get('/', async (c) => {
  try {
    const userId = c.get('userId');
    const page = Math.max(1, parseInt(c.req.query('page') || '1', 10) || 1);
    const limit = parseInt(c.req.query('limit') || '15', 10);
    const type = c.req.query('type');
    const category = c.req.query('category');
    const categoryIdsParam = c.req.query('categoryIds');
    const subcategoryIdsParam = c.req.query('subcategoryIds');
    const search = c.req.query('search') || c.req.query('q');
    const pocketIdsParam = c.req.query('pocketIds') || c.req.query('pocketId');
    const labelIdsParam = c.req.query('labelIds') || c.req.query('labels');
    const currenciesParam = c.req.query('currencies') || c.req.query('currency');
    const minAmount = c.req.query('minAmount');
    const maxAmount = c.req.query('maxAmount');
    const startDate = c.req.query('startDate');
    const endDate = c.req.query('endDate');

    const andConditions = [{ userId: new mongoose.Types.ObjectId(userId) }];

    // 1. Transaction type
    if (type) {
      andConditions.push({ type });
    }

    // 2. Category & Subcategory resolution (Multi-category & Multi-subcategory)
    let validCatIds = [];
    if (categoryIdsParam) {
      const rawCatIds = Array.isArray(categoryIdsParam) ? categoryIdsParam : categoryIdsParam.split(',');
      validCatIds = rawCatIds
        .map(id => id.trim())
        .filter(id => mongoose.isValidObjectId(id))
        .map(id => new mongoose.Types.ObjectId(id));
    }

    let validSubIds = [];
    if (subcategoryIdsParam) {
      const rawSubIds = Array.isArray(subcategoryIdsParam) ? subcategoryIdsParam : subcategoryIdsParam.split(',');
      validSubIds = rawSubIds
        .map(id => id.trim())
        .filter(id => mongoose.isValidObjectId(id))
        .map(id => new mongoose.Types.ObjectId(id));
    }

    if (validCatIds.length > 0 || validSubIds.length > 0) {
      const catOrConditions = [];
      if (validCatIds.length > 0) {
        const childSubs = await Subcategory.find({ categoryId: { $in: validCatIds }, userId }).select('_id');
        const childSubIds = childSubs.map(s => s._id);
        catOrConditions.push({ categoryId: { $in: validCatIds } });
        if (childSubIds.length > 0) {
          catOrConditions.push({ subcategoryId: { $in: childSubIds } });
        }
      }
      if (validSubIds.length > 0) {
        catOrConditions.push({ subcategoryId: { $in: validSubIds } });
      }
      if (catOrConditions.length > 0) {
        andConditions.push({ $or: catOrConditions });
      }
    } else if (category && typeof category === 'string' && category.trim()) {
      const trimmedCategory = category.trim();
      if (mongoose.isValidObjectId(trimmedCategory)) {
        const catObjectId = new mongoose.Types.ObjectId(trimmedCategory);
        const matchingSubs = await Subcategory.find({ categoryId: catObjectId, userId }).select('_id');
        const subIds = matchingSubs.map(s => s._id);
        andConditions.push({
          $or: [
            { categoryId: catObjectId },
            { subcategoryId: { $in: [catObjectId, ...subIds] } }
          ]
        });
      } else {
        const safeRegex = new RegExp(trimmedCategory.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        const matchingCats = await Category.find({ userId, name: safeRegex }).select('_id');
        const catIds = matchingCats.map(c => c._id);
        const matchingSubs = await Subcategory.find({
          userId,
          $or: [
            ...(catIds.length > 0 ? [{ categoryId: { $in: catIds } }] : []),
            { name: safeRegex }
          ]
        }).select('_id');
        const subIds = matchingSubs.map(s => s._id);

        andConditions.push({
          $or: [
            { category: safeRegex },
            ...(catIds.length > 0 ? [{ categoryId: { $in: catIds } }] : []),
            ...(subIds.length > 0 ? [{ subcategoryId: { $in: subIds } }] : [])
          ]
        });
      }
    }

    // 3. Text Search across counterparty, note, location, and category
    if (search && typeof search === 'string' && search.trim()) {
      const safeRegex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      andConditions.push({
        $or: [
          { counterparty: safeRegex },
          { note: safeRegex },
          { location: safeRegex },
          { category: safeRegex }
        ]
      });
    }

    // 4. Multi-Pocket filter
    if (pocketIdsParam) {
      const rawPocketIds = Array.isArray(pocketIdsParam) ? pocketIdsParam : pocketIdsParam.split(',');
      const validPocketIds = rawPocketIds
        .map(id => id.trim())
        .filter(id => mongoose.isValidObjectId(id))
        .map(id => new mongoose.Types.ObjectId(id));
      if (validPocketIds.length > 0) {
        andConditions.push({ pocketId: { $in: validPocketIds } });
      }
    }

    // 5. Multi-Label filter
    if (labelIdsParam) {
      const rawLabelIds = Array.isArray(labelIdsParam) ? labelIdsParam : labelIdsParam.split(',');
      const validLabelIds = rawLabelIds
        .map(id => id.trim())
        .filter(id => mongoose.isValidObjectId(id))
        .map(id => new mongoose.Types.ObjectId(id));
      if (validLabelIds.length > 0) {
        andConditions.push({ labels: { $in: validLabelIds } });
      }
    }

    // 6. Multi-Currency filter via user's pockets
    if (currenciesParam) {
      const rawCurrencies = Array.isArray(currenciesParam) ? currenciesParam : currenciesParam.split(',');
      const validCurrencies = rawCurrencies.map(cur => cur.trim().toUpperCase()).filter(Boolean);
      if (validCurrencies.length > 0) {
        const matchingPockets = await Pocket.find({
          userId,
          currency: { $in: validCurrencies }
        }).select('_id');
        const matchingPocketIds = matchingPockets.map(p => p._id);
        andConditions.push({ pocketId: { $in: matchingPocketIds } });
      }
    }

    // 7. Amount Range (minAmount & maxAmount)
    if ((minAmount !== undefined && minAmount !== '') || (maxAmount !== undefined && maxAmount !== '')) {
      const amountCond = {};
      const minNum = parseFloat(minAmount);
      const maxNum = parseFloat(maxAmount);
      if (!isNaN(minNum) && minNum >= 0) {
        amountCond.$gte = minNum;
      }
      if (!isNaN(maxNum) && maxNum >= 0) {
        amountCond.$lte = maxNum;
      }
      if (Object.keys(amountCond).length > 0) {
        andConditions.push({ amount: amountCond });
      }
    }

    // 8. Timeframe Date Range
    if (startDate || endDate) {
      const dateCond = {};
      if (startDate) {
        dateCond.$gte = typeof startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(startDate)
          ? new Date(`${startDate}T00:00:00.000Z`)
          : new Date(startDate);
      }
      if (endDate) {
        dateCond.$lte = typeof endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(endDate)
          ? new Date(`${endDate}T23:59:59.999Z`)
          : new Date(endDate);
      }
      andConditions.push({ date: dateCond });
    }

    const filter = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };

    const transactions = await Transaction.find(filter)
      .populate('pocketId')
      .populate('labels')
      .populate('attachments')
      .populate('categoryId')
      .populate('subcategoryId')
      .populate('paymentMethodId')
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
    if (!body.type || body.amount === undefined || body.amount === null || typeof body.amount !== 'number') {
      return c.json({ error: 'Missing type or amount' }, 400);
    }
    const data = await createTransaction({ userId, ...body });
    return c.json(data, 201);
  } catch (error) {
    return c.json({ error: error.message }, 400);
  }
});

/**
 * Updates an existing transaction for the authenticated user after validating input.
 *
 * @param {import('hono').Context} c - The Hono context object containing path parameters, payload, and user state.
 * @returns {Promise<Response>} JSON response containing the updated transaction data (status 200) or error message (status 400).
 */
transactionRouter.put('/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const body = await c.req.json();
    if (body.amount !== undefined && (typeof body.amount !== 'number' || body.amount < 0)) {
      return c.json({ error: 'Invalid amount' }, 400);
    }
    const data = await updateTransaction(id, userId, body);
    return c.json(data, 200);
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
