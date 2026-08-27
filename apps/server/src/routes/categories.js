/**
 * @fileoverview Category and Subcategory REST API routes.
 * Provides endpoints for retrieving category hierarchy, creating custom categories/subcategories,
 * updating attributes, and soft-deleting categories/subcategories.
 */

import { Hono } from 'hono';
import { requireAuth } from '../middlewares/auth.js';
import { Category } from '../models/category.js';
import { Subcategory } from '../models/subcategory.js';
import { ensureUserCategories, getUserCategoryTree } from '../services/category.service.js';

const categoryRouter = new Hono();
categoryRouter.use('*', requireAuth);

/**
 * Validates category creation request payload.
 *
 * @param {object} payload - The request body payload.
 * @returns {string|null} Error message if invalid, or null if valid.
 */
function validateCategoryPayload(payload) {
  if (!payload.name || typeof payload.name !== 'string' || !payload.name.trim()) {
    return 'Missing or invalid category name';
  }
  const allowedTypes = ['expense', 'income', 'saving'];
  if (!payload.type || !allowedTypes.includes(payload.type)) {
    return `Invalid category type. Must be one of: ${allowedTypes.join(', ')}`;
  }
  return null;
}

/**
 * Validates subcategory creation request payload.
 *
 * @param {object} payload - The request body payload.
 * @returns {string|null} Error message if invalid, or null if valid.
 */
function validateSubcategoryPayload(payload) {
  if (!payload.name || typeof payload.name !== 'string' || !payload.name.trim()) {
    return 'Missing or invalid subcategory name';
  }
  return null;
}

/**
 * Extracts allowed category update fields from the request body.
 *
 * @param {object} body - Request body containing potential category update fields.
 * @returns {object} Sanitized object containing only updatable properties.
 */
function extractCategoryUpdateFields(body) {
  const fields = {};
  if (typeof body.name === 'string' && body.name.trim()) {
    fields.name = body.name.trim();
  }
  if (typeof body.icon === 'string') {
    fields.icon = body.icon;
  }
  if (typeof body.color === 'string') {
    fields.color = body.color;
  }
  if (typeof body.sortOrder === 'number') {
    fields.sortOrder = body.sortOrder;
  }
  return fields;
}

/**
 * GET /api/categories
 * Ensures default categories are initialized and returns the user's category tree with subcategories.
 *
 * @param {import('hono').Context} c - Hono context object.
 * @returns {Promise<Response>} JSON response with category tree.
 */
categoryRouter.get('/', async (c) => {
  try {
    const userId = c.get('userId');
    await ensureUserCategories(userId);
    const data = await getUserCategoryTree(userId);
    return c.json({ data });
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
});

/**
 * POST /api/categories
 * Creates a new custom category for the authenticated user.
 *
 * @param {import('hono').Context} c - Hono context object.
 * @returns {Promise<Response>} JSON response with created category or validation error.
 */
categoryRouter.post('/', async (c) => {
  try {
    const userId = c.get('userId');
    const body = await c.req.json();

    const validationError = validateCategoryPayload(body);
    if (validationError) {
      return c.json({ error: validationError }, 400);
    }

    const category = new Category({
      userId,
      name: body.name.trim(),
      type: body.type,
      icon: body.icon || '🏷️',
      color: body.color || '#6366f1',
      sortOrder: typeof body.sortOrder === 'number' ? body.sortOrder : 0
    });

    await category.save();
    return c.json(category, 201);
  } catch (error) {
    return c.json({ error: error.message }, 400);
  }
});

/**
 * PUT /api/categories/:id
 * Updates mutable fields of an active category belonging to the user.
 *
 * @param {import('hono').Context} c - Hono context object.
 * @returns {Promise<Response>} JSON response with updated category or error.
 */
categoryRouter.put('/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const categoryId = c.req.param('id');
    const body = await c.req.json();

    const updateFields = extractCategoryUpdateFields(body);
    const updatedCategory = await Category.findOneAndUpdate(
      { _id: categoryId, userId, isArchived: { $ne: true } },
      { $set: updateFields },
      { new: true }
    );

    if (!updatedCategory) {
      return c.json({ error: 'Category not found' }, 404);
    }

    return c.json(updatedCategory);
  } catch (error) {
    return c.json({ error: error.message }, 400);
  }
});

/**
 * DELETE /api/categories/:id
 * Soft-deletes a category and cascades soft-deletion to all its associated subcategories.
 *
 * @param {import('hono').Context} c - Hono context object.
 * @returns {Promise<Response>} JSON response indicating success or error.
 */
categoryRouter.delete('/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const categoryId = c.req.param('id');

    const category = await Category.findOneAndUpdate(
      { _id: categoryId, userId, isArchived: { $ne: true } },
      { $set: { isArchived: true } },
      { new: true }
    );

    if (!category) {
      return c.json({ error: 'Category not found' }, 404);
    }

    // Cascade soft deletion to subcategories
    await Subcategory.updateMany(
      { categoryId, userId, isArchived: { $ne: true } },
      { $set: { isArchived: true } }
    );

    return c.json({ status: 'success' });
  } catch (error) {
    return c.json({ error: error.message }, 400);
  }
});

/**
 * POST /api/categories/:id/subcategories
 * Creates a custom subcategory nested under a specific user category.
 *
 * @param {import('hono').Context} c - Hono context object.
 * @returns {Promise<Response>} JSON response with created subcategory or error.
 */
categoryRouter.post('/:id/subcategories', async (c) => {
  try {
    const userId = c.get('userId');
    const categoryId = c.req.param('id');
    const body = await c.req.json();

    const validationError = validateSubcategoryPayload(body);
    if (validationError) {
      return c.json({ error: validationError }, 400);
    }

    const parentCategory = await Category.findOne({
      _id: categoryId,
      userId,
      isArchived: { $ne: true }
    });

    if (!parentCategory) {
      return c.json({ error: 'Category not found' }, 404);
    }

    const subcategory = new Subcategory({
      userId,
      categoryId,
      name: body.name.trim(),
      icon: body.icon || null,
      sortOrder: typeof body.sortOrder === 'number' ? body.sortOrder : 0
    });

    await subcategory.save();
    return c.json(subcategory, 201);
  } catch (error) {
    return c.json({ error: error.message }, 400);
  }
});

/**
 * DELETE /api/categories/subcategories/:subId
 * Soft-deletes a specific subcategory belonging to the user.
 *
 * @param {import('hono').Context} c - Hono context object.
 * @returns {Promise<Response>} JSON response indicating success or error.
 */
categoryRouter.delete('/subcategories/:subId', async (c) => {
  try {
    const userId = c.get('userId');
    const subcategoryId = c.req.param('subId');

    const subcategory = await Subcategory.findOneAndUpdate(
      { _id: subcategoryId, userId, isArchived: { $ne: true } },
      { $set: { isArchived: true } },
      { new: true }
    );

    if (!subcategory) {
      return c.json({ error: 'Subcategory not found' }, 404);
    }

    return c.json({ status: 'success' });
  } catch (error) {
    return c.json({ error: error.message }, 400);
  }
});

export default categoryRouter;
