/**
 * @fileoverview PaymentMethod model schema definition.
 * Defines standard constant payment method entities in the database.
 */

import mongoose from 'mongoose';

/**
 * Mongoose schema definition for PaymentMethod entities.
 */
const paymentMethodSchema = new mongoose.Schema({
  name: { type: String, required: true },
  slug: { type: String, required: true, unique: true, index: true },
  icon: { type: String, default: '💳' },
  category: { type: String, enum: ['cash', 'bank', 'card', 'digital', 'credit', 'other'], default: 'other' },
  sortOrder: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

export const PaymentMethod = mongoose.models.PaymentMethod || mongoose.model('PaymentMethod', paymentMethodSchema);
