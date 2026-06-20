# System Revamp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Revamp Neat Pocket to support Label Management, Payee/Payer (Counterparty), Custom Payment Methods, Pocket Management with default settings (required for all transactions), transaction Locations, and generic Attachments.

**Architecture:** Extend Mongoose schemas to introduce `Label` and `PaymentMethod` models, update `Pocket` and `Transaction` schemas, refactor backend finance service to dynamically update pocket balances for income/expenses/savings, expose CRUD Hono API endpoints, and design new frontend components/inputs using SvelteKit.

**Tech Stack:** Hono, Mongoose/MongoDB, SvelteKit, TailwindCSS, Lucide Icons, Vitest.

---

## Subsystems and File Map

```mermaid
graph TD
    subgraph Models
        A[User Schema]
        B[Pocket Schema]
        C[Label Schema]
        D[PaymentMethod Schema]
        E[Transaction Schema]
    end
    subgraph Services
        F[Finance Service]
    end
    subgraph Routes
        G[Pocket Routes]
        H[Label Routes]
        I[PaymentMethod Routes]
        J[Transaction Routes]
    end
    E --> F
    F --> B
    F --> D
    G --> B
    H --> C
    I --> D
    J --> E
```

---

### Task 1: Setup Mongoose Schemas & Schema Validation Unit Tests

**Files:**
- Create: `apps/server/src/models/label.js`
- Create: `apps/server/src/models/payment_method.js`
- Modify: `apps/server/src/models/pocket.js`
- Modify: `apps/server/src/models/transaction.js`
- Modify: `apps/server/src/models/schemas.test.js`

- [ ] **Step 1: Create Label schema**
  
  Write to [label.js](file:///Users/ali/dev/neat-pocket-v1/apps/server/src/models/label.js):
  ```javascript
  import mongoose from 'mongoose';

  const labelSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    color: { type: String, default: '#6366f1' }
  }, { timestamps: true });

  export const Label = mongoose.models.Label || mongoose.model('Label', labelSchema);
  ```

- [ ] **Step 2: Create PaymentMethod schema**
  
  Write to [payment_method.js](file:///Users/ali/dev/neat-pocket-v1/apps/server/src/models/payment_method.js):
  ```javascript
  import mongoose from 'mongoose';

  const paymentMethodSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    isDefault: { type: Boolean, default: false }
  }, { timestamps: true });

  export const PaymentMethod = mongoose.models.PaymentMethod || mongoose.model('PaymentMethod', paymentMethodSchema);
  ```

- [ ] **Step 3: Update Pocket schema to include isDefault**
  
  Replace contents of [pocket.js](file:///Users/ali/dev/neat-pocket-v1/apps/server/src/models/pocket.js) with:
  ```javascript
  import mongoose from 'mongoose';

  const pocketSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: null },
    icon: { type: String, default: null },
    color: { type: String, default: null },
    kind: { type: String, enum: ['cash', 'gold', 'stock', 'crypto'], required: true },
    targetAmount: { type: Number, default: null },
    currentBalance: { type: Number, default: 0 },
    assetTicker: { type: String, default: null },
    totalUnits: { type: Number, default: null },
    lastPricePerUnit: { type: Number, default: null },
    lastPriceUpdatedAt: { type: Date, default: null },
    isDefault: { type: Boolean, default: false }
  }, { timestamps: true });

  export const Pocket = mongoose.models.Pocket || mongoose.model('Pocket', pocketSchema);
  ```

- [ ] **Step 4: Update Transaction schema to include labels, counterparty, paymentMethodId, location, attachments, and enforce required pocketId**
  
  Replace contents of [transaction.js](file:///Users/ali/dev/neat-pocket-v1/apps/server/src/models/transaction.js) with:
  ```javascript
  import mongoose from 'mongoose';

  const transactionSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['income', 'expense', 'saving'], required: true },
    amount: { type: Number, required: true, min: 0 },
    category: { type: String, required: true },
    note: { type: String, default: "" },
    date: { type: Date, required: true, default: Date.now, index: true },
    source: { type: String, enum: ['web', 'whatsapp', 'receipt'], default: 'web' },
    receiptImageUrl: { type: String, default: null },
    pocketId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pocket', required: true, index: true },
    labels: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Label', default: [] }],
    counterparty: { type: String, default: "" },
    paymentMethodId: { type: mongoose.Schema.Types.ObjectId, ref: 'PaymentMethod', default: null, index: true },
    location: { type: String, default: null },
    attachments: { type: [String], default: [] }
  }, { timestamps: true });

  export const Transaction = mongoose.models.Transaction || mongoose.model('Transaction', transactionSchema);
  ```

- [ ] **Step 5: Write unit tests verifying constraints of the new schemas**
  
  Replace contents of [schemas.test.js](file:///Users/ali/dev/neat-pocket-v1/apps/server/src/models/schemas.test.js) with:
  ```javascript
  import { describe, it, expect, beforeAll, afterAll } from 'vitest';
  import mongoose from 'mongoose';
  import { Pocket } from './pocket.js';
  import { Transaction } from './transaction.js';
  import { Label } from './label.js';
  import { PaymentMethod } from './payment_method.js';
  import { connectDB, disconnectDB } from '../lib/db.js';

  describe('Schemas Validation', () => {
    beforeAll(async () => {
      await connectDB();
    });

    afterAll(async () => {
      await disconnectDB();
    });

    it('requires vital fields in Pocket', async () => {
      const pocket = new Pocket({});
      await expect(pocket.validate()).rejects.toThrow();
    });

    it('requires valid type in Transaction', async () => {
      const transaction = new Transaction({
        userId: new mongoose.Types.ObjectId(),
        type: 'invalid',
        amount: 1000,
        category: 'Food'
      });
      await expect(transaction.validate()).rejects.toThrow();
    });

    it('requires name in Label', async () => {
      const label = new Label({
        userId: new mongoose.Types.ObjectId()
      });
      await expect(label.validate()).rejects.toThrow();
    });

    it('requires name in PaymentMethod', async () => {
      const pm = new PaymentMethod({
        userId: new mongoose.Types.ObjectId()
      });
      await expect(pm.validate()).rejects.toThrow();
    });
  });
  ```

- [ ] **Step 6: Run tests and verify they pass**
  
  Run: `pnpm --filter neat-pocket-server test src/models/schemas.test.js`
  Expected output: `✓ src/models/schemas.test.js` (4 passed)

---

### Task 2: Implement Finance Service and Balance Calculations

**Files:**
- Modify: `apps/server/src/services/finance.service.js`
- Modify: `apps/server/src/services/finance.service.test.js`

- [ ] **Step 1: Refactor finance service transaction creation and deletion logic to process balance adjustments for income, expense, and savings atomically, resolving the user default pocket fallback**
  
  Replace contents of [finance.service.js](file:///Users/ali/dev/neat-pocket-v1/apps/server/src/services/finance.service.js) with:
  ```javascript
  import { Transaction } from '../models/transaction.js';
  import { Pocket } from '../models/pocket.js';
  import { PocketEntry } from '../models/pocket_entry.js';
  import mongoose from 'mongoose';

  // Helper to check if database supports replica sets/transactions
  function supportsTransactions() {
    const topologyType = mongoose.connection.client?.topology?.description?.type;
    return topologyType && topologyType.toLowerCase().includes('replica');
  }

  async function executeCreateTransaction({ userId, type, amount, category, note, date, pocketId, source, receiptImageUrl, labels, counterparty, paymentMethodId, location, attachments }, session) {
    const sessionOpt = session ? { session } : undefined;
    let createdPocketEntry = null;

    let finalPocketId = pocketId;
    if (!finalPocketId) {
      let defaultPocket = await Pocket.findOne({ userId, isDefault: true }).session(session);
      if (!defaultPocket) {
        defaultPocket = await Pocket.findOne({ userId }).session(session);
      }
      if (!defaultPocket) {
        defaultPocket = new Pocket({
          userId,
          name: 'Dompet Utama',
          kind: 'cash',
          isDefault: true,
          currentBalance: 0
        });
        await defaultPocket.save(sessionOpt);
      }
      finalPocketId = defaultPocket._id;
    }

    const pocket = await Pocket.findOne({ _id: finalPocketId, userId }).session(session);
    if (!pocket) {
      throw new Error('Pocket not found or does not belong to user');
    }

    if (type === 'saving' || type === 'income') {
      pocket.currentBalance += amount;
      if (pocket.kind !== 'cash') {
        const price = pocket.lastPricePerUnit || 0;
        if (price > 0) {
          const addedUnits = amount / price;
          pocket.totalUnits = (pocket.totalUnits || 0) + addedUnits;
        }
      }
    } else if (type === 'expense') {
      pocket.currentBalance -= amount;
      if (pocket.kind !== 'cash') {
        const price = pocket.lastPricePerUnit || 0;
        if (price > 0) {
          pocket.totalUnits = Math.max(0, (pocket.totalUnits || 0) - (amount / price));
        }
      }
    }
    await pocket.save(sessionOpt);

    const transaction = new Transaction({
      userId,
      type,
      amount,
      category,
      note,
      date: date || new Date(),
      source: source || 'web',
      receiptImageUrl: receiptImageUrl || null,
      pocketId: finalPocketId,
      labels: labels || [],
      counterparty: counterparty || '',
      paymentMethodId: paymentMethodId || null,
      location: location || null,
      attachments: attachments || []
    });
    await transaction.save(sessionOpt);

    if (type === 'saving') {
      const price = pocket.lastPricePerUnit || 0;
      const addedUnits = price > 0 ? (amount / price) : 0;

      const entry = new PocketEntry({
        pocketId: finalPocketId,
        userId,
        transactionId: transaction._id,
        amountIdr: amount,
        units: pocket.kind !== 'cash' ? addedUnits : null,
        pricePerUnitAtTime: pocket.kind !== 'cash' ? price : null,
        note: note || 'Pocket Topup',
        date: date || new Date()
      });
      await entry.save(sessionOpt);
      createdPocketEntry = entry;
    }

    return { transaction, pocketEntry: createdPocketEntry };
  }

  export async function createTransaction(data) {
    if (supportsTransactions()) {
      const session = await mongoose.startSession();
      session.startTransaction();
      try {
        const result = await executeCreateTransaction(data, session);
        await session.commitTransaction();
        session.endSession();
        return result;
      } catch (error) {
        await session.abortTransaction();
        session.endSession();
        throw error;
      }
    } else {
      return executeCreateTransaction(data, null);
    }
  }

  async function executeDeleteTransaction(transactionId, userId, session) {
    const sessionOpt = session ? { session } : undefined;
    const transaction = await Transaction.findOne({ _id: transactionId, userId }).session(session);
    if (!transaction) {
      throw new Error('Transaction not found or does not belong to user');
    }

    const pocket = await Pocket.findOne({ _id: transaction.pocketId, userId }).session(session);
    if (pocket) {
      if (transaction.type === 'saving' || transaction.type === 'income') {
        pocket.currentBalance -= transaction.amount;
        if (pocket.kind !== 'cash') {
          const price = pocket.lastPricePerUnit || 0;
          if (price > 0) {
            pocket.totalUnits = Math.max(0, (pocket.totalUnits || 0) - (transaction.amount / price));
          }
        }
      } else if (transaction.type === 'expense') {
        pocket.currentBalance += transaction.amount;
        if (pocket.kind !== 'cash') {
          const price = pocket.lastPricePerUnit || 0;
          if (price > 0) {
            pocket.totalUnits = (pocket.totalUnits || 0) + (transaction.amount / price);
          }
        }
      }
      await pocket.save(sessionOpt);
    }

    if (transaction.type === 'saving') {
      await PocketEntry.deleteOne({ transactionId: transaction._id, userId }).session(session);
    }

    await Transaction.deleteOne({ _id: transactionId }).session(sessionOpt);
    return { status: 'success' };
  }

  export async function deleteTransaction(transactionId, userId) {
    if (supportsTransactions()) {
      const session = await mongoose.startSession();
      session.startTransaction();
      try {
        const result = await executeDeleteTransaction(transactionId, userId, session);
        await session.commitTransaction();
        session.endSession();
        return result;
      } catch (error) {
        await session.abortTransaction();
        session.endSession();
        throw error;
      }
    } else {
      return executeDeleteTransaction(transactionId, userId, null);
    }
  }
  ```

- [ ] **Step 2: Append unit tests in finance.service.test.js asserting balance calculations for income and expenses**
  
  Replace contents of [finance.service.test.js](file:///Users/ali/dev/neat-pocket-v1/apps/server/src/services/finance.service.test.js) with:
  ```javascript
  import { describe, it, expect, beforeAll, afterAll } from 'vitest';
  import mongoose from 'mongoose';
  import { createTransaction, deleteTransaction } from './finance.service.js';
  import { User } from '../models/user.js';
  import { Pocket } from '../models/pocket.js';
  import { Transaction } from '../models/transaction.js';
  import { PocketEntry } from '../models/pocket_entry.js';
  import { connectDB, disconnectDB } from '../lib/db.js';

  describe('Finance Service Logic', () => {
    let user;
    let pocket;

    beforeAll(async () => {
      await connectDB();
      await User.deleteMany({});
      await Pocket.deleteMany({});
      await Transaction.deleteMany({});
      await PocketEntry.deleteMany({});

      user = new User({ name: 'Milo', email: 'milo@ex.com', passwordHash: 'hash' });
      await user.save();

      pocket = new Pocket({
        userId: user._id,
        name: 'Bali Trip',
        kind: 'cash',
        currentBalance: 100000
      });
      await pocket.save();
    });

    afterAll(async () => {
      await User.deleteMany({});
      await Pocket.deleteMany({});
      await Transaction.deleteMany({});
      await PocketEntry.deleteMany({});
      await disconnectDB();
    });

    it('creates a saving transaction and updates pocket balance atomically', async () => {
      const result = await createTransaction({
        userId: user._id,
        type: 'saving',
        amount: 50000,
        category: 'Savings',
        note: 'Saved from coffee',
        pocketId: pocket._id
      });

      expect(result.transaction.amount).toBe(50000);
      expect(result.pocketEntry).toBeDefined();

      const updatedPocket = await Pocket.findById(pocket._id);
      expect(updatedPocket.currentBalance).toBe(150000);
    });

    it('updates pocket balance atomically for income and expense transactions', async () => {
      // Income increases balance
      const resultInc = await createTransaction({
        userId: user._id,
        type: 'income',
        amount: 20000,
        category: 'Gaji',
        pocketId: pocket._id
      });
      const pocketInc = await Pocket.findById(pocket._id);
      expect(pocketInc.currentBalance).toBe(170000);

      // Expense decreases balance
      const resultExp = await createTransaction({
        userId: user._id,
        type: 'expense',
        amount: 30000,
        category: 'Makan',
        pocketId: pocket._id
      });
      const pocketExp = await Pocket.findById(pocket._id);
      expect(pocketExp.currentBalance).toBe(140000);
    });

    it('deletes transaction and reverts pocket balances', async () => {
      const result = await createTransaction({
        userId: user._id,
        type: 'saving',
        amount: 20000,
        category: 'Savings',
        pocketId: pocket._id
      });

      const updatedPocketAfterSave = await Pocket.findById(pocket._id);
      expect(updatedPocketAfterSave.currentBalance).toBe(160000);

      await deleteTransaction(result.transaction._id, user._id);

      const revertedPocket = await Pocket.findById(pocket._id);
      expect(revertedPocket.currentBalance).toBe(140000);
    });

    it('stores receiptImageUrl successfully on transaction creation', async () => {
      const result = await createTransaction({
        userId: user._id,
        type: 'expense',
        amount: 12000,
        category: 'Belanja',
        note: 'Buying snacks',
        pocketId: pocket._id,
        receiptImageUrl: '/uploads/my-receipt.webp'
      });

      expect(result.transaction.receiptImageUrl).toBe('/uploads/my-receipt.webp');
      
      const dbTx = await Transaction.findById(result.transaction._id);
      expect(dbTx.receiptImageUrl).toBe('/uploads/my-receipt.webp');
    });
  });
  ```

- [ ] **Step 3: Run service tests to verify correct balance logic**
  
  Run: `pnpm --filter neat-pocket-server test src/services/finance.service.test.js`
  Expected output: `✓ src/services/finance.service.test.js` (4 passed)

---

### Task 3: Implement Hono API Routers for Labels, Payment Methods, and Pockets

**Files:**
- Create: `apps/server/src/routes/labels.js`
- Create: `apps/server/src/routes/payment_methods.js`
- Modify: `apps/server/src/routes/pockets.js`
- Modify: `apps/server/src/index.js`
- Create: `apps/server/src/routes/metadata_routes.test.js`

- [ ] **Step 1: Write CRUD API routes for Labels**
  
  Write to [labels.js](file:///Users/ali/dev/neat-pocket-v1/apps/server/src/routes/labels.js):
  ```javascript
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
  ```

- [ ] **Step 2: Write CRUD API routes for Payment Methods**
  
  Write to [payment_methods.js](file:///Users/ali/dev/neat-pocket-v1/apps/server/src/routes/payment_methods.js):
  ```javascript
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
  ```

- [ ] **Step 3: Modify Pockets routes to handle isDefault exclusivity on PUT and CRUD operations**
  
  Replace contents of [pockets.js](file:///Users/ali/dev/neat-pocket-v1/apps/server/src/routes/pockets.js) with:
  ```javascript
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
  ```

- [ ] **Step 4: Register the new routers in Hono index bootstrap file**
  
  Modify [index.js](file:///Users/ali/dev/neat-pocket-v1/apps/server/src/index.js) by inserting the route registrations:
  ```javascript
  import labelRouter from './routes/labels.js';
  import pmRouter from './routes/payment_methods.js';

  // Mount Hono routes
  app.route('/api/labels', labelRouter);
  app.route('/api/payment-methods', pmRouter);
  ```

- [ ] **Step 5: Write API Integration tests verifying CRUD endpoints of Pockets, Labels, and Payment Methods**
  
  Write to [metadata_routes.test.js](file:///Users/ali/dev/neat-pocket-v1/apps/server/src/routes/metadata_routes.test.js):
  ```javascript
  import { describe, it, expect, beforeAll, afterAll } from 'vitest';
  import mongoose from 'mongoose';
  import app from '../index.js';
  import { User } from '../models/user.js';
  import { Label } from '../models/label.js';
  import { PaymentMethod } from '../models/payment_method.js';
  import { Pocket } from '../models/pocket.js';
  import { connectDB, disconnectDB } from '../lib/db.js';
  import { jwtSign } from '../services/auth.service.js';

  describe('API Routes for Labels & Payment Methods', () => {
    let user;
    let token;

    beforeAll(async () => {
      await connectDB();
      await User.deleteMany({});
      await Label.deleteMany({});
      await PaymentMethod.deleteMany({});
      await Pocket.deleteMany({});

      user = new User({ name: 'Ady', email: 'ady@ex.com', passwordHash: 'hash' });
      await user.save();
      token = await jwtSign({ userId: user._id });
    });

    afterAll(async () => {
      await User.deleteMany({});
      await Label.deleteMany({});
      await PaymentMethod.deleteMany({});
      await Pocket.deleteMany({});
      await disconnectDB();
    });

    it('performs CRUD operations on Labels', async () => {
      const res = await app.request('/api/labels', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ name: 'Belanja', color: '#ff0000' })
      });
      expect(res.status).toBe(201);
      const label = await res.json();
      expect(label.name).toBe('Belanja');

      const getRes = await app.request('/api/labels', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      expect(getRes.status).toBe(200);
      const list = await getRes.json();
      expect(list.data.length).toBe(1);

      const delRes = await app.request(`/api/labels/${label._id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      expect(delRes.status).toBe(200);
    });

    it('performs CRUD operations on Payment Methods', async () => {
      const res = await app.request('/api/payment-methods', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ name: 'Debit Card', isDefault: true })
      });
      expect(res.status).toBe(201);
      const pm = await res.json();
      expect(pm.isDefault).toBe(true);

      const getRes = await app.request('/api/payment-methods', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      expect(getRes.status).toBe(200);
      const list = await getRes.json();
      expect(list.data.length).toBe(1);
    });
  });
  ```

- [ ] **Step 6: Run server tests to verify all endpoints pass successfully**
  
  Run: `pnpm --filter neat-pocket-server test`
  Expected output: `Test Files  13 passed`

---

### Task 4: Integrate Labels & Payment Methods Management inside Settings Screen

**Files:**
- Create: `apps/web/src/routes/settings/labels/+page.server.js`
- Create: `apps/web/src/routes/settings/labels/+page.svelte`
- Create: `apps/web/src/routes/settings/payment-methods/+page.server.js`
- Create: `apps/web/src/routes/settings/payment-methods/+page.svelte`
- Modify: `apps/web/src/routes/settings/+page.svelte`

- [ ] **Step 1: Create server-side SvelteKit loader for Labels**
  
  Write to [labels/+page.server.js](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/settings/labels/+page.server.js):
  ```javascript
  import { apiFetch, handleLoadError } from '$lib/api.js';

  export async function load({ cookies }) {
    try {
      const res = await apiFetch('/api/labels', {}, cookies);
      return {
        labels: res.data || []
      };
    } catch (e) {
      return handleLoadError(e, cookies, { labels: [] });
    }
  }
  ```

- [ ] **Step 2: Create beautiful Svelte front-end for Labels CRUD management**
  
  Write to [labels/+page.svelte](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/settings/labels/+page.svelte):
  ```html
  <script>
    import { apiFetch } from '$lib/api.js';
    import { invalidateAll } from '$app/navigation';

    export let data;

    let labelName = '';
    let labelColor = '#6366f1';
    let editingLabelId = null;

    async function handleSave() {
      if (!labelName) return;
      try {
        if (editingLabelId) {
          await apiFetch(`/api/labels/${editingLabelId}`, {
            method: 'PUT',
            body: JSON.stringify({ name: labelName, color: labelColor })
          });
          editingLabelId = null;
        } else {
          await apiFetch('/api/labels', {
            method: 'POST',
            body: JSON.stringify({ name: labelName, color: labelColor })
          });
        }
        labelName = '';
        labelColor = '#6366f1';
        await invalidateAll();
      } catch (e) {
        alert(e.message);
      }
    }

    async function handleDelete(id) {
      if (!confirm('Apakah anda yakin ingin menghapus label ini?')) return;
      try {
        await apiFetch(`/api/labels/${id}`, { method: 'DELETE' });
        await invalidateAll();
      } catch (e) {
        alert(e.message);
      }
    }

    function startEdit(label) {
      editingLabelId = label._id;
      labelName = label.name;
      labelColor = label.color;
    }
  </script>

  <div class="max-w-xl mx-auto mt-8 space-y-6">
    <div class="flex items-center justify-between">
      <h1 class="text-2xl font-bold font-heading text-slate-100">🏷️ Manajemen Label</h1>
      <a href="/settings" class="text-xs text-slate-400 hover:text-slate-200">← Kembali ke Settings</a>
    </div>

    <div class="card-premium p-6 space-y-4">
      <h3 class="font-semibold text-slate-200">{editingLabelId ? 'Edit Label' : 'Tambah Label Baru'}</h3>
      <form on:submit|preventDefault={handleSave} class="space-y-4">
        <div class="grid grid-cols-3 gap-4">
          <div class="col-span-2">
            <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="label-name">Nama Label</label>
            <input id="label-name" type="text" required bind:value={labelName} placeholder="Makanan Sehat" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="label-color">Warna</label>
            <input id="label-color" type="color" bind:value={labelColor} class="w-full bg-slate-950 border border-slate-800 h-11 rounded-xl cursor-pointer" />
          </div>
        </div>
        <div class="flex gap-2">
          <button type="submit" class="btn-premium px-6 py-2.5">{editingLabelId ? 'Simpan Perubahan' : 'Tambah Label'}</button>
          {#if editingLabelId}
            <button type="button" on:click={() => { editingLabelId = null; labelName = ''; labelColor = '#6366f1'; }} class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-6 py-2.5 rounded-xl">Batal</button>
          {/if}
        </div>
      </form>
    </div>

    <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
      {#each data.labels as label}
        <div class="p-4 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <span class="w-4 h-4 rounded-full border border-slate-950" style="background-color: {label.color}"></span>
            <span class="font-medium text-slate-200">{label.name}</span>
          </div>
          <div class="flex items-center gap-2">
            <button on:click={() => startEdit(label)} class="text-xs text-indigo-400 hover:underline">Edit</button>
            <button on:click={() => handleDelete(label._id)} class="text-xs text-rose-500 hover:underline">Hapus</button>
          </div>
        </div>
      {/each}
      {#if data.labels.length === 0}
        <div class="p-8 text-center text-slate-500">Belum ada label. Tambahkan yang baru di atas.</div>
      {/if}
    </div>
  </div>
  ```

- [ ] **Step 3: Create server-side SvelteKit loader for Payment Methods**
  
  Write to [payment-methods/+page.server.js](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/settings/payment-methods/+page.server.js):
  ```javascript
  import { apiFetch, handleLoadError } from '$lib/api.js';

  export async function load({ cookies }) {
    try {
      const res = await apiFetch('/api/payment-methods', {}, cookies);
      return {
        paymentMethods: res.data || []
      };
    } catch (e) {
      return handleLoadError(e, cookies, { paymentMethods: [] });
    }
  }
  ```

- [ ] **Step 4: Create beautiful Svelte front-end for Payment Methods CRUD management**
  
  Write to [payment-methods/+page.svelte](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/settings/payment-methods/+page.svelte):
  ```html
  <script>
    import { apiFetch } from '$lib/api.js';
    import { invalidateAll } from '$app/navigation';

    export let data;

    let pmName = '';
    let pmIsDefault = false;
    let editingPmId = null;

    async function handleSave() {
      if (!pmName) return;
      try {
        if (editingPmId) {
          await apiFetch(`/api/payment-methods/${editingPmId}`, {
            method: 'PUT',
            body: JSON.stringify({ name: pmName, isDefault: pmIsDefault })
          });
          editingPmId = null;
        } else {
          await apiFetch('/api/payment-methods', {
            method: 'POST',
            body: JSON.stringify({ name: pmName, isDefault: pmIsDefault })
          });
        }
        pmName = '';
        pmIsDefault = false;
        await invalidateAll();
      } catch (e) {
        alert(e.message);
      }
    }

    async function handleDelete(id) {
      if (!confirm('Apakah anda yakin ingin menghapus metode pembayaran ini?')) return;
      try {
        await apiFetch(`/api/payment-methods/${id}`, { method: 'DELETE' });
        await invalidateAll();
      } catch (e) {
        alert(e.message);
      }
    }

    async function makeDefault(method) {
      try {
        await apiFetch(`/api/payment-methods/${method._id}`, {
          method: 'PUT',
          body: JSON.stringify({ ...method, isDefault: true })
        });
        await invalidateAll();
      } catch (e) {
        alert(e.message);
      }
    }

    function startEdit(pm) {
      editingPmId = pm._id;
      pmName = pm.name;
      pmIsDefault = pm.isDefault;
    }
  </script>

  <div class="max-w-xl mx-auto mt-8 space-y-6">
    <div class="flex items-center justify-between">
      <h1 class="text-2xl font-bold font-heading text-slate-100">💳 Metode Pembayaran</h1>
      <a href="/settings" class="text-xs text-slate-400 hover:text-slate-200">← Kembali ke Settings</a>
    </div>

    <div class="card-premium p-6 space-y-4">
      <h3 class="font-semibold text-slate-200">{editingPmId ? 'Edit Metode Pembayaran' : 'Tambah Metode Baru'}</h3>
      <form on:submit|preventDefault={handleSave} class="space-y-4">
        <div>
          <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="pm-name">Nama Metode</label>
          <input id="pm-name" type="text" required bind:value={pmName} placeholder="QRIS Mandiri" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500" />
        </div>
        <div class="flex items-center gap-2">
          <input id="pm-default" type="checkbox" bind:checked={pmIsDefault} class="w-4 h-4 accent-indigo-500 cursor-pointer" />
          <label for="pm-default" class="text-xs font-semibold text-slate-400 uppercase tracking-wider cursor-pointer">Set sebagai Default</label>
        </div>
        <div class="flex gap-2">
          <button type="submit" class="btn-premium px-6 py-2.5">{editingPmId ? 'Simpan' : 'Tambah'}</button>
          {#if editingPmId}
            <button type="button" on:click={() => { editingPmId = null; pmName = ''; pmIsDefault = false; }} class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-6 py-2.5 rounded-xl">Batal</button>
          {/if}
        </div>
      </form>
    </div>

    <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
      {#each data.paymentMethods as pm}
        <div class="p-4 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <span class="font-medium text-slate-200">{pm.name}</span>
            {#if pm.isDefault}
              <span class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">DEFAULT</span>
            {/if}
          </div>
          <div class="flex items-center gap-3">
            {#if !pm.isDefault}
              <button on:click={() => makeDefault(pm)} class="text-xs text-slate-400 hover:text-slate-200">Set Default</button>
            {/if}
            <button on:click={() => startEdit(pm)} class="text-xs text-indigo-400 hover:underline">Edit</button>
            <button on:click={() => handleDelete(pm._id)} class="text-xs text-rose-500 hover:underline">Hapus</button>
          </div>
        </div>
      {/each}
      {#if data.paymentMethods.length === 0}
        <div class="p-8 text-center text-slate-500">Belum ada metode pembayaran. Tambahkan yang baru di atas.</div>
      {/if}
    </div>
  </div>
  ```

- [ ] **Step 5: Modify Settings index file to expose layout sub-navigation links to Labels and Payment Methods**
  
  Replace lines 45-56 in [settings/+page.svelte](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/settings/+page.svelte) with:
  ```html
  <div class="max-w-md mx-auto mt-12 space-y-6">
    <div class="card-premium p-6 bg-gradient-to-br from-indigo-950/10 to-slate-900/40 border border-slate-900 rounded-2xl shadow-xl backdrop-blur-sm flex justify-around text-sm font-semibold">
      <a href="/settings/labels" class="text-indigo-400 hover:underline">🏷️ Kelola Label</a>
      <a href="/settings/payment-methods" class="text-indigo-400 hover:underline">💳 Kelola Payment Methods</a>
    </div>

    <div class="card-premium space-y-6 bg-gradient-to-br from-indigo-950/10 to-slate-900/40 border border-slate-900 p-8 rounded-2xl shadow-xl backdrop-blur-sm">
      <div class="space-y-2">
        <h2 class="text-2xl font-bold font-heading text-indigo-400 flex items-center gap-2">
          <span>💬</span> WhatsApp Integration
        </h2>
        <p class="text-slate-400 text-sm">
          Hubungkan akun Neat Pocket dengan WhatsApp Bot untuk kemudahan mencatat keuangan secara instan.
        </p>
      </div>
  ```

---

### Task 5: Implement Pockets CRUD with defaults setting in frontend

**Files:**
- Modify: `apps/web/src/routes/pockets/+page.svelte`
- Modify: `apps/web/src/routes/pockets/[id]/+page.svelte`

- [ ] **Step 1: Expose isDefault checkbox inside Pockets list modal creation and details edit screen**
  
  Modify [pockets/+page.svelte](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/pockets/+page.svelte) by updating `newPocket` model, the POST payload, the card mapping, and adding `isDefault` checkbox.
  
  First, edit the initialization block in [pockets/+page.svelte](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/pockets/+page.svelte):
  ```javascript
    let newPocket = {
      name: '',
      kind: 'cash',
      targetAmount: '',
      description: '',
      icon: '🏖️',
      color: '#6366f1',
      isDefault: false
    };
  ```

  Second, edit `handleCreate`:
  ```javascript
    async function handleCreate() {
      if (!newPocket.name || !newPocket.kind) return;
      try {
        await apiFetch('/api/pockets', {
          method: 'POST',
          body: JSON.stringify({
            name: newPocket.name,
            kind: newPocket.kind,
            targetAmount: newPocket.targetAmount ? parseFloat(newPocket.targetAmount) : null,
            description: newPocket.description || null,
            icon: newPocket.icon,
            color: newPocket.color,
            isDefault: newPocket.isDefault
          })
        });
        showModal = false;
        newPocket = { name: '', kind: 'cash', targetAmount: '', description: '', icon: '🏖️', color: '#6366f1', isDefault: false };
        await invalidateAll();
      } catch (e) {
        alert(e.message);
      }
    }
  ```

  Third, wrap the pocket list item inside an anchor tag (`a href`) so they link to the detail page. Replace the loop in [pockets/+page.svelte](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/pockets/+page.svelte):
  ```html
      {#each data.pockets as pocket}
        <a href="/pockets/{pocket._id}" class="card-premium flex flex-col justify-between h-44 border-t-4 hover:border-indigo-400 transition-colors" style="border-top-color: {pocket.color || '#6366f1'}">
          <div class="flex items-start justify-between">
            <div>
              <span class="text-3xl">{pocket.icon || '💼'}</span>
              <h3 class="font-bold text-lg mt-2 text-slate-100 flex items-center gap-1.5">
                {pocket.name}
                {#if pocket.isDefault}
                  <span class="text-[9px] font-bold uppercase px-1 py-0.5 rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">DEFAULT</span>
                {/if}
              </h3>
              <p class="text-xs text-slate-500 mt-1">{pocket.description || 'Tanpa deskripsi'}</p>
            </div>
            <span class="text-xs font-semibold uppercase px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700">{pocket.kind}</span>
          </div>

          <div class="space-y-2">
            <div class="flex items-baseline justify-between text-sm">
              <span class="text-slate-400">Saldo</span>
              <span class="font-bold text-slate-200">{formatIdr(pocket.currentBalance)}</span>
            </div>
            {#if pocket.targetAmount}
              <div class="flex items-center justify-between text-xs text-slate-500">
                <span>Target: {formatIdr(pocket.targetAmount)}</span>
                <span>{Math.round((pocket.currentBalance / pocket.targetAmount) * 100)}%</span>
              </div>
              <div class="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                <div class="bg-indigo-500 h-full rounded-full" style="width: {Math.min(100, (pocket.currentBalance / pocket.targetAmount) * 100)}%"></div>
              </div>
            {/if}
          </div>
        </a>
      {/each}
  ```

  Fourth, add the `isDefault` checkbox form element in the Create Pocket modal of [pockets/+page.svelte](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/pockets/+page.svelte) before the action buttons:
  ```html
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-desc">Deskripsi</label>
              <textarea id="new-desc" bind:value={newPocket.description} placeholder="Tabungan khusus cadangan darurat..." class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 h-20 focus:outline-none focus:border-indigo-500"></textarea>
            </div>

            <div class="flex items-center gap-2">
              <input id="new-default" type="checkbox" bind:checked={newPocket.isDefault} class="w-4 h-4 accent-indigo-500 cursor-pointer" />
              <label for="new-default" class="text-xs font-semibold text-slate-400 uppercase tracking-wider cursor-pointer">Set sebagai Pocket Default</label>
            </div>
  ```

- [ ] **Step 2: Add Edit & Delete features in Pocket details screen**
  
  Modify [pockets/[id]/+page.svelte](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/pockets/[id]/+page.svelte) to support editing and deleting of the pocket.
  
  First, append editing models and delete handlers inside script:
  ```javascript
    import { goto } from '$app/navigation';

    let showEditModal = false;
    let editData = {
      name: '',
      kind: 'cash',
      targetAmount: '',
      description: '',
      icon: '',
      color: '',
      isDefault: false
    };

    function startEdit() {
      editData = {
        name: pocket.name,
        kind: pocket.kind,
        targetAmount: pocket.targetAmount || '',
        description: pocket.description || '',
        icon: pocket.icon || '💼',
        color: pocket.color || '#6366f1',
        isDefault: !!pocket.isDefault
      };
      showEditModal = true;
    }

    async function handleUpdate() {
      try {
        await apiFetch(`/api/pockets/${pocket._id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: editData.name,
            kind: editData.kind,
            targetAmount: editData.targetAmount ? parseFloat(editData.targetAmount) : null,
            description: editData.description || null,
            icon: editData.icon,
            color: editData.color,
            isDefault: editData.isDefault
          })
        });
        showEditModal = false;
        await invalidateAll();
      } catch (e) {
        alert(e.message);
      }
    }

    async function handleDeletePocket() {
      if (!confirm('Apakah anda yakin ingin menghapus pocket ini? Seluruh transaksi yang terhubung dengan pocket ini akan tetap tercatat namun pocketnya terhapus.')) return;
      try {
        await apiFetch(`/api/pockets/${pocket._id}`, { method: 'DELETE' });
        await goto('/pockets');
      } catch (e) {
        alert(e.message);
      }
    }
  ```

  Second, add Edit/Delete button options inside header action div of [pockets/[id]/+page.svelte](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/pockets/[id]/+page.svelte):
  ```html
        <div class="flex items-center gap-3">
          <button on:click={() => showModal = true} class="btn-premium">Top-up Pocket</button>
          <button on:click={startEdit} class="bg-indigo-900/30 border border-indigo-500/30 text-indigo-400 font-semibold py-2.5 px-4 rounded-xl hover:bg-indigo-900/50 transition-all text-sm">Edit</button>
          <button on:click={handleDeletePocket} class="bg-rose-950/20 border border-rose-500/20 text-rose-400 font-semibold py-2.5 px-4 rounded-xl hover:bg-rose-950/50 transition-all text-sm">Hapus</button>
          <a href="/pockets" class="bg-slate-800 hover:bg-slate-750 text-slate-300 font-semibold py-2.5 px-5 rounded-xl transition-all text-sm">Kembali</a>
        </div>
  ```

  Third, append the Edit Pocket modal before the end of the file:
  ```html
    {#if showEditModal}
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
        <div class="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-2xl p-6 shadow-xl space-y-6">
          <h3 class="text-xl font-bold font-heading text-slate-100">Edit Pocket</h3>
          <form on:submit|preventDefault={handleUpdate} class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="edit-name">Nama Pocket</label>
              <input id="edit-name" type="text" required bind:value={editData.name} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500" />
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="edit-kind">Kind (Aset)</label>
                <select id="edit-kind" bind:value={editData.kind} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500">
                  <option value="cash">Cash (IDR)</option>
                  <option value="gold">Gold (Emas)</option>
                  <option value="stock">Stock (Saham)</option>
                  <option value="crypto">Crypto</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="edit-target">Target Saldo (Optional)</label>
                <input id="edit-target" type="number" bind:value={editData.targetAmount} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none" />
              </div>
            </div>

            <div class="grid grid-cols-3 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="edit-icon">Icon (Emoji)</label>
                <input id="edit-icon" type="text" bind:value={editData.icon} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 text-center" />
              </div>
              <div class="col-span-2">
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="edit-color">Color Hex</label>
                <input id="edit-color" type="color" bind:value={editData.color} class="w-full bg-slate-950 border border-slate-800 h-11 rounded-xl cursor-pointer" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="edit-desc">Deskripsi</label>
              <textarea id="edit-desc" bind:value={editData.description} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 h-20 focus:outline-none"></textarea>
            </div>

            <div class="flex items-center gap-2">
              <input id="edit-default" type="checkbox" bind:checked={editData.isDefault} class="w-4 h-4 accent-indigo-500 cursor-pointer" />
              <label for="edit-default" class="text-xs font-semibold text-slate-400 uppercase tracking-wider cursor-pointer">Set sebagai Pocket Default</label>
            </div>

            <div class="flex items-center gap-4 pt-4">
              <button type="submit" class="flex-1 btn-premium">Simpan</button>
              <button type="button" on:click={() => showEditModal = false} class="flex-1 bg-slate-800 text-slate-300 font-semibold py-2.5 px-4 rounded-xl">Batal</button>
            </div>
          </form>
        </div>
      </div>
    {/if}
  ```

---

### Task 6: Revamp Transaction Creation in Dashboard with Labels, Locations, Payee/Payer, and Pockets

**Files:**
- Modify: `apps/web/src/routes/dashboard/+page.server.js`
- Modify: `apps/web/src/routes/dashboard/+page.svelte`
- Modify: `apps/web/src/routes/transactions/+page.svelte`

- [ ] **Step 1: Modify SvelteKit dashboard server loader to pull labels and payment methods**
  
  Replace contents of [dashboard/+page.server.js](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/dashboard/+page.server.js) with:
  ```javascript
  import { apiFetch, handleLoadError } from '$lib/api.js';

  export async function load({ fetch, cookies }) {
    const defaultData = {
      summary: { income: 0, expense: 0, saving: 0, net: 0 },
      pockets: [],
      recentTransactions: [],
      labels: [],
      paymentMethods: []
    };

    try {
      const summary = await apiFetch('/api/transactions/summary', {}, cookies);
      const pockets = await apiFetch('/api/pockets', {}, cookies);
      const transactions = await apiFetch('/api/transactions?limit=5', {}, cookies);
      const labelsRes = await apiFetch('/api/labels', {}, cookies).catch(() => ({ data: [] }));
      const pmRes = await apiFetch('/api/payment-methods', {}, cookies).catch(() => ({ data: [] }));

      return {
        summary,
        pockets: pockets.data || [],
        recentTransactions: transactions.data || [],
        labels: labelsRes.data || [],
        paymentMethods: pmRes.data || []
      };
    } catch (e) {
      return handleLoadError(e, cookies, defaultData);
    }
  }
  ```

- [ ] **Step 2: Update Svelte quick add form inside Dashboard**
  
  In [dashboard/+page.svelte](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/dashboard/+page.svelte), expand the inputs to include Pocket (required, fallback to default), Payment Method, Labels (multiple checkboxes/multi-select), Location (text), Counterparty (labeled "Payee" for expense, "Payer" for income), Date/Time inputs (to support backdated transactions), and generic Attachments (input field).
  
  First, edit the JS variables in `<script>` tag:
  ```javascript
    let quickTx = {
      type: 'expense',
      amount: '',
      category: 'Makan',
      note: '',
      pocketId: '',
      labels: [],
      counterparty: '',
      paymentMethodId: '',
      location: '',
      date: new Date().toISOString().substring(0, 16),
      attachment: ''
    };

    let categories = {
      income: ['Gaji', 'Bonus', 'Investasi', 'Lainnya'],
      expense: ['Makan', 'Transport', 'Belanja', 'Kesehatan', 'Tagihan', 'Hiburan', 'Lainnya'],
      saving: ['Tabungan']
    };

    $: selectedCategories = categories[quickTx.type];

    $: {
      if (data.pockets.length > 0 && !quickTx.pocketId) {
        const def = data.pockets.find(p => p.isDefault);
        quickTx.pocketId = def ? def._id : data.pockets[0]._id;
      }
      if (data.paymentMethods.length > 0 && !quickTx.paymentMethodId) {
        const def = data.paymentMethods.find(pm => pm.isDefault);
        if (def) quickTx.paymentMethodId = def._id;
      }
    }

    async function handleQuickTx() {
      if (!quickTx.amount || !quickTx.category || !quickTx.pocketId) return;
      try {
        await apiFetch('/api/transactions', {
          method: 'POST',
          body: JSON.stringify({
            type: quickTx.type,
            amount: parseFloat(quickTx.amount),
            category: quickTx.category,
            note: quickTx.note,
            pocketId: quickTx.pocketId,
            labels: quickTx.labels,
            counterparty: quickTx.counterparty,
            paymentMethodId: quickTx.paymentMethodId || null,
            location: quickTx.location || null,
            date: quickTx.date ? new Date(quickTx.date) : new Date(),
            attachments: quickTx.attachment ? [quickTx.attachment] : []
          })
        });
        quickTx.amount = '';
        quickTx.note = '';
        quickTx.labels = [];
        quickTx.counterparty = '';
        quickTx.location = '';
        quickTx.attachment = '';
        quickTx.date = new Date().toISOString().substring(0, 16);
        await invalidateAll();
      } catch (err) {
        alert(err.message);
      }
    }
  ```

  Second, replace the HTML form elements inside quick add card:
  ```html
          <form on:submit|preventDefault={handleQuickTx} class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Type</label>
              <div class="grid grid-cols-3 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-850">
                <button type="button" class="py-1.5 text-xs font-semibold rounded-lg {quickTx.type === 'expense' ? 'bg-rose-500/20 text-rose-400' : 'text-slate-400'}" on:click={() => { quickTx.type = 'expense'; quickTx.category = categories.expense[0]; }}>Expense</button>
                <button type="button" class="py-1.5 text-xs font-semibold rounded-lg {quickTx.type === 'income' ? 'bg-emerald-500/20 text-emerald-400' : 'text-slate-400'}" on:click={() => { quickTx.type = 'income'; quickTx.category = categories.income[0]; }}>Income</button>
                <button type="button" class="py-1.5 text-xs font-semibold rounded-lg {quickTx.type === 'saving' ? 'bg-indigo-500/20 text-indigo-400' : 'text-slate-400'}" on:click={() => { quickTx.type = 'saving'; quickTx.category = categories.saving[0]; }}>Saving</button>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-amount">Jumlah (IDR)</label>
                <input id="quick-amount" type="number" required bind:value={quickTx.amount} placeholder="50000" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-date">Tanggal & Waktu</label>
                <input id="quick-date" type="datetime-local" bind:value={quickTx.date} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none text-xs" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-pocket">Pocket</label>
                <select id="quick-pocket" required bind:value={quickTx.pocketId} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm">
                  {#each data.pockets as pocket}
                    <option value={pocket._id}>{pocket.name}</option>
                  {/each}
                </select>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-category">Kategori</label>
                <select id="quick-category" bind:value={quickTx.category} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm">
                  {#each selectedCategories as cat}
                    <option value={cat}>{cat}</option>
                  {/each}
                </select>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-counterparty">{quickTx.type === 'income' ? 'Payer' : 'Payee'}</label>
                <input id="quick-counterparty" type="text" bind:value={quickTx.counterparty} placeholder={quickTx.type === 'income' ? 'Kantor' : 'Indomaret'} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-pm">Payment Method</label>
                <select id="quick-pm" bind:value={quickTx.paymentMethodId} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm">
                  <option value="">Pilih Metode</option>
                  {#each data.paymentMethods as pm}
                    <option value={pm._id}>{pm.name}</option>
                  {/each}
                </select>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-location">Lokasi</label>
                <input id="quick-location" type="text" bind:value={quickTx.location} placeholder="Malang" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-attachment">Attachment URL</label>
                <input id="quick-attachment" type="text" bind:value={quickTx.attachment} placeholder="https://..." class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none text-sm" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-labels">Labels (Multiple)</label>
              <div class="flex flex-wrap gap-2 max-h-24 overflow-y-auto bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                {#each data.labels as label}
                  <label class="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer bg-slate-900 border border-slate-800 px-2 py-1 rounded-lg">
                    <input type="checkbox" value={label._id} bind:group={quickTx.labels} class="accent-indigo-500 cursor-pointer" />
                    <span class="w-2.5 h-2.5 rounded-full" style="background-color: {label.color}"></span>
                    {label.name}
                  </label>
                {/each}
                {#if data.labels.length === 0}
                  <span class="text-xs text-slate-500">Belum ada label. Kelola di menu Settings.</span>
                {/if}
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-note">Catatan (Optional)</label>
              <input id="quick-note" type="text" bind:value={quickTx.note} placeholder="makan siang di warteg" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm" />
            </div>

            <button type="submit" class="w-full btn-premium py-2 text-sm font-semibold tracking-wider uppercase">Catat Transaksi</button>
          </form>
  ```

- [ ] **Step 3: Modify Svelte UI list rows inside Transactions view to render labels, counterparties, location, and payment methods**
  
  In [transactions/+page.svelte](file:///Users/ali/dev/neat-pocket-v1/apps/web/src/routes/transactions/+page.svelte), modify the table transaction row map to render metadata. Replace lines 62-75:
  ```html
      {#each data.transactions as tx}
        <div class="p-5 flex items-center justify-between hover:bg-slate-900/20 transition-all duration-200">
          <div class="space-y-1.5">
            <div class="flex items-center gap-2">
              <h4 class="font-semibold text-slate-200">{tx.category}</h4>
              {#if tx.location}
                <span class="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded flex items-center gap-1">📍 {tx.location}</span>
              {/if}
            </div>
            
            <p class="text-xs text-slate-500 whitespace-pre-line">
              {tx.note || 'Tanpa catatan'}
              {#if tx.counterparty}
                • <span class="text-slate-400 font-medium">{tx.type === 'income' ? 'Dari: ' : 'Kepada: '}{tx.counterparty}</span>
              {/if}
              {#if tx.pocketId}
                • <span class="text-indigo-400">Pocket: {tx.pocketId.name || 'Default'}</span>
              {/if}
              • {new Date(tx.date).toLocaleDateString('id-ID')}
            </p>

            {#if tx.labels && tx.labels.length > 0}
              <div class="flex flex-wrap gap-1.5 pt-1">
                {#each tx.labels as label}
                  <span class="text-[9px] font-semibold px-2 py-0.5 rounded-full border border-slate-950 text-slate-200" style="background-color: {label.color || '#6366f1'}">
                    {label.name}
                  </span>
                {/each}
              </div>
            {/if}
          </div>
          <div class="flex items-center gap-6">
            <span class="font-bold {tx.type === 'income' ? 'text-emerald-400' : tx.type === 'expense' ? 'text-rose-400' : 'text-violet-400'}">
              {tx.type === 'income' ? '+' : '-'}{formatIdr(tx.amount)}
            </span>
            <button on:click={() => handleDelete(tx._id)} class="text-rose-500/80 hover:text-rose-400 text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-rose-500/10 transition-colors">Hapus</button>
          </div>
        </div>
      {/each}
  ```

---

### Task 7: Production Build Verification

**Files:**
- Modify: None

- [ ] **Step 1: Verify monorepo production build**
  
  Run: `pnpm build`
  Expected output: Hono and SvelteKit built successfully with zero lint or compilation issues.
