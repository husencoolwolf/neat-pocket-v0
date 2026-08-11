import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { createTransaction, deleteTransaction } from './finance.service.js';
import { User } from '../models/user.js';
import { Pocket } from '../models/pocket.js';
import { Transaction } from '../models/transaction.js';
import { PocketEntry } from '../models/pocket_entry.js';
import { UserMonthlySummary } from '../models/user_monthly_summary.js';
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
    await UserMonthlySummary.deleteMany({});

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
    await UserMonthlySummary.deleteMany({});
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

  it('alters pocket balance for income and expense transactions when pocketId is provided', async () => {
    // Current balance after saving transaction is 150000
    await createTransaction({
      userId: user._id,
      type: 'income',
      amount: 20000,
      category: 'Gaji',
      pocketId: pocket._id
    });
    const pocketInc = await Pocket.findById(pocket._id);
    expect(pocketInc.currentBalance).toBe(170000); // 150000 + 20000

    await createTransaction({
      userId: user._id,
      type: 'expense',
      amount: 30000,
      category: 'Makan',
      pocketId: pocket._id
    });
    const pocketExp = await Pocket.findById(pocket._id);
    expect(pocketExp.currentBalance).toBe(140000); // 170000 - 30000
  });

  it('allows transaction creation without pocketId (optional pocket)', async () => {
    const result = await createTransaction({
      userId: user._id,
      type: 'expense',
      amount: 15000,
      category: 'Transport',
      note: 'Ojek online'
    });

    expect(result.transaction.pocketId).toBeNull();

    const pocketCheck = await Pocket.findById(pocket._id);
    expect(pocketCheck.currentBalance).toBe(140000); // Unchanged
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
    expect(updatedPocketAfterSave.currentBalance).toBe(160000); // 140000 + 20000

    await deleteTransaction(result.transaction._id, user._id);

    const revertedPocket = await Pocket.findById(pocket._id);
    expect(revertedPocket.currentBalance).toBe(140000); // Reverted back to 140000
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

  it('atomically updates UserMonthlySummary on transaction creation and deletion', async () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;

    const txRes = await createTransaction({
      userId: user._id,
      type: 'income',
      amount: 500000,
      category: 'Freelance',
      pocketId: pocket._id
    });

    const summary = await UserMonthlySummary.findOne({ userId: user._id, year, month });
    expect(summary).toBeDefined();
    expect(summary.income).toBeGreaterThanOrEqual(500000);

    await deleteTransaction(txRes.transaction._id, user._id);
    const summaryAfterDelete = await UserMonthlySummary.findOne({ userId: user._id, year, month });
    expect(summaryAfterDelete.income).toBe(summary.income - 500000);
  });
});
