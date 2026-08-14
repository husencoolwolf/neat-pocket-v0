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

  it('GET /api/transactions/summary fetches transaction summary', async () => {
    const res = await app.request('/api/transactions/summary', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.saving).toBe(5000);
    expect(json.income).toBe(0);
    expect(json.expense).toBe(0);
    expect(json.net).toBe(-5000);
  });

  it('POST /api/transactions supports zero amount', async () => {
    const res = await app.request('/api/transactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        type: 'expense',
        amount: 0,
        category: 'Free Promo'
      })
    });
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.transaction.amount).toBe(0);
  });

  it('GET /api/transactions filters by date boundary including endDate end-of-day', async () => {
    const todayStr = new Date().toISOString().split('T')[0];
    const res = await app.request(`/api/transactions?startDate=${todayStr}&endDate=${todayStr}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.length).toBeGreaterThan(0);
  });
});

