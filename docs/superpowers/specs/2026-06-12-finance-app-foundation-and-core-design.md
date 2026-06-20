# Neat Pocket — Foundation & Core Finance Design Document

## 1. Overview
This document specifies the technical design for the **Neat Pocket** personal finance application's foundation and core finance features (Phase 1: Foundation and Phase 2: Core Finance).
The application is built using JavaScript (ES Modules) as a `pnpm` monorepo, consisting of a Hono.js backend server and a SvelteKit frontend.

---

## 2. Monorepo Setup & Workspace Configuration

### 2.1 Workspace Definition
The project uses `pnpm` workspace to manage the SvelteKit web application and Hono.js API server.

*   **`pnpm-workspace.yaml`**:
    ```yaml
    packages:
      - 'apps/*'
    ```

*   **Root `package.json`**:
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

## 3. Database Schema (Mongoose)

All models are defined in `apps/server/src/models/` using Mongoose in standard JavaScript.

### 3.1 User Model (`user.js`)
Stores user authentication profile. Supports local credentials and is extensible for OAuth2 (specifically Google) authentication.
```javascript
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, index: true },
  passwordHash: { type: String, required: false }, // Optional for OAuth2 users
  phone: { type: String, default: null, index: true },
  waVerified: { type: Boolean, default: false },
  googleId: { type: String, default: null, unique: true, sparse: true },
  facebookId: { type: String, default: null, unique: true, sparse: true }
}, { timestamps: true });

export const User = mongoose.model('User', userSchema);
```

### 3.2 Transaction Model (`transaction.js`)
Tracks personal income, expense, and savings.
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

export const Transaction = mongoose.model('Transaction', transactionSchema);
```

### 3.3 Pocket Model (`pocket.js`)
Stores savings goals, assets, and balances.
```javascript
import mongoose from 'mongoose';

const pocketSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true },
  description: { type: String, default: null },
  icon: { type: String, default: null }, // emoji or name
  color: { type: String, default: null }, // hex code
  kind: { type: String, enum: ['cash', 'gold', 'stock', 'crypto'], required: true },
  targetAmount: { type: Number, default: null },
  currentBalance: { type: Number, default: 0 },
  assetTicker: { type: String, default: null },
  totalUnits: { type: Number, default: null },
  lastPricePerUnit: { type: Number, default: null },
  lastPriceUpdatedAt: { type: Date, default: null }
}, { timestamps: true });

export const Pocket = mongoose.model('Pocket', pocketSchema);
```

### 3.4 PocketEntry Model (`pocket_entry.js`)
Tracks the history of units/prices for asset pocket entries.
```javascript
import mongoose from 'mongoose';

const pocketEntrySchema = new mongoose.Schema({
  pocketId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pocket', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
  amountIdr: { type: Number, required: true },
  units: { type: Number, default: null }, // e.g. grams of gold, units of stock
  pricePerUnitAtTime: { type: Number, default: null },
  note: { type: String, default: null },
  date: { type: Date, required: true, default: Date.now }
});

export const PocketEntry = mongoose.model('PocketEntry', pocketEntrySchema);
```

### 3.5 WASession Model (`wa_session.js`)
Tracks temporary states for WhatsApp bot confirmation flow.
```javascript
import mongoose from 'mongoose';

const waSessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  phone: { type: String, required: true, index: true },
  state: { type: String, enum: ['pending_confirm', 'pending_pocket_select'], required: true },
  pendingData: { type: Object, required: true },
  expiresAt: { type: Date, required: true }
}, { timestamps: true });

// TTL index to automatically delete sessions after expiration
waSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const WASession = mongoose.model('WASession', waSessionSchema);
```

---

## 4. Backend Server (Hono.js)

### 4.1 Directory Structure
```
apps/server/
├── src/
│   ├── index.js               ← Main setup, DB connection, CORS, route binding
│   ├── routes/
│   │   ├── auth.js            ← JWT Auth endpoints
│   │   ├── transactions.js    ← Transactions CRUD & summaries
│   │   └── pockets.js         ← Pockets CRUD & top-up
│   ├── middlewares/
│   │   └── auth.js            ← JWT verification middleware
│   ├── services/
│   │   ├── auth.service.js    ← Password hashing, JWT creation/validation
│   │   └── finance.service.js ← Transaction validation, atomic Pocket updates
│   ├── models/                ← Mongoose Models
│   │   ├── user.js
│   │   ├── transaction.js
│   │   ├── pocket.js
│   │   ├── pocket_entry.js
│   │   └── wa_session.js
│   └── lib/
│       └── db.js              ← MongoDB connection wrapper
└── package.json
```

### 4.2 Auth Endpoints
*   `POST /api/auth/register` (Body: `{ name, email, password }`)
*   `POST /api/auth/login` (Body: `{ email, password }`)
*   `POST /api/auth/refresh` (Body: `{ refreshToken }`)

### 4.3 Transactions Endpoints
*   `GET /api/transactions` (Queries: `page`, `limit`, `type`, `category`, `startDate`, `endDate`)
*   `POST /api/transactions` (Body: `{ type, amount, category, note, date, pocketId? }`)
*   `GET /api/transactions/:id`
*   `PUT /api/transactions/:id`
*   `DELETE /api/transactions/:id`
*   `GET /api/transactions/summary` (Queries: `month`, `year`)

### 4.4 Pockets Endpoints
*   `GET /api/pockets`
*   `POST /api/pockets` (Body: `{ name, description, icon, color, kind, targetAmount, assetTicker? }`)
*   `GET /api/pockets/:id`
*   `PUT /api/pockets/:id`
*   `DELETE /api/pockets/:id`
*   `POST /api/pockets/:id/topup` (Body: `{ amountIdr, units?, note, date }`)

---

## 5. Frontend Web (SvelteKit)

### 5.1 Directory Structure
```
apps/web/
├── src/
│   ├── routes/
│   │   ├── +layout.svelte     ← Global shell, navigation, main theme styles
│   │   ├── +layout.js         ← Session checks & data passing
│   │   ├── +page.svelte       ← Index router (login check)
│   │   ├── login/
│   │   │   ├── +page.svelte   ← Sign in view
│   │   │   └── +page.server.js← Server Action (stores secure HttpOnly cookies)
│   │   ├── register/
│   │   │   ├── +page.svelte   ← Sign up view
│   │   │   └── +page.server.js← Server Action (stores secure HttpOnly cookies)
│   │   ├── dashboard/
│   │   │   ├── +page.svelte   ← Cards (balance, trends, actions)
│   │   │   └── +page.js       ← Data loads from API
│   │   ├── transactions/
│   │   │   ├── +page.svelte   ← Log list, filters, manual entry modal
│   │   │   └── +page.js
│   │   └── pockets/
│   │       ├── +page.svelte   ← Savings pockets breakdown
│   │       ├── +page.js
│   │       └── [id]/
│   │           ├── +page.svelte ← Single pocket details
│   │           └── +page.js
│   ├── lib/
│   │   ├── api.js             ← API fetch wrapper injecting JWT Authorization headers
│   │   ├── components/        ← Common visual components (Card, Button, Form, Modal)
│   │   └── stores/
│   │       └── auth.js        ← Authentication reactive store
│   └── app.html
├── tailwind.config.js
└── package.json
```

### 5.2 Session Flow with Server Cookies
1. SvelteKit `+page.server.js` Server Actions intercept login and registration forms.
2. The Server Action sends credentials to Hono.js API server (`http://localhost:3001`).
3. SvelteKit writes retrieved tokens (`accessToken` and `refreshToken`) to secure, client-inaccessible HttpOnly cookies.
4. SvelteKit's `hooks.server.js` validates these cookies on page requests, calling Hono's refresh endpoint if the access token has expired.

---

## 6. Execution Plan Overview

1.  **Monorepo Scaffolding:** Create root directories, `package.json`, pnpm workspace file.
2.  **API Server Setup:** Implement index.js, database helper, JWT helper, and auth service.
3.  **Mongoose Schemas:** Build all Mongoose models.
4.  **Auth Route Logic:** Write registry, verification, login, and token refresh endpoints.
5.  **Finance API Logic:** Construct transactions endpoints, pockets endpoints, and the shared finance service layer.
6.  **SvelteKit App Setup:** Bootstrap SvelteKit with JavaScript and Tailwind CSS v3.
7.  **SvelteKit Authentication:** Implement cookies session hooks, login page, and sign-up page.
8.  **SvelteKit Dashboard and CRUD Views:** Build the main application UI with consistent dark-mode styling and fully responsive features.
