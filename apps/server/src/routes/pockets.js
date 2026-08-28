import { Hono } from 'hono';
import { requireAuth } from '../middlewares/auth.js';
import { Pocket } from '../models/pocket.js';
import { PocketEntry } from '../models/pocket_entry.js';
import { Transaction } from '../models/transaction.js';
import { createTransaction } from '../services/finance.service.js';
import { updateSinglePocketPrice } from '../services/asset.service.js';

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

    if (body.kind === 'gold' && !body.assetTicker) {
      body.assetTicker = 'anekalogam';
    }

    const pocket = new Pocket({ userId, ...body });
    await pocket.save();

    if (pocket.kind !== 'cash' && pocket.kind !== 'rekening') {
      try {
        await updateSinglePocketPrice(pocket);
      } catch (err) {
        console.warn('Initial price sync on pocket creation skipped:', err.message);
      }
    }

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

    if (pocket.kind !== 'cash' && pocket.kind !== 'rekening') {
      try {
        await updateSinglePocketPrice(pocket);
      } catch (err) {
        console.warn('Price sync on pocket update skipped:', err.message);
      }
    }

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

pocketRouter.post('/:id/sync-price', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const pocket = await Pocket.findOne({ _id: id, userId });
    if (!pocket) return c.json({ error: 'Pocket not found' }, 404);

    if (pocket.kind === 'cash' || pocket.kind === 'rekening') {
      return c.json({ message: 'Cash/rekening pockets do not require price synchronization', pocket });
    }

    await updateSinglePocketPrice(pocket);
    const updatedPocket = await Pocket.findOne({ _id: id, userId });
    return c.json({ message: 'Asset price synchronized successfully', pocket: updatedPocket });
  } catch (e) {
    return c.json({ error: e.message }, 500);
  }
});

pocketRouter.get('/:id/entries', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    
    // Fetch all transactions associated with this pocket with full populated relations
    const transactions = await Transaction.find({ pocketId: id, userId })
      .populate('pocketId', 'name kind icon color isDefault')
      .populate('categoryId', 'name icon color')
      .populate('subcategoryId', 'name icon')
      .populate('paymentMethodId', 'name icon')
      .sort({ date: -1 });

    // Also fetch any pocket entries for unit metadata (gold/stocks)
    const pocketEntries = await PocketEntry.find({ pocketId: id, userId });
    const entryMap = new Map(pocketEntries.map(e => [e.transactionId?.toString(), e]));

    const formattedEntries = transactions.map(tx => {
      const pEntry = entryMap.get(tx._id.toString());
      return {
        _id: tx._id,
        transactionId: tx._id,
        pocketId: tx.pocketId,
        userId: tx.userId,
        type: tx.type,
        amount: tx.amount,
        amountIdr: tx.type === 'expense' ? -tx.amount : tx.amount,
        category: tx.category,
        categoryId: tx.categoryId,
        categoryObj: tx.categoryId,
        subcategoryId: tx.subcategoryId,
        subcategoryObj: tx.subcategoryId,
        paymentMethodId: tx.paymentMethodId,
        paymentMethod: tx.paymentMethodId,
        note: tx.note,
        date: tx.date,
        units: pEntry?.units || null,
        pricePerUnitAtTime: pEntry?.pricePerUnitAtTime || null
      };
    });

    return c.json({ data: formattedEntries });
  } catch (e) {
    return c.json({ error: e.message }, 500);
  }
});

pocketRouter.post('/:id/topup', async (c) => {
  try {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const body = await c.req.json();

    let amount = body.amountIdr ? parseFloat(body.amountIdr) : 0;
    let units = body.units ? parseFloat(body.units) : null;
    let pricePerUnit = body.pricePerUnit ? parseFloat(body.pricePerUnit) : null;

    if (!amount && units && pricePerUnit) {
      amount = units * pricePerUnit;
    }

    if (!amount && !units) {
      return c.json({ error: 'Missing amountIdr or units' }, 400);
    }

    const result = await createTransaction({
      userId,
      type: 'saving',
      amount,
      units,
      pricePerUnit,
      category: 'Investments & Capital',
      paymentMethodId: body.paymentMethodId,
      note: body.note || 'Topup Pocket',
      date: body.date || new Date(),
      pocketId: id
    });
    return c.json(result, 201);
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

export default pocketRouter;
