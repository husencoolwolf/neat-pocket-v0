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
