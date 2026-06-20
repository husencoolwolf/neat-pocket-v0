# Database Isolation for Testing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redirect database connections to `neat_pocket_test` when running tests to prevent development data from being cleared.

**Architecture:** Modify `connectDB` in `apps/server/src/lib/db.js` to detect `NODE_ENV === 'test'` and swap the connection string dynamically.

**Tech Stack:** Hono, Node.js, MongoDB/Mongoose, Vitest.

---

### Task 1: Modify `connectDB` and verify isolation

**Files:**
- Modify: `apps/server/src/lib/db.js`

- [ ] **Step 1: Modify `apps/server/src/lib/db.js`**

Update `connectDB` in `apps/server/src/lib/db.js` to:
```javascript
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

export async function connectDB() {
  if (mongoose.connection.readyState >= 1) return;
  
  let uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/neat_pocket';
  
  if (process.env.NODE_ENV === 'test') {
    uri = process.env.MONGODB_URI_TEST || 'mongodb://localhost:27017/neat_pocket_test';
  }
  
  try {
    await mongoose.connect(uri);
    console.log(`Connected to MongoDB successfully: ${uri}`);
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

- [ ] **Step 2: Run backend test suite**

Run: `pnpm --filter neat-pocket-server test`
Expected: PASS, and console output should log "Connected to MongoDB successfully: mongodb://localhost:27017/neat_pocket_test" (or similar).

- [ ] **Step 3: Verify development database remains isolated**

Ensure that no data is wiped from `neat_pocket` development database when running server tests.
