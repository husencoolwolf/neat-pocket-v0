/**
 * @fileoverview Transaction model schema definition.
 * Enforces schema validation for user ownership, transaction type, non-negative amount,
 * category, and associated relations (pockets, labels, attachments, payment methods).
 */

import mongoose from 'mongoose';
import './user.js';
import './pocket.js';
import './label.js';
import './payment_method.js';
import './attachment.js';

/**
 * Mongoose schema definition for Transaction entities.
 */
const transactionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['income', 'expense', 'saving'], required: true },
  amount: { type: Number, required: true, min: 0 },
  category: { type: String, required: true },
  note: { type: String, default: "" },
  date: { type: Date, required: true, default: Date.now, index: true },
  source: { type: String, enum: ['web', 'whatsapp', 'receipt'], default: 'web' },
  receiptImageUrl: { type: String, default: null },
  pocketId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pocket', default: null, index: true },
  labels: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Label', default: [] }],
  counterparty: { type: String, default: "" },
  paymentMethodId: { type: mongoose.Schema.Types.ObjectId, ref: 'PaymentMethod', default: null, index: true },
  location: { type: String, default: null },
  attachments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Attachment', default: [] }]
}, { timestamps: true });

/**
 * Mongoose model for managing Transaction documents in MongoDB.
 */
export const Transaction = mongoose.models.Transaction || mongoose.model('Transaction', transactionSchema);

