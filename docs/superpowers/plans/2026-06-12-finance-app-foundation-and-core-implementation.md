# Personal Finance App Foundation & Core Finance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the monorepo foundation, database schemas, Hono.js API server with JWT authentication, and SvelteKit frontend dashboard with transactions and pocket management.

**Architecture:** A standard pnpm monorepo separating a Hono.js backend API (port 3001) from a SvelteKit frontend (port 3000) using secure HttpOnly cookies for session management.

**Tech Stack:** Hono.js, Mongoose/MongoDB, SvelteKit, TailwindCSS v3.4, Vitest, jsonwebtoken, bcrypt.

---

### Task 1: Monorepo Scaffolding & Root Configuration

**Files:**
- Create: `pnpm-workspace.yaml`
- Create: `package.json`

- [ ] **Step 1: Create the workspace configuration**
  Create `pnpm-workspace.yaml` with the following content:
  ```yaml
  packages:
    - 'apps/*'
  ```

- [ ] **Step 2: Create root package.json**
  Create `package.json` with the following content:
  ```json
  {
    "name": "neat-pocket-monorepo",
    "version": "1.0.0",
    "private": true,
    "scripts": {
      "dev": "pnpm --filter neat-pocket-server dev & pnpm --filter neat-pocket-web dev",
      "build": "pnpm -r build",
      "start": "pnpm -r start"
    }
  }
  ```

---

### Task 2: Backend Scaffolding and Mongoose Database Setup

**Files:**
- Create: `apps/server/package.json`
- Create: `apps/server/src/index.js`
- Create: `apps/server/src/lib/db.js`
- Create: `apps/server/.env`

- [ ] **Step 1: Create server package.json**
  Create `apps/server/package.json` with ES Modules configuration:
  ```json
  {
    "name": "neat-pocket-server",
    "type": "module",
    "main": "src/index.js",
    "scripts": {
      "dev": "node --watch src/index.js",
      "start": "node src/index.js",
      "test": "vitest run"
    },
    "dependencies": {
      "hono": "^4.4.0",
      "@hono/node-server": "^1.11.2",
      "mongoose": "^8.4.1",
      "bcrypt": "^5.1.1",
      "jsonwebtoken": "^9.0.2",
      "dotenv": "^16.4.5"
    },
    "devDependencies": {
      "vitest": "^1.6.0"
    }
  }
  ```

- [ ] **Step 2: Create local env config**
  Create `apps/server/.env` file:
  ```env
  PORT=3001
  NODE_ENV=development
  MONGODB_URI=mongodb://localhost:27017/neat_pocket
  JWT_SECRET=dev-jwt-access-secret-key-123456
  JWT_REFRESH_SECRET=dev-jwt-refresh-secret-key-123456
  ```

- [ ] **Step 3: Create MongoDB Mongoose connection client**
  Create `apps/server/src/lib/db.js`:
  ```javascript
  import mongoose from 'mongoose';
  import dotenv from 'dotenv';
  dotenv.config();

  export async function connectDB() {
    if (mongoose.connection.readyState >= 1) return;
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/neat_pocket';
    try {
      await mongoose.connect(uri);
      console.log('Connected to MongoDB successfully');
    } catch (error) {
      console.error('MongoDB connection error:', error);
      throw error;
    }
  }

  export async function disconnectDB() {
    if (mongoose.connection.readyState === 0) return;
    await mongoose.disconnect();
  }
  ```

- [ ] **Step 4: Create entrypoint**
  Create `apps/server/src/index.js`:
  ```javascript
  import { serve } from '@hono/node-server';
  import { Hono } from 'hono';
  import { cors } from 'hono/cors';
  import { connectDB } from './lib/db.js';
  import dotenv from 'dotenv';

  dotenv.config();
  const app = new Hono();

  app.use('*', cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization']
  }));

  app.get('/health', (c) => c.json({ status: 'ok' }));

  const port = parseInt(process.env.PORT || '3001', 10);
  console.log(`Starting server on port ${port}...`);

  connectDB().then(() => {
    serve({
      fetch: app.fetch,
      port
    });
  }).catch((err) => {
    console.error('Failed to start server:', err);
  });

  export default app;
  ```

- [ ] **Step 5: Run tests using Vitest to verify health endpoint**
  Create test file `apps/server/src/index.test.js`:
  ```javascript
  import { describe, it, expect } from 'vitest';
  import app from './index.js';

  describe('Health Check', () => {
    it('GET /health returns 200 and status ok', async () => {
      const res = await app.request('/health');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe('ok');
    });
  });
  ```
  Run: `cd apps/server && pnpm install && npx vitest run src/index.test.js`
  Expected: PASS

---

### Task 3: User Mongoose Model and Auth Service

**Files:**
- Create: `apps/server/src/models/user.js`
- Create: `apps/server/src/services/auth.service.js`
- Create: `apps/server/src/services/auth.service.test.js`

- [ ] **Step 1: Create the User schema**
  Create `apps/server/src/models/user.js`:
  ```javascript
  import mongoose from 'mongoose';

  const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    passwordHash: { type: String, required: false },
    phone: { type: String, default: null, index: true },
    waVerified: { type: Boolean, default: false },
    googleId: { type: String, default: null, unique: true, sparse: true },
    facebookId: { type: String, default: null, unique: true, sparse: true }
  }, { timestamps: true });

  export const User = mongoose.models.User || mongoose.model('User', userSchema);
  ```

- [ ] **Step 2: Create Authentication Service**
  Create `apps/server/src/services/auth.service.js`:
  ```javascript
  import bcrypt from 'bcrypt';
  import jwt from 'jsonwebtoken';
  import { User } from '../models/user.js';
  import dotenv from 'dotenv';
  dotenv.config();

  const JWT_SECRET = process.env.JWT_SECRET || 'dev-jwt-access-secret-key-123456';
  const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev-jwt-refresh-secret-key-123456';

  export async function hashPassword(password) {
    return bcrypt.hash(password, 12);
  }

  export async function comparePassword(password, hash) {
    return bcrypt.compare(password, hash);
  }

  export function generateTokens(userId) {
    const accessToken = jwt.sign({ userId }, JWT_SECRET, { expiresIn: '15m' });
    const refreshToken = jwt.sign({ userId }, JWT_REFRESH_SECRET, { expiresIn: '30d' });
    return { accessToken, refreshToken };
  }

  export function verifyAccessToken(token) {
    try {
      return jwt.verify(token, JWT_SECRET);
    } catch (e) {
      return null;
    }
  }

  export function verifyRefreshToken(token) {
    try {
      return jwt.verify(token, JWT_REFRESH_SECRET);
    } catch (e) {
      return null;
    }
  }

  export async function registerUser({ name, email, password }) {
    const existing = await User.findOne({ email });
    if (existing) {
      const err = new Error('Email already exists');
      err.status = 409;
      throw err;
    }
    const passwordHash = await hashPassword(password);
    const user = new User({ name, email, passwordHash });
    await user.save();
    const tokens = generateTokens(user._id.toString());
    return {
      user: { id: user._id.toString(), name: user.name, email: user.email },
      ...tokens
    };
  }

  export async function loginUser({ email, password }) {
    const user = await User.findOne({ email });
    if (!user || !user.passwordHash) {
      const err = new Error('Invalid email or password');
      err.status = 401;
      throw err;
    }
    const isMatch = await comparePassword(password, user.passwordHash);
    if (!isMatch) {
      const err = new Error('Invalid email or password');
      err.status = 401;
      throw err;
    }
    const tokens = generateTokens(user._id.toString());
    return {
      user: { id: user._id.toString(), name: user.name, email: user.email },
      ...tokens
    };
  }
  ```

- [ ] **Step 3: Write tests for User service and validation**
  Create `apps/server/src/services/auth.service.test.js`:
  ```javascript
  import { describe, it, expect, beforeAll, afterAll } from 'vitest';
  import mongoose from 'mongoose';
  import { registerUser, loginUser, generateTokens, verifyAccessToken, verifyRefreshToken } from './auth.service.js';
  import { User } from '../models/user.js';
  import { connectDB, disconnectDB } from '../lib/db.js';

  describe('Auth Service', () => {
    beforeAll(async () => {
      await connectDB();
      await User.deleteMany({});
    });

    afterAll(async () => {
      await User.deleteMany({});
      await disconnectDB();
    });

    it('should register a new user successfully and hash passwords', async () => {
      const result = await registerUser({
        name: 'John Doe',
        email: 'john@example.com',
        password: 'password123'
      });
      expect(result.user.name).toBe('John Doe');
      expect(result.user.email).toBe('john@example.com');
      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
    });

    it('should prevent registering duplicate email addresses', async () => {
      await expect(
        registerUser({
          name: 'Jane Doe',
          email: 'john@example.com',
          password: 'password123'
        })
      ).rejects.toThrow('Email already exists');
    });

    it('should login user with correct password', async () => {
      const result = await loginUser({ email: 'john@example.com', password: 'password123' });
      expect(result.user.email).toBe('john@example.com');
      expect(result.accessToken).toBeDefined();
    });

    it('should reject login user with incorrect credentials', async () => {
      await expect(
        loginUser({ email: 'john@example.com', password: 'wrongpassword' })
      ).rejects.toThrow('Invalid email or password');
    });

    it('should issue tokens that verify correctly', () => {
      const { accessToken, refreshToken } = generateTokens('testuser123');
      const accessPayload = verifyAccessToken(accessToken);
      expect(accessPayload.userId).toBe('testuser123');
      const refreshPayload = verifyRefreshToken(refreshToken);
      expect(refreshPayload.userId).toBe('testuser123');
    });
  });
  ```
  Run: `cd apps/server && npx vitest run src/services/auth.service.test.js`
  Expected: PASS

---

### Task 4: JWT Authentication Middleware & Auth Routes

**Files:**
- Create: `apps/server/src/middlewares/auth.js`
- Create: `apps/server/src/routes/auth.js`
- Modify: `apps/server/src/index.js`
- Create: `apps/server/src/routes/auth.test.js`

- [ ] **Step 1: Implement the auth middleware**
  Create `apps/server/src/middlewares/auth.js`:
  ```javascript
  import { verifyAccessToken } from '../services/auth.service.js';

  export async function requireAuth(c, next) {
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Unauthorized: Missing token' }, 401);
    }
    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);
    if (!decoded) {
      return c.json({ error: 'Unauthorized: Invalid or expired token' }, 401);
    }
    c.set('userId', decoded.userId);
    await next();
  }
  ```

- [ ] **Step 2: Implement Auth Router**
  Create `apps/server/src/routes/auth.js`:
  ```javascript
  import { Hono } from 'hono';
  import { registerUser, loginUser, verifyRefreshToken, generateTokens } from '../services/auth.service.js';
  import { User } from '../models/user.js';

  const authRouter = new Hono();

  authRouter.post('/register', async (c) => {
    try {
      const body = await c.req.json();
      if (!body.name || !body.email || !body.password) {
        return c.json({ error: 'Missing name, email, or password' }, 400);
      }
      if (body.password.length < 8) {
        return c.json({ error: 'Password must be at least 8 characters long' }, 400);
      }
      const data = await registerUser(body);
      return c.json(data, 201);
    } catch (error) {
      return c.json({ error: error.message }, error.status || 500);
    }
  });

  authRouter.post('/login', async (c) => {
    try {
      const body = await c.req.json();
      if (!body.email || !body.password) {
        return c.json({ error: 'Missing email or password' }, 400);
      }
      const data = await loginUser(body);
      return c.json(data, 200);
    } catch (error) {
      return c.json({ error: error.message }, error.status || 500);
    }
  });

  authRouter.post('/refresh', async (c) => {
    try {
      const body = await c.req.json();
      if (!body.refreshToken) {
        return c.json({ error: 'Missing refreshToken' }, 400);
      }
      const decoded = verifyRefreshToken(body.refreshToken);
      if (!decoded) {
        return c.json({ error: 'Invalid or expired refresh token' }, 401);
      }
      const user = await User.findById(decoded.userId);
      if (!user) {
        return c.json({ error: 'User not found' }, 401);
      }
      const tokens = generateTokens(user._id.toString());
      return c.json(tokens, 200);
    } catch (error) {
      return c.json({ error: error.message }, 500);
    }
  });

  export default authRouter;
  ```

- [ ] **Step 3: Register Auth Router in main application file**
  Modify `apps/server/src/index.js` to mount the auth routes:
  ```javascript
  // Add this import near the top:
  import authRouter from './routes/auth.js';

  // Mount auth router below CORS middleware:
  app.route('/api/auth', authRouter);
  ```

- [ ] **Step 4: Create integration tests for Auth Router**
  Create `apps/server/src/routes/auth.test.js`:
  ```javascript
  import { describe, it, expect, beforeAll, afterAll } from 'vitest';
  import app from '../index.js';
  import { User } from '../models/user.js';
  import { connectDB, disconnectDB } from '../lib/db.js';

  describe('Auth Routes Integration', () => {
    beforeAll(async () => {
      await connectDB();
      await User.deleteMany({});
    });

    afterAll(async () => {
      await User.deleteMany({});
      await disconnectDB();
    });

    it('POST /api/auth/register fails on short password', async () => {
      const res = await app.request('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Shorty', email: 'short@ex.com', password: '123' })
      });
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toContain('at least 8 characters');
    });

    it('POST /api/auth/register registers and POST /api/auth/login logs in', async () => {
      const regRes = await app.request('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Alice', email: 'alice@ex.com', password: 'password123' })
      });
      expect(regRes.status).toBe(201);
      const regJson = await regRes.json();
      expect(regJson.accessToken).toBeDefined();

      const logRes = await app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'alice@ex.com', password: 'password123' })
      });
      expect(logRes.status).toBe(200);
      const logJson = await logRes.json();
      expect(logJson.accessToken).toBeDefined();
    });
  });
  ```
  Run: `cd apps/server && npx vitest run src/routes/auth.test.js`
  Expected: PASS

---

### Task 5: Pockets, Transactions, and PocketEntries Schemas

**Files:**
- Create: `apps/server/src/models/pocket.js`
- Create: `apps/server/src/models/transaction.js`
- Create: `apps/server/src/models/pocket_entry.js`
- Create: `apps/server/src/models/wa_session.js`

- [ ] **Step 1: Create the Pocket schema**
  Create `apps/server/src/models/pocket.js`:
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
    lastPriceUpdatedAt: { type: Date, default: null }
  }, { timestamps: true });

  export const Pocket = mongoose.models.Pocket || mongoose.model('Pocket', pocketSchema);
  ```

- [ ] **Step 2: Create the Transaction schema**
  Create `apps/server/src/models/transaction.js`:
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
    pocketId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pocket', default: null, index: true }
  }, { timestamps: true });

  export const Transaction = mongoose.models.Transaction || mongoose.model('Transaction', transactionSchema);
  ```

- [ ] **Step 3: Create the PocketEntry schema**
  Create `apps/server/src/models/pocket_entry.js`:
  ```javascript
  import mongoose from 'mongoose';

  const pocketEntrySchema = new mongoose.Schema({
    pocketId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pocket', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
    amountIdr: { type: Number, required: true },
    units: { type: Number, default: null },
    pricePerUnitAtTime: { type: Number, default: null },
    note: { type: String, default: null },
    date: { type: Date, required: true, default: Date.now }
  });

  export const PocketEntry = mongoose.models.PocketEntry || mongoose.model('PocketEntry', pocketEntrySchema);
  ```

- [ ] **Step 4: Create WASession schema**
  Create `apps/server/src/models/wa_session.js`:
  ```javascript
  import mongoose from 'mongoose';

  const waSessionSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    phone: { type: String, required: true, index: true },
    state: { type: String, enum: ['pending_confirm', 'pending_pocket_select'], required: true },
    pendingData: { type: Object, required: true },
    expiresAt: { type: Date, required: true }
  }, { timestamps: true });

  waSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

  export const WASession = mongoose.models.WASession || mongoose.model('WASession', waSessionSchema);
  ```

- [ ] **Step 5: Run tests to verify schemas validation**
  Create test file `apps/server/src/models/schemas.test.js`:
  ```javascript
  import { describe, it, expect, beforeAll, afterAll } from 'vitest';
  import mongoose from 'mongoose';
  import { Pocket } from './pocket.js';
  import { Transaction } from './transaction.js';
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
  });
  ```
  Run: `cd apps/server && npx vitest run src/models/schemas.test.js`
  Expected: PASS

---

### Task 6: Finance Business Logic Service

**Files:**
- Create: `apps/server/src/services/finance.service.js`
- Create: `apps/server/src/services/finance.service.test.js`

- [ ] **Step 1: Write helper logic for atomic Transaction/Pocket operations**
  Create `apps/server/src/services/finance.service.js`:
  ```javascript
  import { Transaction } from '../models/transaction.js';
  import { Pocket } from '../models/pocket.js';
  import { PocketEntry } from '../models/pocket_entry.js';
  import mongoose from 'mongoose';

  export async function createTransaction({ userId, type, amount, category, note, date, pocketId, source }) {
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      let createdPocketEntry = null;

      if (type === 'saving') {
        if (!pocketId) {
          throw new Error('pocketId is required for saving transaction');
        }
        const pocket = await Pocket.findOne({ _id: pocketId, userId }).session(session);
        if (!pocket) {
          throw new Error('Pocket not found or does not belong to user');
        }

        // Adjust pocket balance
        pocket.currentBalance += amount;
        if (pocket.kind !== 'cash') {
          // For gold/stock/crypto we calculate units
          const price = pocket.lastPricePerUnit || 0;
          if (price > 0) {
            const addedUnits = amount / price;
            pocket.totalUnits = (pocket.totalUnits || 0) + addedUnits;
          }
        }
        await pocket.save({ session });
      }

      const transaction = new Transaction({
        userId,
        type,
        amount,
        category,
        note,
        date: date || new Date(),
        source: source || 'web',
        pocketId: type === 'saving' ? pocketId : null
      });
      await transaction.save({ session });

      if (type === 'saving') {
        const pocket = await Pocket.findOne({ _id: pocketId, userId }).session(session);
        const price = pocket.lastPricePerUnit || 0;
        const addedUnits = price > 0 ? (amount / price) : 0;

        const entry = new PocketEntry({
          pocketId,
          userId,
          transactionId: transaction._id,
          amountIdr: amount,
          units: pocket.kind !== 'cash' ? addedUnits : null,
          pricePerUnitAtTime: pocket.kind !== 'cash' ? price : null,
          note: note || 'Pocket Topup',
          date: date || new Date()
        });
        await entry.save({ session });
        createdPocketEntry = entry;
      }

      await session.commitTransaction();
      session.endSession();

      return { transaction, pocketEntry: createdPocketEntry };
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      throw error;
    }
  }

  export async function deleteTransaction(transactionId, userId) {
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const transaction = await Transaction.findOne({ _id: transactionId, userId }).session(session);
      if (!transaction) {
        throw new Error('Transaction not found or does not belong to user');
      }

      if (transaction.type === 'saving' && transaction.pocketId) {
        const pocket = await Pocket.findOne({ _id: transaction.pocketId, userId }).session(session);
        if (pocket) {
          pocket.currentBalance -= transaction.amount;
          if (pocket.kind !== 'cash') {
            const price = pocket.lastPricePerUnit || 0;
            if (price > 0) {
              pocket.totalUnits = Math.max(0, (pocket.totalUnits || 0) - (transaction.amount / price));
            }
          }
          await pocket.save({ session });
        }
        await PocketEntry.deleteOne({ transactionId: transaction._id, userId }).session(session);
      }

      await Transaction.deleteOne({ _id: transactionId }).session(session);

      await session.commitTransaction();
      session.endSession();
      return { status: 'success' };
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      throw error;
    }
  }
  ```

- [ ] **Step 2: Create tests for the finance business service**
  Create `apps/server/src/services/finance.service.test.js`:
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

    it('deletes transaction and reverts pocket balances', async () => {
      const result = await createTransaction({
        userId: user._id,
        type: 'saving',
        amount: 20000,
        category: 'Savings',
        pocketId: pocket._id
      });

      const updatedPocketAfterSave = await Pocket.findById(pocket._id);
      expect(updatedPocketAfterSave.currentBalance).toBe(170000);

      await deleteTransaction(result.transaction._id, user._id);

      const revertedPocket = await Pocket.findById(pocket._id);
      expect(revertedPocket.currentBalance).toBe(150000);
    });
  });
  ```
  Run: `cd apps/server && npx vitest run src/services/finance.service.test.js`
  Expected: PASS

---

### Task 7: Transactions & Pockets API Routes

**Files:**
- Create: `apps/server/src/routes/transactions.js`
- Create: `apps/server/src/routes/pockets.js`
- Modify: `apps/server/src/index.js`
- Create: `apps/server/src/routes/finance_routes.test.js`

- [ ] **Step 1: Write Transactions Controller routes**
  Create `apps/server/src/routes/transactions.js`:
  ```javascript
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
  ```

- [ ] **Step 2: Write Pockets Controller routes**
  Create `apps/server/src/routes/pockets.js`:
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
      const pocket = new Pocket({ userId, ...body });
      await pocket.save();
      return c.json(pocket, 201);
    } catch (e) {
      return c.json({ error: e.message }, 400);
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

  export default pocketRouter;
  ```

- [ ] **Step 3: Mount Finance and Pocket Routes in entrypoint**
  Modify `apps/server/src/index.js` to mount these routers:
  ```javascript
  // Add imports:
  import txRouter from './routes/transactions.js';
  import pocketRouter from './routes/pockets.js';

  // Mount routers below Auth Router:
  app.route('/api/transactions', txRouter);
  app.route('/api/pockets', pocketRouter);
  ```

- [ ] **Step 4: Create integration tests for transactions and pockets**
  Create `apps/server/src/routes/finance_routes.test.js`:
  ```javascript
  import { describe, it, expect, beforeAll, afterAll } from 'vitest';
  import app from '../index.js';
  import { User } from '../models/user.js';
  import { Pocket } from '../models/pocket.js';
  import { Transaction } from '../models/transaction.js';
  import { connectDB, disconnectDB } from '../lib/db.js';
  import { generateTokens } from '../services/auth.service.js';

  describe('Finance & Pockets API routes integration', () => {
    let token;
    let pocketId;

    beforeAll(async () => {
      await connectDB();
      await User.deleteMany({});
      await Pocket.deleteMany({});
      await Transaction.deleteMany({});

      const user = new User({ name: 'Bob', email: 'bob@ex.com', passwordHash: 'hash' });
      await user.save();
      const tokens = generateTokens(user._id.toString());
      token = tokens.accessToken;
    });

    afterAll(async () => {
      await User.deleteMany({});
      await Pocket.deleteMany({});
      await Transaction.deleteMany({});
      await disconnectDB();
    });

    it('POST /api/pockets creates a new pocket', async () => {
      const res = await app.request('/api/pockets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ name: 'Emergency Fund', kind: 'cash' })
      });
      expect(res.status).toBe(201);
      const json = await res.json();
      pocketId = json._id;
      expect(json.name).toBe('Emergency Fund');
    });

    it('POST /api/transactions creates transaction and increments pocket', async () => {
      const res = await app.request('/api/transactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          type: 'saving',
          amount: 5000,
          category: 'Emergency Saving',
          pocketId
        })
      });
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.transaction.amount).toBe(5000);

      // Verify pocket balance
      const pocketRes = await app.request(`/api/pockets/${pocketId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const pocketJson = await pocketRes.json();
      expect(pocketJson.currentBalance).toBe(5000);
    });
  });
  ```
  Run: `cd apps/server && npx vitest run src/routes/finance_routes.test.js`
  Expected: PASS

---

### Task 8: SvelteKit Project Scaffolding & Tailwind Setup

**Files:**
- Create: `apps/web/package.json`
- Create: `apps/web/svelte.config.js`
- Create: `apps/web/tailwind.config.js`
- Create: `apps/web/postcss.config.js`
- Create: `apps/web/src/app.html`
- Create: `apps/web/src/index.css`
- Create: `apps/web/vite.config.js`
- Create: `apps/web/.env`

- [ ] **Step 1: Create apps/web package.json**
  Create `apps/web/package.json`:
  ```json
  {
    "name": "neat-pocket-web",
    "private": true,
    "version": "1.0.0",
    "type": "module",
    "scripts": {
      "dev": "vite dev --port 3000",
      "build": "vite build",
      "preview": "vite preview",
      "test": "vitest run"
    },
    "dependencies": {
      "@sveltejs/adapter-auto": "^3.2.2",
      "@sveltejs/kit": "^2.5.10",
      "svelte": "^4.2.18",
      "svelte-sonner": "^0.3.28",
      "lucide-svelte": "^0.395.0",
      "cookie": "^0.6.0"
    },
    "devDependencies": {
      "tailwindcss": "^3.4.4",
      "postcss": "^8.4.38",
      "autoprefixer": "^10.4.19",
      "vite": "^5.2.11",
      "vitest": "^1.6.0"
    }
  }
  ```

- [ ] **Step 2: Create Web environment config**
  Create `apps/web/.env`:
  ```env
  PUBLIC_API_URL=http://localhost:3001
  ```

- [ ] **Step 3: Create svelte.config.js**
  Create `apps/web/svelte.config.js`:
  ```javascript
  import adapter from '@sveltejs/adapter-auto';

  /** @type {import('@sveltejs/kit').Config} */
  const config = {
    kit: {
      adapter: adapter()
    }
  };

  export default config;
  ```

- [ ] **Step 4: Create vite.config.js**
  Create `apps/web/vite.config.js`:
  ```javascript
  import { sveltekit } from '@sveltejs/kit/vite';
  import { defineConfig } from 'vite';

  export default defineConfig({
    plugins: [sveltekit()],
    test: {
      include: ['src/**/*.{test,spec}.{js,ts}']
    }
  });
  ```

- [ ] **Step 5: Create postcss.config.js**
  Create `apps/web/postcss.config.js`:
  ```javascript
  export default {
    plugins: {
      tailwindcss: {},
      autoprefixer: {},
    },
  }
  ```

- [ ] **Step 6: Create tailwind.config.js**
  Create `apps/web/tailwind.config.js`:
  ```javascript
  /** @type {import('tailwindcss').Config} */
  export default {
    content: ['./src/**/*.{html,js,svelte}'],
    theme: {
      extend: {
        fontFamily: {
          sans: ['Inter', 'sans-serif'],
          heading: ['Outfit', 'sans-serif']
        }
      },
    },
    plugins: [],
  }
  ```

- [ ] **Step 7: Create global stylesheet with design system rules**
  Create `apps/web/src/index.css`:
  ```css
  @tailwind base;
  @tailwind components;
  @tailwind utilities;

  body {
    @apply bg-slate-950 text-slate-100 min-h-screen font-sans;
  }

  .card-premium {
    @apply bg-slate-900/40 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 transition-all duration-300 hover:border-slate-700/80 hover:shadow-lg hover:shadow-indigo-500/5;
  }

  .btn-premium {
    @apply bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-medium py-2.5 px-5 rounded-xl transition-all duration-200 active:scale-[0.98] shadow-md shadow-indigo-500/20 hover:shadow-indigo-500/35;
  }
  ```

- [ ] **Step 8: Create app.html with Google Fonts**
  Create `apps/web/src/app.html`:
  ```html
  <!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <link rel="icon" href="%sveltekit.assets%/favicon.png" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@500;600;700&display=swap" rel="stylesheet">
      %sveltekit.head%
    </head>
    <body data-sveltekit-preload-data="hover">
      <div style="display: contents">%sveltekit.body%</div>
    </body>
  </html>
  ```
  Run: `cd apps/web && pnpm install`
  Expected: PASS

---

### Task 9: SvelteKit Authentication Hooks & API client

**Files:**
- Create: `apps/web/src/hooks.server.js`
- Create: `apps/web/src/lib/api.js`
- Create: `apps/web/src/lib/stores/auth.js`

- [ ] **Step 1: Create local API fetch client wrapper**
  Create `apps/web/src/lib/api.js` to redirect backend endpoints and inject authorization cookies:
  ```javascript
  import { PUBLIC_API_URL } from '$env/static/public';

  export async function apiFetch(url, options = {}, cookies = null) {
    const apiURL = PUBLIC_API_URL || 'http://localhost:3001';
    const cleanUrl = url.startsWith('/') ? url : `/${url}`;

    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };

    if (cookies) {
      const accessToken = cookies.get('accessToken');
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }
    }

    try {
      const res = await fetch(`${apiURL}${cleanUrl}`, {
        ...options,
        headers
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Request failed with status ${res.status}`);
      }

      return await res.json();
    } catch (e) {
      console.error(`API Fetch Error [${cleanUrl}]:`, e);
      throw e;
    }
  }
  ```

- [ ] **Step 2: Create cookies authentication hook**
  Create `apps/web/src/hooks.server.js` to manage secure HttpOnly sessions:
  ```javascript
  import * as cookie from 'cookie';
  import { PUBLIC_API_URL } from '$env/static/public';

  export async function handle({ event, resolve }) {
    const cookiesHeader = event.request.headers.get('cookie') || '';
    const cookies = cookie.parse(cookiesHeader);

    let accessToken = cookies.accessToken || null;
    const refreshToken = cookies.refreshToken || null;

    if (!accessToken && refreshToken) {
      // Refresh token is present, request a new access token
      try {
        const res = await fetch(`${PUBLIC_API_URL || 'http://localhost:3001'}/api/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken })
        });
        if (res.ok) {
          const data = await res.json();
          accessToken = data.accessToken;
          event.cookies.set('accessToken', accessToken, {
            path: '/',
            httpOnly: true,
            secure: false, // Set true in production
            sameSite: 'lax',
            maxAge: 15 * 60 // 15 mins
          });
        }
      } catch (err) {
        console.error('Failed to auto-refresh session tokens in hook:', err);
      }
    }

    if (accessToken) {
      // Decode JWT roughly to retrieve userId
      try {
        const parts = accessToken.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
          event.locals.user = { id: payload.userId };
        }
      } catch (e) {
        event.locals.user = null;
      }
    } else {
      event.locals.user = null;
    }

    const response = await resolve(event);
    return response;
  }
  ```

- [ ] **Step 3: Create Auth state store**
  Create `apps/web/src/lib/stores/auth.js`:
  ```javascript
  import { writable } from 'svelte/store';

  export const auth = writable({
    user: null,
    isLoggedIn: false
  });
  ```

---

### Task 10: Frontend Auth & Registration UI Views

**Files:**
- Create: `apps/web/src/routes/+layout.svelte`
- Create: `apps/web/src/routes/+layout.js`
- Create: `apps/web/src/routes/+page.svelte`
- Create: `apps/web/src/routes/login/+page.svelte`
- Create: `apps/web/src/routes/login/+page.server.js`
- Create: `apps/web/src/routes/register/+page.svelte`
- Create: `apps/web/src/routes/register/+page.server.js`

- [ ] **Step 1: Write root layout file**
  Create `apps/web/src/routes/+layout.svelte`:
  ```html
  <script>
    import '../index.css';
    import { auth } from '$lib/stores/auth.js';
    import { page } from '$app/stores';

    export let data;

    $: if (data.user) {
      auth.set({ user: data.user, isLoggedIn: true });
    } else {
      auth.set({ user: null, isLoggedIn: false });
    }
  </script>

  <div class="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
    {#if $auth.isLoggedIn}
      <header class="border-b border-slate-900 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40">
        <div class="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <span class="text-xl font-bold tracking-tight font-heading text-indigo-500">💰 Neat Pocket</span>
          </div>
          <nav class="flex items-center gap-6">
            <a href="/dashboard" class="text-sm font-medium {$page.url.pathname === '/dashboard' ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'}">Dashboard</a>
            <a href="/transactions" class="text-sm font-medium {$page.url.pathname === '/transactions' ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'}">Transactions</a>
            <a href="/pockets" class="text-sm font-medium {$page.url.pathname.startsWith('/pockets') ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'}">Pockets</a>
            <form action="/login?/logout" method="POST">
              <button class="text-sm font-medium text-rose-400 hover:text-rose-300">Sign Out</button>
            </form>
          </nav>
        </div>
      </header>
    {/if}

    <main class="flex-1 max-w-6xl w-full mx-auto p-4 md:p-6">
      <slot />
    </main>
  </div>
  ```

- [ ] **Step 2: Create root layout server pass-through**
  Create `apps/web/src/routes/+layout.js` to pass credentials to pages:
  ```javascript
  export function load({ data }) {
    return {
      user: data?.user || null
    };
  }
  ```
  Create `apps/web/src/routes/+layout.server.js`:
  ```javascript
  export function load({ locals }) {
    return {
      user: locals.user || null
    };
  }
  ```

- [ ] **Step 3: Create index redirect route**
  Create `apps/web/src/routes/+page.svelte`:
  ```html
  <script>
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { auth } from '$lib/stores/auth.js';

    onMount(() => {
      if ($auth.isLoggedIn) {
        goto('/dashboard');
      } else {
        goto('/login');
      }
    });
  </script>
  ```

- [ ] **Step 4: Create Login server action**
  Create `apps/web/src/routes/login/+page.server.js`:
  ```javascript
  import { apiFetch } from '$lib/api.js';
  import { redirect, fail } from '@sveltejs/kit';

  export const actions = {
    login: async ({ request, cookies }) => {
      const data = await request.formData();
      const email = data.get('email');
      const password = data.get('password');

      if (!email || !password) {
        return fail(400, { email, missing: true });
      }

      try {
        const result = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });

        // Set HttpOnly Cookies
        cookies.set('accessToken', result.accessToken, {
          path: '/',
          httpOnly: true,
          secure: false, // set true in production
          sameSite: 'lax',
          maxAge: 15 * 60 // 15 mins
        });

        cookies.set('refreshToken', result.refreshToken, {
          path: '/',
          httpOnly: true,
          secure: false,
          sameSite: 'lax',
          maxAge: 30 * 24 * 60 * 60 // 30 days
        });

      } catch (err) {
        return fail(400, { email, error: err.message });
      }

      throw redirect(303, '/dashboard');
    },

    logout: async ({ cookies }) => {
      cookies.delete('accessToken', { path: '/' });
      cookies.delete('refreshToken', { path: '/' });
      throw redirect(303, '/login');
    }
  };
  ```

- [ ] **Step 5: Create Login Form UI**
  Create `apps/web/src/routes/login/+page.svelte`:
  ```html
  <script>
    import { enhance } from '$app/forms';
    export let form;
  </script>

  <div class="max-w-md mx-auto mt-12 md:mt-24">
    <div class="card-premium">
      <h2 class="text-2xl font-bold font-heading text-center mb-2">Welcome Back</h2>
      <p class="text-slate-400 text-sm text-center mb-8">Sign in to manage your budget and pockets</p>

      {#if form?.error}
        <div class="bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm p-4 rounded-xl mb-6">
          {form.error}
        </div>
      {/if}

      <form method="POST" action="?/login" use:enhance class="space-y-5">
        <div>
          <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="email">Email Address</label>
          <input
            id="email"
            name="email"
            type="email"
            required
            value={form?.email ?? ''}
            class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors"
            placeholder="name@domain.com"
          />
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            required
            class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors"
            placeholder="••••••••"
          />
        </div>

        <button type="submit" class="w-full btn-premium py-3 mt-4">Sign In</button>
      </form>

      <p class="text-center text-sm text-slate-400 mt-6">
        Don't have an account? <a href="/register" class="text-indigo-400 hover:text-indigo-300 font-medium">Create one</a>
      </p>
    </div>
  </div>
  ```

- [ ] **Step 6: Create Register server action**
  Create `apps/web/src/routes/register/+page.server.js`:
  ```javascript
  import { apiFetch } from '$lib/api.js';
  import { redirect, fail } from '@sveltejs/kit';

  export const actions = {
    register: async ({ request, cookies }) => {
      const data = await request.formData();
      const name = data.get('name');
      const email = data.get('email');
      const password = data.get('password');

      if (!name || !email || !password) {
        return fail(400, { name, email, missing: true });
      }

      if (password.length < 8) {
        return fail(400, { name, email, error: 'Password must be at least 8 characters long' });
      }

      try {
        const result = await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password })
        });

        // Set HttpOnly Cookies
        cookies.set('accessToken', result.accessToken, {
          path: '/',
          httpOnly: true,
          secure: false,
          sameSite: 'lax',
          maxAge: 15 * 60
        });

        cookies.set('refreshToken', result.refreshToken, {
          path: '/',
          httpOnly: true,
          secure: false,
          sameSite: 'lax',
          maxAge: 30 * 24 * 60 * 60
        });

      } catch (err) {
        return fail(400, { name, email, error: err.message });
      }

      throw redirect(303, '/dashboard');
    }
  };
  ```

- [ ] **Step 7: Create Register Form UI**
  Create `apps/web/src/routes/register/+page.svelte`:
  ```html
  <script>
    import { enhance } from '$app/forms';
    export let form;
  </script>

  <div class="max-w-md mx-auto mt-12 md:mt-24">
    <div class="card-premium">
      <h2 class="text-2xl font-bold font-heading text-center mb-2">Create Account</h2>
      <p class="text-slate-400 text-sm text-center mb-8">Sign up to manage your pockets and budget</p>

      {#if form?.error}
        <div class="bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm p-4 rounded-xl mb-6">
          {form.error}
        </div>
      {/if}

      <form method="POST" action="?/register" use:enhance class="space-y-5">
        <div>
          <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="name">Full Name</label>
          <input
            id="name"
            name="name"
            type="text"
            required
            value={form?.name ?? ''}
            class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors"
            placeholder="John Doe"
          />
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="email">Email Address</label>
          <input
            id="email"
            name="email"
            type="email"
            required
            value={form?.email ?? ''}
            class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors"
            placeholder="name@domain.com"
          />
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="password">Password (min 8 chars)</label>
          <input
            id="password"
            name="password"
            type="password"
            required
            class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors"
            placeholder="••••••••"
          />
        </div>

        <button type="submit" class="w-full btn-premium py-3 mt-4">Sign Up</button>
      </form>

      <p class="text-center text-sm text-slate-400 mt-6">
        Already have an account? <a href="/login" class="text-indigo-400 hover:text-indigo-300 font-medium">Sign In</a>
      </p>
    </div>
  </div>
  ```

---

### Task 11: Frontend Dashboard, Transactions and Pockets Views

**Files:**
- Create: `apps/web/src/routes/dashboard/+page.js`
- Create: `apps/web/src/routes/dashboard/+page.svelte`
- Create: `apps/web/src/routes/transactions/+page.js`
- Create: `apps/web/src/routes/transactions/+page.svelte`
- Create: `apps/web/src/routes/pockets/+page.js`
- Create: `apps/web/src/routes/pockets/+page.svelte`

- [ ] **Step 1: Write dashboard loader**
  Create `apps/web/src/routes/dashboard/+page.js`:
  ```javascript
  import { apiFetch } from '$lib/api.js';

  export async function load({ fetch }) {
    try {
      const summary = await apiFetch('/api/transactions/summary', {}, {
        get: () => null // Stub cookies for client fetch fallback
      });
      const pockets = await apiFetch('/api/pockets', {});
      const transactions = await apiFetch('/api/transactions?limit=5', {});

      return {
        summary,
        pockets: pockets.data || [],
        recentTransactions: transactions.data || []
      };
    } catch (e) {
      return {
        summary: { income: 0, expense: 0, saving: 0, net: 0 },
        pockets: [],
        recentTransactions: []
      };
    }
  }
  ```

- [ ] **Step 2: Create dashboard UI view**
  Create `apps/web/src/routes/dashboard/+page.svelte` featuring a grid displaying balances, quick transaction forms, and recent logs:
  ```html
  <script>
    import { apiFetch } from '$lib/api.js';
    import { invalidateAll } from '$app/navigation';
    export let data;

    let quickTx = {
      type: 'expense',
      amount: '',
      category: 'Makan',
      note: '',
      pocketId: ''
    };

    let categories = {
      income: ['Gaji', 'Bonus', 'Investasi', 'Lainnya'],
      expense: ['Makan', 'Transport', 'Belanja', 'Kesehatan', 'Tagihan', 'Hiburan', 'Lainnya'],
      saving: ['Tabungan']
    };

    $: selectedCategories = categories[quickTx.type];

    async function handleQuickTx() {
      if (!quickTx.amount || !quickTx.category) return;
      try {
        await apiFetch('/api/transactions', {
          method: 'POST',
          body: JSON.stringify({
            type: quickTx.type,
            amount: parseFloat(quickTx.amount),
            category: quickTx.category,
            note: quickTx.note,
            pocketId: quickTx.type === 'saving' ? quickTx.pocketId : null
          })
        });
        quickTx.amount = '';
        quickTx.note = '';
        quickTx.pocketId = '';
        await invalidateAll();
      } catch (err) {
        alert(err.message);
      }
    }

    function formatIdr(amount) {
      return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
    }
  </script>

  <div class="space-y-8">
    <div>
      <h1 class="text-3xl font-bold font-heading mb-2">Overview</h1>
      <p class="text-slate-400">Ringkasan keuangan dan tabungan personal Anda</p>
    </div>

    <!-- Summary Cards Grid -->
    <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
      <div class="card-premium bg-gradient-to-br from-indigo-950/20 to-slate-900/40">
        <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Net Balance</span>
        <h3 class="text-2xl font-bold font-heading mt-2 text-indigo-400">{formatIdr(data.summary.net)}</h3>
      </div>
      <div class="card-premium">
        <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Pemasukan</span>
        <h3 class="text-2xl font-bold font-heading mt-2 text-emerald-400">+{formatIdr(data.summary.income)}</h3>
      </div>
      <div class="card-premium">
        <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Pengeluaran</span>
        <h3 class="text-2xl font-bold font-heading mt-2 text-rose-400">-{formatIdr(data.summary.expense)}</h3>
      </div>
      <div class="card-premium">
        <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Tabungan (Pockets)</span>
        <h3 class="text-2xl font-bold font-heading mt-2 text-violet-400">+{formatIdr(data.summary.saving)}</h3>
      </div>
    </div>

    <!-- Main Content Grid -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <!-- Left 2 Cols: Recent Tx & Pockets -->
      <div class="lg:col-span-2 space-y-8">
        <!-- Pockets -->
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-xl font-bold font-heading">Active Pockets</h2>
            <a href="/pockets" class="text-sm text-indigo-400 hover:text-indigo-300 font-medium">Manage Pockets →</a>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            {#each data.pockets as pocket}
              <div class="card-premium flex flex-col justify-between h-36">
                <div class="flex items-start justify-between">
                  <div>
                    <span class="text-2xl">{pocket.icon || '💼'}</span>
                    <h4 class="font-bold mt-1 text-slate-200">{pocket.name}</h4>
                  </div>
                  <span class="text-xs font-semibold uppercase px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">{pocket.kind}</span>
                </div>
                <div>
                  <div class="flex items-baseline justify-between text-sm mb-1">
                    <span class="text-slate-400">Balance</span>
                    <span class="font-semibold text-slate-200">{formatIdr(pocket.currentBalance)}</span>
                  </div>
                  {#if pocket.targetAmount}
                    <div class="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div class="bg-indigo-500 h-full rounded-full" style="width: {Math.min(100, (pocket.currentBalance / pocket.targetAmount) * 100)}%"></div>
                    </div>
                  {/if}
                </div>
              </div>
            {/each}
            {#if data.pockets.length === 0}
              <div class="col-span-2 border border-dashed border-slate-800 rounded-2xl p-8 text-center text-slate-500">
                Belum ada pocket tabungan. Mulai buat pocket tabungan baru!
              </div>
            {/if}
          </div>
        </div>

        <!-- Recent Transactions -->
        <div class="space-y-4">
          <h2 class="text-xl font-bold font-heading">Recent Transactions</h2>
          <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
            {#each data.recentTransactions as tx}
              <div class="p-4 flex items-center justify-between hover:bg-slate-900/20 transition-colors">
                <div>
                  <h4 class="font-semibold text-slate-200">{tx.category}</h4>
                  <p class="text-xs text-slate-500">{tx.note || 'No note'} • {new Date(tx.date).toLocaleDateString('id-ID')}</p>
                </div>
                <span class="font-bold text-sm {tx.type === 'income' ? 'text-emerald-400' : tx.type === 'expense' ? 'text-rose-400' : 'text-violet-400'}">
                  {tx.type === 'income' ? '+' : '-'}{formatIdr(tx.amount)}
                </span>
              </div>
            {/each}
            {#if data.recentTransactions.length === 0}
              <div class="p-8 text-center text-slate-500">Belum ada transaksi.</div>
            {/if}
          </div>
        </div>
      </div>

      <!-- Right Col: Quick Transaction -->
      <div>
        <div class="card-premium sticky top-24 space-y-6">
          <h3 class="text-lg font-bold font-heading">Quick Add Transaction</h3>
          <form on:submit|preventDefault={handleQuickTx} class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Type</label>
              <div class="grid grid-cols-3 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-850">
                <button type="button" class="py-1.5 text-xs font-semibold rounded-lg {quickTx.type === 'expense' ? 'bg-rose-500/20 text-rose-400' : 'text-slate-400'}" on:click={() => { quickTx.type = 'expense'; quickTx.category = categories.expense[0]; }}>Expense</button>
                <button type="button" class="py-1.5 text-xs font-semibold rounded-lg {quickTx.type === 'income' ? 'bg-emerald-500/20 text-emerald-400' : 'text-slate-400'}" on:click={() => { quickTx.type = 'income'; quickTx.category = categories.income[0]; }}>Income</button>
                <button type="button" class="py-1.5 text-xs font-semibold rounded-lg {quickTx.type === 'saving' ? 'bg-indigo-500/20 text-indigo-400' : 'text-slate-400'}" on:click={() => { quickTx.type = 'saving'; quickTx.category = categories.saving[0]; }}>Saving</button>
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-amount">Jumlah (IDR)</label>
              <input id="quick-amount" type="number" required bind:value={quickTx.amount} placeholder="50000" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors" />
            </div>

            {#if quickTx.type === 'saving'}
              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-pocket">Target Pocket</label>
                <select id="quick-pocket" required bind:value={quickTx.pocketId} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors">
                  <option value="">Pilih Pocket</option>
                  {#each data.pockets as pocket}
                    <option value={pocket._id}>{pocket.name}</option>
                  {/each}
                </select>
              </div>
            {/if}

            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-category">Kategori</label>
              <select id="quick-category" bind:value={quickTx.category} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors">
                {#each selectedCategories as cat}
                  <option value={cat}>{cat}</option>
                {/each}
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-note">Catatan (Optional)</label>
              <input id="quick-note" type="text" bind:value={quickTx.note} placeholder="makan siang di warteg" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors" />
            </div>

            <button type="submit" class="w-full btn-premium py-2">Catat Transaksi</button>
          </form>
        </div>
      </div>
    </div>
  </div>
  ```

- [ ] **Step 3: Write transactions list loader**
  Create `apps/web/src/routes/transactions/+page.js`:
  ```javascript
  import { apiFetch } from '$lib/api.js';

  export async function load({ url }) {
    try {
      const page = url.searchParams.get('page') || '1';
      const type = url.searchParams.get('type') || '';
      const category = url.searchParams.get('category') || '';
      const queryParams = new URLSearchParams({ page, limit: '20' });

      if (type) queryParams.set('type', type);
      if (category) queryParams.set('category', category);

      const res = await apiFetch(`/api/transactions?${queryParams.toString()}`);
      return {
        transactions: res.data || [],
        total: res.total || 0,
        page: res.page || 1,
        limit: res.limit || 20
      };
    } catch (e) {
      return { transactions: [], total: 0, page: 1, limit: 20 };
    }
  }
  ```

- [ ] **Step 4: Create transactions list UI**
  Create `apps/web/src/routes/transactions/+page.svelte`:
  ```html
  <script>
    import { goto } from '$app/navigation';
    import { apiFetch } from '$lib/api.js';
    import { invalidateAll } from '$app/navigation';
    export let data;

    let filterType = '';
    let filterCategory = '';

    function handleFilter() {
      const params = new URLSearchParams();
      if (filterType) params.set('type', filterType);
      if (filterCategory) params.set('category', filterCategory);
      goto(`/transactions?${params.toString()}`);
    }

    async function handleDelete(id) {
      if (!confirm('Apakah anda yakin ingin menghapus transaksi ini?')) return;
      try {
        await apiFetch(`/api/transactions/${id}`, { method: 'DELETE' });
        await invalidateAll();
      } catch (e) {
        alert(e.message);
      }
    }

    function formatIdr(amount) {
      return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
    }
  </script>

  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-3xl font-bold font-heading mb-1">Riwayat Transaksi</h1>
        <p class="text-slate-400">Total {data.total} transaksi tercatat</p>
      </div>
    </div>

    <!-- Filters Section -->
    <div class="card-premium p-4 flex flex-col md:flex-row gap-4 items-end">
      <div class="flex-1">
        <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="filter-type">Type</label>
        <select id="filter-type" bind:value={filterType} on:change={handleFilter} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500">
          <option value="">Semua Type</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
          <option value="saving">Saving</option>
        </select>
      </div>

      <div class="flex-1">
        <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="filter-category">Kategori</label>
        <input id="filter-category" type="text" bind:value={filterCategory} placeholder="Cari kategori..." class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500" />
      </div>

      <button on:click={handleFilter} class="btn-premium">Filter</button>
    </div>

    <!-- Transactions List -->
    <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
      {#each data.transactions as tx}
        <div class="p-5 flex items-center justify-between hover:bg-slate-900/20 transition-all duration-200">
          <div>
            <h4 class="font-semibold text-slate-200">{tx.category}</h4>
            <p class="text-xs text-slate-500 mt-0.5">{tx.note || 'Tanpa catatan'} • {new Date(tx.date).toLocaleDateString('id-ID')}</p>
          </div>
          <div class="flex items-center gap-6">
            <span class="font-bold {tx.type === 'income' ? 'text-emerald-400' : tx.type === 'expense' ? 'text-rose-400' : 'text-violet-400'}">
              {tx.type === 'income' ? '+' : '-'}{formatIdr(tx.amount)}
            </span>
            <button on:click={() => handleDelete(tx._id)} class="text-rose-500/80 hover:text-rose-400 text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-rose-500/10 transition-colors">Hapus</button>
          </div>
        </div>
      {/each}
      {#if data.transactions.length === 0}
        <div class="p-12 text-center text-slate-500">Belum ada transaksi yang sesuai filter.</div>
      {/if}
    </div>
  </div>
  ```

- [ ] **Step 5: Write pockets list loader**
  Create `apps/web/src/routes/pockets/+page.js`:
  ```javascript
  import { apiFetch } from '$lib/api.js';

  export async function load() {
    try {
      const res = await apiFetch('/api/pockets');
      return {
        pockets: res.data || []
      };
    } catch (e) {
      return { pockets: [] };
    }
  }
  ```

- [ ] **Step 6: Create pockets list and pocket creation UI**
  Create `apps/web/src/routes/pockets/+page.svelte`:
  ```html
  <script>
    import { apiFetch } from '$lib/api.js';
    import { invalidateAll } from '$app/navigation';
    export let data;

    let showModal = false;
    let newPocket = {
      name: '',
      kind: 'cash',
      targetAmount: '',
      description: '',
      icon: '🏖️',
      color: '#6366f1'
    };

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
            color: newPocket.color
          })
        });
        showModal = false;
        newPocket = { name: '', kind: 'cash', targetAmount: '', description: '', icon: '🏖️', color: '#6366f1' };
        await invalidateAll();
      } catch (e) {
        alert(e.message);
      }
    }

    function formatIdr(amount) {
      return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
    }
  </script>

  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-3xl font-bold font-heading mb-1">Savings Pockets</h1>
        <p class="text-slate-400">Pilah pos tabungan dan aset investasi Anda</p>
      </div>
      <button on:click={() => showModal = true} class="btn-premium">Buat Pocket</button>
    </div>

    <!-- Pockets Grid -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
      {#each data.pockets as pocket}
        <div class="card-premium flex flex-col justify-between h-44 border-t-4" style="border-top-color: {pocket.color || '#6366f1'}">
          <div class="flex items-start justify-between">
            <div>
              <span class="text-3xl">{pocket.icon || '💼'}</span>
              <h3 class="font-bold text-lg mt-2 text-slate-100">{pocket.name}</h3>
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
        </div>
      {/each}
      {#if data.pockets.length === 0}
        <div class="col-span-3 border border-dashed border-slate-800 rounded-3xl p-16 text-center text-slate-500">
          Belum ada savings pocket. Ketuk "Buat Pocket" di atas untuk memulai.
        </div>
      {/if}
    </div>

    <!-- Create Pocket Modal -->
    {#if showModal}
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
        <div class="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-2xl p-6 shadow-xl space-y-6">
          <h3 class="text-xl font-bold font-heading text-slate-100">Pocket Baru</h3>
          <form on:submit|preventDefault={handleCreate} class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-name">Nama Pocket</label>
              <input id="new-name" type="text" required bind:value={newPocket.name} placeholder="Dana Darurat" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500" />
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-kind">Kind (Aset)</label>
                <select id="new-kind" bind:value={newPocket.kind} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500">
                  <option value="cash">Cash (IDR)</option>
                  <option value="gold">Gold (Emas)</option>
                  <option value="stock">Stock (Saham)</option>
                  <option value="crypto">Crypto</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-target">Target Saldo (Optional)</label>
                <input id="new-target" type="number" bind:value={newPocket.targetAmount} placeholder="10000000" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500" />
              </div>
            </div>

            <div class="grid grid-cols-3 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-icon">Icon (Emoji)</label>
                <input id="new-icon" type="text" bind:value={newPocket.icon} placeholder="🏖️" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 text-center focus:outline-none" />
              </div>
              <div class="col-span-2">
                <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-color">Color Hex</label>
                <input id="new-color" type="color" bind:value={newPocket.color} class="w-full bg-slate-950 border border-slate-800 h-11 rounded-xl cursor-pointer" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-desc">Deskripsi</label>
              <textarea id="new-desc" bind:value={newPocket.description} placeholder="Tabungan khusus cadangan darurat..." class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 h-20 focus:outline-none focus:border-indigo-500"></textarea>
            </div>

            <div class="flex items-center gap-4 pt-4">
              <button type="submit" class="flex-1 btn-premium">Buat</button>
              <button type="button" on:click={() => showModal = false} class="flex-1 bg-slate-800 hover:bg-slate-750 text-slate-300 font-semibold py-2.5 px-4 rounded-xl transition-all">Batal</button>
            </div>
          </form>
        </div>
      </div>
    {/if}
  </div>
  ```

---

### Task 12: Complete Manual Verification

- [ ] **Step 1: Check build correctness for whole project**
  Run: `pnpm run build`
  Expected: Success without compilation errors on both apps.

- [ ] **Step 2: Run all backend tests**
  Run: `cd apps/server && pnpm run test`
  Expected: All 9+ tests pass.
