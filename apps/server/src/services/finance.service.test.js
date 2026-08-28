import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { createTransaction, updateTransaction, deleteTransaction } from './finance.service.js';
import { User } from '../models/user.js';
import { Pocket } from '../models/pocket.js';
import { Transaction } from '../models/transaction.js';
import { PocketEntry } from '../models/pocket_entry.js';
import { UserMonthlySummary } from '../models/user_monthly_summary.js';
import { Category } from '../models/category.js';
import { Subcategory } from '../models/subcategory.js';
import { CategoryMaster } from '../models/category_master.js';
import { SubcategoryMaster } from '../models/subcategory_master.js';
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
    await Category.deleteMany({});
    await Subcategory.deleteMany({});
    await CategoryMaster.deleteMany({});
    await SubcategoryMaster.deleteMany({});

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
    await Category.deleteMany({});
    await Subcategory.deleteMany({});
    await CategoryMaster.deleteMany({});
    await SubcategoryMaster.deleteMany({});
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

  it('automatically resolves and assigns default pocket when pocketId is omitted', async () => {
    const result = await createTransaction({
      userId: user._id,
      type: 'expense',
      amount: 15000,
      category: 'Transport',
      note: 'Ojek online'
    });

    expect(result.transaction.pocketId).toBeDefined();

    const assignedPocket = await Pocket.findById(result.transaction.pocketId);
    expect(assignedPocket).toBeDefined();
    // It should assign to pocket and decrement balance (140000 - 15000 = 125000)
    expect(assignedPocket.currentBalance).toBe(125000);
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
    expect(updatedPocketAfterSave.currentBalance).toBe(145000); // 125000 + 20000

    await deleteTransaction(result.transaction._id, user._id);

    const revertedPocket = await Pocket.findById(pocket._id);
    expect(revertedPocket.currentBalance).toBe(125000); // Reverted back to 125000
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

  describe('Category & Subcategory Relational Resolution in Transactions', () => {
    it('creates transaction with explicit categoryId and subcategoryId', async () => {
      // Find food category and a subcategory
      const foodCat = await Category.findOne({ userId: user._id, name: 'Food & Beverage' });
      expect(foodCat).toBeDefined();
      const foodSub = await Subcategory.findOne({ userId: user._id, categoryId: foodCat._id });
      expect(foodSub).toBeDefined();

      const result = await createTransaction({
        userId: user._id,
        type: 'expense',
        amount: 45000,
        categoryId: foodCat._id,
        subcategoryId: foodSub._id,
        pocketId: pocket._id
      });

      expect(result.transaction.categoryId.toString()).toBe(foodCat._id.toString());
      expect(result.transaction.subcategoryId.toString()).toBe(foodSub._id.toString());
      expect(result.transaction.category).toBe(foodCat.name);

      const dbTx = await Transaction.findById(result.transaction._id);
      expect(dbTx.categoryId.toString()).toBe(foodCat._id.toString());
      expect(dbTx.subcategoryId.toString()).toBe(foodSub._id.toString());
    });

    it('resolves category automatically from case-insensitive string name and sets categoryId', async () => {
      const result = await createTransaction({
        userId: user._id,
        type: 'income',
        amount: 2500000,
        category: 'salary & wages',
        pocketId: pocket._id
      });

      expect(result.transaction.categoryId).toBeDefined();
      expect(result.transaction.category).toBe('Salary & Wages');

      const salaryCat = await Category.findOne({ userId: user._id, name: 'Salary & Wages' });
      expect(result.transaction.categoryId.toString()).toBe(salaryCat._id.toString());
    });

    it('falls back to default category based on type when category name is unknown or missing', async () => {
      const expResult = await createTransaction({
        userId: user._id,
        type: 'expense',
        amount: 50000,
        category: 'Unknown Cat String',
        pocketId: pocket._id
      });

      expect(expResult.transaction.category).toBe('Food & Beverage');
      const foodCat = await Category.findOne({ userId: user._id, name: 'Food & Beverage' });
      expect(expResult.transaction.categoryId.toString()).toBe(foodCat._id.toString());

      const incResult = await createTransaction({
        userId: user._id,
        type: 'income',
        amount: 100000,
        pocketId: pocket._id
      });

      expect(incResult.transaction.category).toBe('Salary & Wages');
      const salaryCat = await Category.findOne({ userId: user._id, name: 'Salary & Wages' });
      expect(incResult.transaction.categoryId.toString()).toBe(salaryCat._id.toString());
    });

    it('rejects transaction when categoryId type mismatches transaction type', async () => {
      const foodCat = await Category.findOne({ userId: user._id, name: 'Food & Beverage' }); // type: expense

      await expect(
        createTransaction({
          userId: user._id,
          type: 'income', // type mismatch with expense category
          amount: 100000,
          categoryId: foodCat._id,
          pocketId: pocket._id
        })
      ).rejects.toThrow('Category type must match transaction type');
    });

    it('rejects invalid categoryId or mismatched subcategoryId', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      await expect(
        createTransaction({
          userId: user._id,
          type: 'expense',
          amount: 10000,
          categoryId: fakeId,
          pocketId: pocket._id
        })
      ).rejects.toThrow('Category not found or does not belong to user');

      const foodCat = await Category.findOne({ userId: user._id, name: 'Food & Beverage' });
      await expect(
        createTransaction({
          userId: user._id,
          type: 'expense',
          amount: 10000,
          categoryId: foodCat._id,
          subcategoryId: fakeId,
          pocketId: pocket._id
        })
      ).rejects.toThrow('Subcategory not found or does not belong to category');
    });

    it('allows saving transactions with category resolution', async () => {
      const investCat = await Category.findOne({ userId: user._id, name: 'Investments & Capital' });

      const savingResult = await createTransaction({
        userId: user._id,
        type: 'saving',
        amount: 75000,
        categoryId: investCat._id,
        pocketId: pocket._id
      });

      expect(savingResult.transaction.type).toBe('saving');
      expect(savingResult.transaction.categoryId.toString()).toBe(investCat._id.toString());
      expect(savingResult.transaction.category).toBe('Investments & Capital');
    });
  });

  describe('updateTransaction', () => {
    it('updates transaction amount and note, adjusting pocket balance accordingly', async () => {
      await Pocket.updateOne({ _id: pocket._id }, { $set: { currentBalance: 100000 } });

      const foodCat = await Category.findOne({ userId: user._id, name: 'Food & Beverage' });
      const created = await createTransaction({
        userId: user._id,
        type: 'expense',
        amount: 25000,
        categoryId: foodCat._id,
        note: 'Old note',
        pocketId: pocket._id
      });

      const updated = await updateTransaction(created.transaction._id, user._id, {
        amount: 40000,
        note: 'New note'
      });

      expect(updated.transaction.amount).toBe(40000);
      expect(updated.transaction.note).toBe('New note');

      const updatedPocket = await Pocket.findById(pocket._id);
      expect(updatedPocket.currentBalance).toBe(60000); // 100000 - 40000
    });

    it('handles pocket transfer/switch during transaction edit', async () => {
      await Pocket.updateOne({ _id: pocket._id }, { $set: { currentBalance: 100000 } });

      const pocket2 = new Pocket({
        userId: user._id,
        name: 'Pocket 2',
        kind: 'cash',
        currentBalance: 50000
      });
      await pocket2.save();

      const created = await createTransaction({
        userId: user._id,
        type: 'expense',
        amount: 20000,
        category: 'Food & Beverage',
        pocketId: pocket._id
      });

      // Switch transaction from pocket1 to pocket2
      const updated = await updateTransaction(created.transaction._id, user._id, {
        pocketId: pocket2._id,
        amount: 20000
      });

      expect(updated.transaction.pocketId._id.toString()).toBe(pocket2._id.toString());

      const refreshedPocket1 = await Pocket.findById(pocket._id);
      const refreshedPocket2 = await Pocket.findById(pocket2._id);

      expect(refreshedPocket1.currentBalance).toBe(100000); // Reverted 20000
      expect(refreshedPocket2.currentBalance).toBe(30000);  // Deducted 20000
    });

    it('correctly handles transactions with rekening bank pocket type', async () => {
      const bankPocket = new Pocket({
        userId: user._id,
        name: 'BCA Rekening',
        kind: 'rekening',
        currentBalance: 500000
      });
      await bankPocket.save();

      // Test top-up (saving) to rekening pocket
      const savingTx = await createTransaction({
        userId: user._id,
        type: 'saving',
        amount: 250000,
        category: 'Investments & Capital',
        pocketId: bankPocket._id
      });
      expect(savingTx.pocketEntry.units).toBeNull();
      expect(savingTx.pocketEntry.pricePerUnitAtTime).toBeNull();

      const bankAfterSaving = await Pocket.findById(bankPocket._id);
      expect(bankAfterSaving.currentBalance).toBe(750000);

      // Test expense from rekening pocket
      await createTransaction({
        userId: user._id,
        type: 'expense',
        amount: 150000,
        category: 'Bills & Utilities',
        pocketId: bankPocket._id
      });

      const bankAfterExpense = await Pocket.findById(bankPocket._id);
      expect(bankAfterExpense.currentBalance).toBe(600000);
    });
  });
});
