import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import app from '../index.js';
import { User } from '../models/user.js';
import { Label } from '../models/label.js';
import { PaymentMethod } from '../models/payment_method.js';
import { Pocket } from '../models/pocket.js';
import { connectDB, disconnectDB } from '../lib/db.js';
import { generateTokens } from '../services/auth.service.js';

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
    const tokens = generateTokens(user._id.toString());
    token = tokens.accessToken;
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
