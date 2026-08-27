/**
 * @fileoverview Payment Methods API routes.
 * Exposes endpoints for retrieving system constant payment methods.
 */

import { Hono } from 'hono';
import { requireAuth } from '../middlewares/auth.js';
import { getAllPaymentMethods } from '../services/payment_method.service.js';

const pmRouter = new Hono();
pmRouter.use('*', requireAuth);

/**
 * GET /api/payment-methods
 * Returns all active system payment methods sorted by sort order.
 */
pmRouter.get('/', async (c) => {
  try {
    const methods = await getAllPaymentMethods();
    return c.json({ data: methods });
  } catch (e) {
    return c.json({ error: e.message }, 500);
  }
});

export default pmRouter;
