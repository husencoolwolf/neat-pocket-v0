/**
 * @fileoverview Integration and validation tests for Mongoose data models.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { Pocket } from './pocket.js';
import { Transaction } from './transaction.js';
import { Label } from './label.js';
import { PaymentMethod } from './payment_method.js';
import { Attachment } from './attachment.js';
import { connectDB, disconnectDB } from '../lib/db.js';

/**
 * Test suite for verifying schema validation rules across models.
 */
describe('Schemas Validation', () => {
  beforeAll(async () => {
    await connectDB();
  });

  afterAll(async () => {
    await disconnectDB();
  });

  /**
   * Test validating that Pocket schema rejects documents missing required fields.
   */
  it('requires vital fields in Pocket', async () => {
    const pocket = new Pocket({});
    await expect(pocket.validate()).rejects.toThrow();
  });

  /**
   * Test validating that Pocket schema accepts valid kind values including 'rekening'.
   */
  it('accepts valid kind values in Pocket including rekening', async () => {
    const validKinds = ['cash', 'rekening', 'gold', 'stock', 'crypto'];
    for (const kind of validKinds) {
      const pocket = new Pocket({
        userId: new mongoose.Types.ObjectId(),
        name: `Pocket ${kind}`,
        kind
      });
      await expect(pocket.validate()).resolves.toBeUndefined();
    }
  });

  /**
   * Test validating that Pocket schema rejects invalid kind values.
   */
  it('rejects invalid kind in Pocket', async () => {
    const pocket = new Pocket({
      userId: new mongoose.Types.ObjectId(),
      name: 'Invalid Pocket',
      kind: 'property'
    });
    await expect(pocket.validate()).rejects.toThrow();
  });

  /**
   * Test validating that Transaction schema rejects invalid transaction type values.
   */
  it('requires valid type in Transaction', async () => {
    const transaction = new Transaction({
      userId: new mongoose.Types.ObjectId(),
      type: 'invalid',
      amount: 1000,
      category: 'Food'
    });
    await expect(transaction.validate()).rejects.toThrow();
  });

  /**
   * Test validating that Transaction schema rejects negative amount values.
   */
  it('rejects negative amount in Transaction', async () => {
    const transaction = new Transaction({
      userId: new mongoose.Types.ObjectId(),
      type: 'expense',
      amount: -10,
      category: 'Food'
    });
    await expect(transaction.validate()).rejects.toThrow();
  });

  /**
   * Test validating that Transaction schema rejects documents missing categoryId.
   */
  it('requires categoryId in Transaction', async () => {
    const transaction = new Transaction({
      userId: new mongoose.Types.ObjectId(),
      paymentMethodId: new mongoose.Types.ObjectId(),
      type: 'expense',
      amount: 100,
      category: 'Food'
    });
    await expect(transaction.validate()).rejects.toThrow();
  });

  /**
   * Test validating that Transaction schema rejects documents missing paymentMethodId.
   */
  it('requires paymentMethodId in Transaction', async () => {
    const transaction = new Transaction({
      userId: new mongoose.Types.ObjectId(),
      categoryId: new mongoose.Types.ObjectId(),
      type: 'expense',
      amount: 100,
      category: 'Food'
    });
    await expect(transaction.validate()).rejects.toThrow();
  });

  /**
   * Test validating that Transaction schema allows zero amount values.
   */
  it('allows zero amount in Transaction', async () => {
    const transaction = new Transaction({
      userId: new mongoose.Types.ObjectId(),
      categoryId: new mongoose.Types.ObjectId(),
      paymentMethodId: new mongoose.Types.ObjectId(),
      type: 'expense',
      amount: 0,
      category: 'Food'
    });
    await expect(transaction.validate()).resolves.toBeUndefined();
  });

  /**
   * Test validating attachment ObjectId array elements in Transaction schema.
   */
  it('validates attachments in Transaction as an array of Attachment ObjectIds', async () => {
    const validAttachmentId = new mongoose.Types.ObjectId();
    const validTransaction = new Transaction({
      userId: new mongoose.Types.ObjectId(),
      categoryId: new mongoose.Types.ObjectId(),
      paymentMethodId: new mongoose.Types.ObjectId(),
      type: 'expense',
      amount: 100,
      category: 'Food',
      attachments: [validAttachmentId]
    });
    await expect(validTransaction.validate()).resolves.toBeUndefined();
    expect(validTransaction.attachments[0]).toEqual(validAttachmentId);

    const invalidTransaction = new Transaction({
      userId: new mongoose.Types.ObjectId(),
      categoryId: new mongoose.Types.ObjectId(),
      paymentMethodId: new mongoose.Types.ObjectId(),
      type: 'expense',
      amount: 100,
      category: 'Food',
      attachments: ['invalid-object-id']
    });
    await expect(invalidTransaction.validate()).rejects.toThrow();
  });

  /**
   * Test validating that Label schema requires a name field.
   */
  it('requires name in Label', async () => {
    const label = new Label({
      userId: new mongoose.Types.ObjectId()
    });
    await expect(label.validate()).rejects.toThrow();
  });

  /**
   * Test validating that PaymentMethod schema requires a name field.
   */
  it('requires name in PaymentMethod', async () => {
    const pm = new PaymentMethod({
      userId: new mongoose.Types.ObjectId()
    });
    await expect(pm.validate()).rejects.toThrow();
  });

  /**
   * Test validating required fields in Attachment schema.
   */
  it('fails when userId, filename, storedFilename, or size are missing in Attachment', async () => {
    const attachmentEmpty = new Attachment({});
    await expect(attachmentEmpty.validate()).rejects.toThrow();

    const attachmentMissingUserId = new Attachment({
      filename: 'receipt.png',
      storedFilename: 'receipt_123.webp',
      size: 1024
    });
    await expect(attachmentMissingUserId.validate()).rejects.toThrow();

    const attachmentMissingFilename = new Attachment({
      userId: new mongoose.Types.ObjectId(),
      storedFilename: 'receipt_123.webp',
      size: 1024
    });
    await expect(attachmentMissingFilename.validate()).rejects.toThrow();

    const attachmentMissingStoredFilename = new Attachment({
      userId: new mongoose.Types.ObjectId(),
      filename: 'receipt.png',
      size: 1024
    });
    await expect(attachmentMissingStoredFilename.validate()).rejects.toThrow();

    const attachmentMissingSize = new Attachment({
      userId: new mongoose.Types.ObjectId(),
      filename: 'receipt.png',
      storedFilename: 'receipt_123.webp'
    });
    await expect(attachmentMissingSize.validate()).rejects.toThrow();
  });

  /**
   * Test validating that Attachment schema sets default mimeType when valid properties are supplied.
   */
  it('passes when valid values are provided for Attachment, defaulting mimeType to image/webp', async () => {
    const validAttachment = new Attachment({
      userId: new mongoose.Types.ObjectId(),
      filename: 'receipt.png',
      storedFilename: 'receipt_123.webp',
      size: 1024
    });
    await expect(validAttachment.validate()).resolves.toBeUndefined();
    expect(validAttachment.mimeType).toBe('image/webp');
  });

  /**
   * Test validating PaymentMethod schema rules.
   */
  it('validates PaymentMethod schema required fields', async () => {
    const validPm = new PaymentMethod({
      name: 'Tunai (Cash)',
      slug: 'cash',
      icon: '💵',
      category: 'cash'
    });
    await expect(validPm.validate()).resolves.toBeUndefined();

    const invalidPm = new PaymentMethod({});
    await expect(invalidPm.validate()).rejects.toThrow();
  });
});

