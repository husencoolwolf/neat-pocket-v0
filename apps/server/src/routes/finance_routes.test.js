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

  it('PUT /api/transactions/:id updates transaction and adjusts pocket balance', async () => {
    // Create an expense transaction for 2000
    const createRes = await app.request('/api/transactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        type: 'expense',
        amount: 2000,
        category: 'Food & Beverage',
        pocketId
      })
    });
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    const txId = createdJson.transaction._id;

    // Update expense from 2000 to 3500 and change note
    const updateRes = await app.request(`/api/transactions/${txId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        amount: 3500,
        note: 'Updated dinner note'
      })
    });
    expect(updateRes.status).toBe(200);
    const updatedJson = await updateRes.json();
    expect(updatedJson.transaction.amount).toBe(3500);
    expect(updatedJson.transaction.note).toBe('Updated dinner note');

    // Test validation for negative amount
    const invalidRes = await app.request(`/api/transactions/${txId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        amount: -100
      })
    });
    expect(invalidRes.status).toBe(400);
  });

  it('GET /api/transactions filters accurately by type and category name or id', async () => {
    const resAll = await app.request('/api/transactions?type=expense', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    expect(resAll.status).toBe(200);
    const jsonAll = await resAll.json();
    expect(jsonAll.data.every(tx => tx.type === 'expense')).toBe(true);

    const resCat = await app.request('/api/transactions?type=expense&category=Food%20%26%20Beverage', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    expect(resCat.status).toBe(200);
    const jsonCat = await resCat.json();
    expect(jsonCat.data.length).toBeGreaterThan(0);
    expect(jsonCat.data.every(tx => tx.category === 'Food & Beverage' || tx.categoryId?.name === 'Food & Beverage')).toBe(true);
  });

  it('GET /api/transactions filters by search text, pocketIds, currencies, and amount range', async () => {
    // 1. Test Search text query matching note
    const searchRes = await app.request('/api/transactions?search=dinner', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    expect(searchRes.status).toBe(200);
    const searchJson = await searchRes.json();
    expect(searchJson.data.length).toBeGreaterThan(0);
    expect(searchJson.data.some(tx => tx.note.includes('dinner'))).toBe(true);

    // 2. Test Amount range filter ($gte and $lte)
    const amountRes = await app.request('/api/transactions?minAmount=3000&maxAmount=4000', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    expect(amountRes.status).toBe(200);
    const amountJson = await amountRes.json();
    expect(amountJson.data.length).toBeGreaterThan(0);
    expect(amountJson.data.every(tx => tx.amount >= 3000 && tx.amount <= 4000)).toBe(true);

    // 3. Test Multi-pocket filter
    const pocketRes = await app.request(`/api/transactions?pocketIds=${pocketId}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    expect(pocketRes.status).toBe(200);
    const pocketJson = await pocketRes.json();
    expect(pocketJson.data.length).toBeGreaterThan(0);
    expect(pocketJson.data.every(tx => String(tx.pocketId?._id || tx.pocketId) === pocketId)).toBe(true);

    // 4. Test Currency filter
    const currencyRes = await app.request('/api/transactions?currencies=IDR', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    expect(currencyRes.status).toBe(200);
    const currencyJson = await currencyRes.json();
    expect(currencyJson.data.length).toBeGreaterThan(0);

    // 5. Test Multi-category (categoryIds)
    const catRes = await app.request('/api/categories', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const catData = (await catRes.json()).data;
    const foodCat = catData.find(c => c.name === 'Food & Beverage');
    if (foodCat) {
      const catFilterRes = await app.request(`/api/transactions?categoryIds=${foodCat._id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      expect(catFilterRes.status).toBe(200);
      const catFilterJson = await catFilterRes.json();
      expect(catFilterJson.data.length).toBeGreaterThan(0);
      expect(catFilterJson.data.every(tx => tx.category === 'Food & Beverage' || String(tx.categoryId?._id || tx.categoryId) === String(foodCat._id))).toBe(true);

      if (foodCat.subcategories && foodCat.subcategories.length > 0) {
        const subId = foodCat.subcategories[0]._id;
        const subFilterRes = await app.request(`/api/transactions?subcategoryIds=${subId}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        expect(subFilterRes.status).toBe(200);
      }
    }
  });

  it('POST /api/pockets and POST /api/pockets/:id/topup with units and custom price', async () => {
    // 1. Create Gold Pocket
    const goldPocketRes = await app.request('/api/pockets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ name: 'Tabungan Emas Antam', kind: 'gold' })
    });
    expect(goldPocketRes.status).toBe(201);
    const goldPocket = await goldPocketRes.json();
    const goldPocketId = goldPocket._id;

    // 2. Test sync-price endpoint
    const syncRes = await app.request(`/api/pockets/${goldPocketId}/sync-price`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    expect(syncRes.status).toBe(200);

    // 3. Top-up 2 grams at custom price 2,650,000 IDR per gram
    const topupRes = await app.request(`/api/pockets/${goldPocketId}/topup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        units: 2,
        pricePerUnit: 2650000,
        amountIdr: 5300000,
        note: 'Beli Emas Fisik 2 gr'
      })
    });
    expect(topupRes.status).toBe(201);

    // 4. Verify entries endpoint returns the unit metadata
    const entriesRes = await app.request(`/api/pockets/${goldPocketId}/entries`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    expect(entriesRes.status).toBe(200);
    const entriesJson = await entriesRes.json();
    expect(entriesJson.data.length).toBeGreaterThan(0);
    const goldEntry = entriesJson.data.find(e => e.units === 2);
    expect(goldEntry).toBeDefined();
    expect(goldEntry.pricePerUnitAtTime).toBe(2650000);
    expect(goldEntry.amountIdr).toBe(5300000);
  });
});

