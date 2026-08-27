/**
 * @fileoverview Integration tests for Category and Subcategory REST API routes.
 * Covers authentication, listing hierarchy, creation, updating, and soft-deleting categories/subcategories.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import app from '../index.js';
import { User } from '../models/user.js';
import { CategoryMaster } from '../models/category_master.js';
import { SubcategoryMaster } from '../models/subcategory_master.js';
import { Category } from '../models/category.js';
import { Subcategory } from '../models/subcategory.js';
import { connectDB, disconnectDB } from '../lib/db.js';
import { generateTokens } from '../services/auth.service.js';

describe('Categories API Routes Integration', () => {
  let user;
  let anotherUser;
  let token;
  let anotherToken;

  beforeAll(async () => {
    await connectDB();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await CategoryMaster.deleteMany({});
    await SubcategoryMaster.deleteMany({});
    await Category.deleteMany({});
    await Subcategory.deleteMany({});

    user = await User.create({
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: 'hash123'
    });
    token = generateTokens(user._id.toString()).accessToken;

    anotherUser = await User.create({
      name: 'Bob',
      email: 'bob@example.com',
      passwordHash: 'hash456'
    });
    anotherToken = generateTokens(anotherUser._id.toString()).accessToken;
  });

  afterAll(async () => {
    await User.deleteMany({});
    await CategoryMaster.deleteMany({});
    await SubcategoryMaster.deleteMany({});
    await Category.deleteMany({});
    await Subcategory.deleteMany({});
    await disconnectDB();
  });

  describe('Authentication protection', () => {
    it('returns 401 unauthorized when request lacks authentication token', async () => {
      const res = await app.request('/api/categories', {
        method: 'GET'
      });
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/categories', () => {
    it('initializes categories on first access and returns hierarchical tree', async () => {
      const res = await app.request('/api/categories', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json).toHaveProperty('data');
      expect(Array.isArray(json.data)).toBe(true);
      expect(json.data.length).toBe(14);

      const foodCategory = json.data.find((c) => c.name === 'Food & Beverage');
      expect(foodCategory).toBeDefined();
      expect(foodCategory.type).toBe('expense');
      expect(Array.isArray(foodCategory.subcategories)).toBe(true);
      expect(foodCategory.subcategories.length).toBeGreaterThan(0);
      expect(foodCategory.subcategories[0]).toHaveProperty('name');
    });
  });

  describe('POST /api/categories', () => {
    it('rejects invalid category payload with missing name or invalid type', async () => {
      const resMissingName = await app.request('/api/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ type: 'expense' })
      });
      expect(resMissingName.status).toBe(400);

      const resInvalidType = await app.request('/api/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: 'Crypto', type: 'crypto_trading' })
      });
      expect(resInvalidType.status).toBe(400);
    });

    it('creates custom category with valid payload', async () => {
      const res = await app.request('/api/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: 'Side Projects',
          type: 'income',
          icon: '🚀',
          color: '#10b981',
          sortOrder: 15
        })
      });

      expect(res.status).toBe(201);
      const category = await res.json();
      expect(category.name).toBe('Side Projects');
      expect(category.type).toBe('income');
      expect(category.icon).toBe('🚀');
      expect(category.color).toBe('#10b981');
      expect(category.sortOrder).toBe(15);
      expect(category.userId).toBe(user._id.toString());
    });
  });

  describe('PUT /api/categories/:id', () => {
    it('updates existing category attributes', async () => {
      const createdCategory = await Category.create({
        userId: user._id,
        name: 'Old Name',
        type: 'expense',
        icon: '📦',
        color: '#aaaaaa'
      });

      const res = await app.request(`/api/categories/${createdCategory._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: 'New Name',
          icon: '✨',
          color: '#3b82f6',
          sortOrder: 2
        })
      });

      expect(res.status).toBe(200);
      const updated = await res.json();
      expect(updated.name).toBe('New Name');
      expect(updated.icon).toBe('✨');
      expect(updated.color).toBe('#3b82f6');
      expect(updated.sortOrder).toBe(2);
    });

    it('returns 404 when updating category owned by another user', async () => {
      const bobCategory = await Category.create({
        userId: anotherUser._id,
        name: 'Bob Cat',
        type: 'expense'
      });

      const res = await app.request(`/api/categories/${bobCategory._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: 'Hacked Name' })
      });

      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/categories/:id/subcategories', () => {
    it('validates missing subcategory name', async () => {
      const category = await Category.create({
        userId: user._id,
        name: 'Tech & Electronics',
        type: 'expense'
      });

      const res = await app.request(`/api/categories/${category._id}/subcategories`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ icon: '💻' })
      });

      expect(res.status).toBe(400);
    });

    it('creates subcategory under valid parent category', async () => {
      const category = await Category.create({
        userId: user._id,
        name: 'Hobbies',
        type: 'expense'
      });

      const res = await app.request(`/api/categories/${category._id}/subcategories`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: 'Photography',
          icon: '📷',
          sortOrder: 1
        })
      });

      expect(res.status).toBe(201);
      const subcategory = await res.json();
      expect(subcategory.name).toBe('Photography');
      expect(subcategory.icon).toBe('📷');
      expect(subcategory.categoryId).toBe(category._id.toString());
      expect(subcategory.userId).toBe(user._id.toString());
    });

    it('returns 404 when category does not exist or belongs to another user', async () => {
      const bobCategory = await Category.create({
        userId: anotherUser._id,
        name: 'Bob Secret Cat',
        type: 'expense'
      });

      const res = await app.request(`/api/categories/${bobCategory._id}/subcategories`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: 'Malicious Sub' })
      });

      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /api/categories/subcategories/:subId', () => {
    it('soft deletes subcategory and excludes it from subsequent category tree requests', async () => {
      const category = await Category.create({
        userId: user._id,
        name: 'Vehicle Expenses',
        type: 'expense'
      });

      const subcategory = await Subcategory.create({
        userId: user._id,
        categoryId: category._id,
        name: 'Car Wash'
      });

      const deleteRes = await app.request(`/api/categories/subcategories/${subcategory._id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      expect(deleteRes.status).toBe(200);
      expect(await deleteRes.json()).toEqual({ status: 'success' });

      const dbSub = await Subcategory.findById(subcategory._id);
      expect(dbSub.isArchived).toBe(true);

      const treeRes = await app.request('/api/categories', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const tree = await treeRes.json();
      const foundCategory = tree.data.find((c) => c._id.toString() === category._id.toString());
      expect(foundCategory.subcategories.length).toBe(0);
    });
  });

  describe('DELETE /api/categories/:id', () => {
    it('soft deletes category and cascades soft deletion to its subcategories', async () => {
      const category = await Category.create({
        userId: user._id,
        name: 'Category To Delete',
        type: 'expense'
      });

      const subcategory1 = await Subcategory.create({
        userId: user._id,
        categoryId: category._id,
        name: 'Sub 1'
      });

      const subcategory2 = await Subcategory.create({
        userId: user._id,
        categoryId: category._id,
        name: 'Sub 2'
      });

      const deleteRes = await app.request(`/api/categories/${category._id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      expect(deleteRes.status).toBe(200);
      expect(await deleteRes.json()).toEqual({ status: 'success' });

      // Verify category is soft-deleted
      const dbCat = await Category.findById(category._id);
      expect(dbCat.isArchived).toBe(true);

      // Verify all child subcategories are soft-deleted
      const dbSub1 = await Subcategory.findById(subcategory1._id);
      const dbSub2 = await Subcategory.findById(subcategory2._id);
      expect(dbSub1.isArchived).toBe(true);
      expect(dbSub2.isArchived).toBe(true);

      // Verify category is excluded from tree
      const treeRes = await app.request('/api/categories', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const tree = await treeRes.json();
      expect(tree.data.find((c) => c._id.toString() === category._id.toString())).toBeUndefined();
    });

    it('returns 404 when attempting to delete non-existent or other user category', async () => {
      const bobCategory = await Category.create({
        userId: anotherUser._id,
        name: 'Bob Category',
        type: 'expense'
      });

      const deleteRes = await app.request(`/api/categories/${bobCategory._id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      expect(deleteRes.status).toBe(404);
    });
  });
});
