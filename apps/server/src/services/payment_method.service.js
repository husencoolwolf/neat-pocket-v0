/**
 * @fileoverview Payment Method Master Service.
 * Manages the idempotent seeding and retrieval of standard system payment methods.
 */

import { PaymentMethod } from '../models/payment_method.js';

/**
 * Standard list of constant payment methods.
 */
export const DEFAULT_PAYMENT_METHODS = [
  { name: 'Tunai (Cash)', slug: 'cash', icon: '💵', category: 'cash', sortOrder: 1, isActive: true },
  { name: 'Transfer Bank / VA', slug: 'bank_transfer', icon: '🏦', category: 'bank', sortOrder: 2, isActive: true },
  { name: 'QRIS / QR Payment', slug: 'qris', icon: '📱', category: 'digital', sortOrder: 3, isActive: true },
  { name: 'Kartu Debit', slug: 'debit_card', icon: '💳', category: 'card', sortOrder: 4, isActive: true },
  { name: 'Kartu Kredit', slug: 'credit_card', icon: '💳', category: 'card', sortOrder: 5, isActive: true },
  { name: 'E-Wallet', slug: 'e_wallet', icon: '👛', category: 'digital', sortOrder: 6, isActive: true },
  { name: 'Paylater / BNPL', slug: 'paylater', icon: '⏳', category: 'credit', sortOrder: 7, isActive: true },
  { name: 'Debit Otomatis', slug: 'auto_debit', icon: '🔄', category: 'bank', sortOrder: 8, isActive: true },
  { name: 'Lainnya (Other)', slug: 'other', icon: '🪙', category: 'other', sortOrder: 9, isActive: true }
];

/**
 * Idempotently seeds the master payment methods if the collection is empty.
 * @returns {Promise<void>}
 */
export async function seedPaymentMethodsIfEmpty() {
  try {
    const count = await PaymentMethod.countDocuments();
    if (count === 0) {
      await PaymentMethod.insertMany(DEFAULT_PAYMENT_METHODS);
    } else {
      // Upsert to ensure all default slugs exist without overriding existing documents
      for (const pm of DEFAULT_PAYMENT_METHODS) {
        await PaymentMethod.updateOne(
          { slug: pm.slug },
          { $setOnInsert: pm },
          { upsert: true }
        );
      }
    }
  } catch (error) {
    console.error('Failed to seed payment methods:', error);
  }
}

/**
 * Retrieves all active payment methods sorted by sort order.
 * @returns {Promise<Array<import('../models/payment_method.js').PaymentMethod>>}
 */
export async function getAllPaymentMethods() {
  await seedPaymentMethodsIfEmpty();
  return PaymentMethod.find({ isActive: true }).sort({ sortOrder: 1, name: 1 });
}
