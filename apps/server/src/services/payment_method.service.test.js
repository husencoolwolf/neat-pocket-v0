import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { connectDB, disconnectDB } from '../lib/db.js';
import { PaymentMethod } from '../models/payment_method.js';
import { seedPaymentMethodsIfEmpty, getAllPaymentMethods, DEFAULT_PAYMENT_METHODS } from './payment_method.service.js';

describe('Payment Method Master Service', () => {
  beforeAll(async () => {
    await connectDB();
    await PaymentMethod.deleteMany({});
  });

  afterAll(async () => {
    await PaymentMethod.deleteMany({});
    await disconnectDB();
  });

  it('idempotently seeds default payment methods with standard ObjectIds', async () => {
    await seedPaymentMethodsIfEmpty();
    const count = await PaymentMethod.countDocuments();
    expect(count).toBe(DEFAULT_PAYMENT_METHODS.length);

    const first = await PaymentMethod.findOne({ slug: 'cash' });
    expect(first).toBeDefined();
    expect(first.name).toBe('Tunai (Cash)');
    expect(first.icon).toBe('💵');
    expect(first._id).toBeDefined();

    // Call again to verify idempotence
    await seedPaymentMethodsIfEmpty();
    const countAfter = await PaymentMethod.countDocuments();
    expect(countAfter).toBe(DEFAULT_PAYMENT_METHODS.length);
  });

  it('getAllPaymentMethods retrieves active payment methods sorted', async () => {
    const list = await getAllPaymentMethods();
    expect(list.length).toBe(DEFAULT_PAYMENT_METHODS.length);
    expect(list[0].slug).toBe('cash');
    expect(list[1].slug).toBe('bank_transfer');
  });
});
