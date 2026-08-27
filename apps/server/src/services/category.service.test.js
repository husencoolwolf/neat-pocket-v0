/**
 * @fileoverview Unit and integration tests for Category and Subcategory master service and models.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../lib/db.js';
import { CategoryMaster } from '../models/category_master.js';
import { SubcategoryMaster } from '../models/subcategory_master.js';
import { Category } from '../models/category.js';
import { Subcategory } from '../models/subcategory.js';
import { User } from '../models/user.js';
import {
  MASTER_CATEGORIES,
  seedMasterCategoriesIfEmpty,
  cloneMasterCategoriesToUser,
  ensureUserCategories,
  getUserCategoryTree
} from './category.service.js';

describe('Category Service Logic', () => {
  let testUser;
  let anotherUser;

  beforeAll(async () => {
    await connectDB();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await CategoryMaster.deleteMany({});
    await SubcategoryMaster.deleteMany({});
    await Category.deleteMany({});
    await Subcategory.deleteMany({});

    testUser = await User.create({
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: 'hash123'
    });

    anotherUser = await User.create({
      name: 'Bob',
      email: 'bob@example.com',
      passwordHash: 'hash456'
    });
  });

  afterAll(async () => {
    await User.deleteMany({});
    await CategoryMaster.deleteMany({});
    await SubcategoryMaster.deleteMany({});
    await Category.deleteMany({});
    await Subcategory.deleteMany({});
    await disconnectDB();
  });

  describe('CategoryMaster & SubcategoryMaster Models Validation', () => {
    it('requires name and type for CategoryMaster', async () => {
      const invalidMaster = new CategoryMaster({});
      await expect(invalidMaster.validate()).rejects.toThrow();

      const invalidTypeMaster = new CategoryMaster({
        name: 'Invalid Type',
        type: 'investment'
      });
      await expect(invalidTypeMaster.validate()).rejects.toThrow();
    });

    it('requires categoryMasterId and name for SubcategoryMaster', async () => {
      const invalidSub = new SubcategoryMaster({});
      await expect(invalidSub.validate()).rejects.toThrow();

      const validSub = new SubcategoryMaster({
        categoryMasterId: new mongoose.Types.ObjectId(),
        name: 'Groceries'
      });
      await expect(validSub.validate()).resolves.toBeUndefined();
    });

    it('requires userId, name, and valid type for Category', async () => {
      const invalidCategory = new Category({});
      await expect(invalidCategory.validate()).rejects.toThrow();

      const validCategory = new Category({
        userId: testUser._id,
        name: 'Food',
        type: 'expense'
      });
      await expect(validCategory.validate()).resolves.toBeUndefined();

      const savingCategory = new Category({
        userId: testUser._id,
        name: 'Emergency Fund',
        type: 'saving'
      });
      await expect(savingCategory.validate()).resolves.toBeUndefined();
    });

    it('requires userId, categoryId, and name for Subcategory', async () => {
      const invalidSub = new Subcategory({});
      await expect(invalidSub.validate()).rejects.toThrow();

      const validSub = new Subcategory({
        userId: testUser._id,
        categoryId: new mongoose.Types.ObjectId(),
        name: 'Daily Meals'
      });
      await expect(validSub.validate()).resolves.toBeUndefined();
    });
  });

  describe('seedMasterCategoriesIfEmpty', () => {
    it('seeds 14 master categories (10 expense, 4 income) and all subcategories when empty', async () => {
      const result = await seedMasterCategoriesIfEmpty();
      expect(result.seeded).toBe(true);
      expect(result.count).toBe(14);

      const totalCategories = await CategoryMaster.countDocuments();
      expect(totalCategories).toBe(14);

      const expenseCount = await CategoryMaster.countDocuments({ type: 'expense' });
      const incomeCount = await CategoryMaster.countDocuments({ type: 'income' });
      expect(expenseCount).toBe(10);
      expect(incomeCount).toBe(4);

      // Verify total subcategories count matches master list definitions
      const expectedTotalSubcategories = MASTER_CATEGORIES.reduce(
        (sum, cat) => sum + cat.subcategories.length,
        0
      );
      const totalSubcategories = await SubcategoryMaster.countDocuments();
      expect(totalSubcategories).toBe(expectedTotalSubcategories);
    });

    it('is idempotent and does not recreate documents if already seeded', async () => {
      const firstRun = await seedMasterCategoriesIfEmpty();
      expect(firstRun.seeded).toBe(true);
      expect(firstRun.count).toBe(14);

      const secondRun = await seedMasterCategoriesIfEmpty();
      expect(secondRun.seeded).toBe(false);
      expect(secondRun.count).toBe(14);

      const finalCount = await CategoryMaster.countDocuments();
      expect(finalCount).toBe(14);
    });
  });

  describe('cloneMasterCategoriesToUser', () => {
    it('clones all master categories and subcategories to the specified user', async () => {
      const userCategories = await cloneMasterCategoriesToUser(testUser._id);
      expect(userCategories.length).toBe(14);

      const dbUserCategories = await Category.find({ userId: testUser._id });
      expect(dbUserCategories.length).toBe(14);

      const expectedTotalSubcategories = MASTER_CATEGORIES.reduce(
        (sum, cat) => sum + cat.subcategories.length,
        0
      );
      const dbUserSubcategories = await Subcategory.find({ userId: testUser._id });
      expect(dbUserSubcategories.length).toBe(expectedTotalSubcategories);

      // Verify categoryMasterId and subcategoryMasterId links
      const foodCat = dbUserCategories.find((c) => c.name === 'Food & Beverage');
      expect(foodCat).toBeDefined();
      expect(foodCat.categoryMasterId).toBeDefined();
      expect(foodCat.type).toBe('expense');

      const foodSubs = dbUserSubcategories.filter(
        (s) => s.categoryId.toString() === foodCat._id.toString()
      );
      expect(foodSubs.length).toBe(5);
      expect(foodSubs.map((s) => s.name)).toContain('Daily Meals');
      expect(foodSubs[0].subcategoryMasterId).toBeDefined();
    });
  });

  describe('ensureUserCategories', () => {
    it('initializes categories for a user with zero categories', async () => {
      const result = await ensureUserCategories(testUser._id);
      expect(result.initialized).toBe(true);
      expect(result.count).toBe(14);

      const userCategoryCount = await Category.countDocuments({ userId: testUser._id });
      expect(userCategoryCount).toBe(14);
    });

    it('does not re-clone categories if user already has existing categories', async () => {
      await Category.create({
        userId: testUser._id,
        name: 'Custom Category',
        type: 'expense'
      });

      const result = await ensureUserCategories(testUser._id);
      expect(result.initialized).toBe(false);
      expect(result.count).toBe(1);

      const totalCategories = await Category.countDocuments({ userId: testUser._id });
      expect(totalCategories).toBe(1);
    });
  });

  describe('getUserCategoryTree', () => {
    it('returns categories with nested subcategories correctly for the user', async () => {
      await cloneMasterCategoriesToUser(testUser._id);

      const tree = await getUserCategoryTree(testUser._id);
      expect(tree.length).toBe(14);

      const foodCategory = tree.find((c) => c.name === 'Food & Beverage');
      expect(foodCategory).toBeDefined();
      expect(Array.isArray(foodCategory.subcategories)).toBe(true);
      expect(foodCategory.subcategories.length).toBe(5);
      expect(foodCategory.subcategories[0]).toHaveProperty('name');
    });

    it('excludes archived categories and archived subcategories', async () => {
      await cloneMasterCategoriesToUser(testUser._id);

      const treeBeforeArchive = await getUserCategoryTree(testUser._id);
      const categoryToArchive = treeBeforeArchive[0];
      const categoryWithSubToArchive = treeBeforeArchive[1];
      const subcategoryToArchive = categoryWithSubToArchive.subcategories[0];

      // Archive one category
      await Category.findByIdAndUpdate(categoryToArchive._id, { isArchived: true });

      // Archive one subcategory
      await Subcategory.findByIdAndUpdate(subcategoryToArchive._id, { isArchived: true });

      const treeAfterArchive = await getUserCategoryTree(testUser._id);
      expect(treeAfterArchive.length).toBe(13);
      expect(treeAfterArchive.find((c) => c._id.toString() === categoryToArchive._id.toString())).toBeUndefined();

      const updatedCategory = treeAfterArchive.find(
        (c) => c._id.toString() === categoryWithSubToArchive._id.toString()
      );
      expect(updatedCategory).toBeDefined();
      expect(
        updatedCategory.subcategories.find(
          (s) => s._id.toString() === subcategoryToArchive._id.toString()
        )
      ).toBeUndefined();
    });

    it('isolates user category trees across different users', async () => {
      await cloneMasterCategoriesToUser(testUser._id);

      // Bob only has one custom category
      const bobCategory = await Category.create({
        userId: anotherUser._id,
        name: 'Bob Only Category',
        type: 'income'
      });

      const aliceTree = await getUserCategoryTree(testUser._id);
      const bobTree = await getUserCategoryTree(anotherUser._id);

      expect(aliceTree.length).toBe(14);
      expect(bobTree.length).toBe(1);
      expect(bobTree[0]._id.toString()).toBe(bobCategory._id.toString());
      expect(bobTree[0].subcategories).toEqual([]);
    });
  });
});
