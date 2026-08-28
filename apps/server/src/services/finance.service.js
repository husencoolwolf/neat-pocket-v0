import { Transaction } from '../models/transaction.js';
import { Pocket } from '../models/pocket.js';
import { PocketEntry } from '../models/pocket_entry.js';
import { UserMonthlySummary } from '../models/user_monthly_summary.js';
import { Category, Subcategory, ensureUserCategories } from './category.service.js';
import { PaymentMethod } from '../models/payment_method.js';
import { seedPaymentMethodsIfEmpty } from './payment_method.service.js';
import mongoose from 'mongoose';

/**
 * Checks whether the active MongoDB topology supports multi-document transactions (e.g. ReplicaSet).
 *
 * @returns {boolean} True if the MongoDB connection is a replica set supporting transactions.
 */
function supportsTransactions() {
  const topologyType = mongoose.connection.client?.topology?.description?.type;
  return Boolean(topologyType && topologyType.toLowerCase().includes('replica'));
}

/**
 * Escapes special characters in a string for safe usage in Regular Expressions.
 *
 * @param {string} string - The raw string to escape.
 * @returns {string} The escaped string.
 */
function escapeRegex(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Resolves a default category for a user when no specific category is provided or matched.
 *
 * @param {string|mongoose.Types.ObjectId} userId - User identifier.
 * @param {string} type - Transaction type ('income', 'expense', 'saving').
 * @param {object} [session] - Optional Mongoose session.
 * @returns {Promise<object>} The matched Category document.
 */
async function resolveDefaultCategoryByType(userId, type, session) {
  let defaultCategory = null;

  if (type === 'income') {
    defaultCategory = await Category.findOne({
      userId,
      name: 'Salary & Wages',
      isArchived: { $ne: true }
    }).session(session);
  } else if (type === 'saving') {
    defaultCategory = await Category.findOne({
      userId,
      name: 'Investments & Capital',
      isArchived: { $ne: true }
    }).session(session);

    if (!defaultCategory) {
      defaultCategory = await Category.findOne({
        userId,
        name: 'Others & Adjustments',
        isArchived: { $ne: true }
      }).session(session);
    }
  } else if (type === 'expense') {
    defaultCategory = await Category.findOne({
      userId,
      name: 'Food & Beverage',
      isArchived: { $ne: true }
    }).session(session);
  }

  if (!defaultCategory) {
    const typeFilter = type === 'saving' ? {} : { type };
    defaultCategory = await Category.findOne({
      userId,
      ...typeFilter,
      isArchived: { $ne: true }
    })
      .sort({ sortOrder: 1, _id: 1 })
      .session(session);
  }

  if (!defaultCategory) {
    defaultCategory = await Category.findOne({
      userId,
      isArchived: { $ne: true }
    })
      .sort({ sortOrder: 1, _id: 1 })
      .session(session);
  }

  if (!defaultCategory) {
    throw new Error('No active category found for user');
  }

  return defaultCategory;
}

export const INDONESIAN_CATEGORY_ALIASES = {
  gaji: 'Salary & Wages',
  salary: 'Salary & Wages',
  upah: 'Salary & Wages',
  makan: 'Food & Beverage',
  makanan: 'Food & Beverage',
  kuliner: 'Food & Beverage',
  transport: 'Transportation',
  transportasi: 'Transportation',
  bensin: 'Transportation',
  tagihan: 'Bills & Utilities',
  listrik: 'Bills & Utilities',
  air: 'Bills & Utilities',
  internet: 'Bills & Utilities',
  belanja: 'Shopping & Personal',
  shopping: 'Shopping & Personal',
  kesehatan: 'Health & Medical',
  obat: 'Health & Medical',
  hiburan: 'Entertainment & Leisure',
  liburan: 'Entertainment & Leisure',
  edukasi: 'Education',
  pendidikan: 'Education',
  kursus: 'Education',
  keluarga: 'Family & Social',
  investasi: 'Investments & Capital',
  bisnis: 'Business & Freelance',
  usaha: 'Business & Freelance',
  hadiah: 'Gifts & Other Income',
  bonus: 'Salary & Wages',
  lainnya: 'Others & Adjustments'
};

/**
 * Finds user category by matching name case-insensitively, alias dictionary, or falls back to default category.
 *
 * @param {string|mongoose.Types.ObjectId} userId - User identifier.
 * @param {string} type - Transaction type ('income', 'expense', 'saving').
 * @param {string} [categoryName] - Category name string provided.
 * @param {object} [session] - Optional Mongoose session.
 * @returns {Promise<object>} The matched Category document.
 */
async function findCategoryByNameOrFallback(userId, type, categoryName, session) {
  if (categoryName && typeof categoryName === 'string' && categoryName.trim()) {
    const trimmedName = categoryName.trim();
    const typeFilter = type === 'saving' ? {} : { type };

    // 1. Direct name match (case-insensitive)
    let matched = await Category.findOne({
      userId,
      name: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i') },
      ...typeFilter,
      isArchived: { $ne: true }
    }).session(session);

    if (!matched && type === 'saving') {
      matched = await Category.findOne({
        userId,
        name: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i') },
        isArchived: { $ne: true }
      }).session(session);
    }

    if (matched) {
      return matched;
    }

    // 2. Alias dictionary match
    const aliasedMasterName = INDONESIAN_CATEGORY_ALIASES[trimmedName.toLowerCase()];
    if (aliasedMasterName) {
      matched = await Category.findOne({
        userId,
        name: { $regex: new RegExp(`^${escapeRegex(aliasedMasterName)}$`, 'i') },
        ...typeFilter,
        isArchived: { $ne: true }
      }).session(session);

      if (!matched && type === 'saving') {
        matched = await Category.findOne({
          userId,
          name: { $regex: new RegExp(`^${escapeRegex(aliasedMasterName)}$`, 'i') },
          isArchived: { $ne: true }
        }).session(session);
      }

      if (matched) {
        return matched;
      }
    }

    // 3. Subcategory name matching
    const matchedSubcategory = await Subcategory.findOne({
      userId,
      name: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i') },
      isArchived: { $ne: true }
    }).session(session);

    if (matchedSubcategory) {
      const parentCat = await Category.findOne({
        _id: matchedSubcategory.categoryId,
        userId,
        ...typeFilter,
        isArchived: { $ne: true }
      }).session(session);

      if (parentCat) {
        return parentCat;
      }
    }
  }

  return resolveDefaultCategoryByType(userId, type, session);
}

/**
 * Validates and resolves category and subcategory for a transaction.
 *
 * @param {object} params - Resolution parameters.
 * @param {string|mongoose.Types.ObjectId} params.userId - User identifier.
 * @param {string} params.type - Transaction type.
 * @param {string|mongoose.Types.ObjectId} [params.categoryId] - Explicit Category ID.
 * @param {string|mongoose.Types.ObjectId} [params.subcategoryId] - Explicit Subcategory ID.
 * @param {string} [params.categoryName] - Provided category name string.
 * @param {object} [params.session] - Optional Mongoose session.
 * @returns {Promise<{categoryId: mongoose.Types.ObjectId, subcategoryId: mongoose.Types.ObjectId|null, category: string}>} Resolved category fields.
 */
async function resolveTransactionCategory({ userId, type, categoryId, subcategoryId, categoryName, session }) {
  let matchedCategory = null;

  if (categoryId) {
    matchedCategory = await Category.findOne({
      _id: categoryId,
      userId,
      isArchived: { $ne: true }
    }).session(session);

    if (!matchedCategory) {
      throw new Error('Category not found or does not belong to user');
    }

    if (type !== 'saving' && matchedCategory.type !== type) {
      throw new Error('Category type must match transaction type');
    }
  } else {
    matchedCategory = await findCategoryByNameOrFallback(userId, type, categoryName, session);
  }

  let resolvedSubcategoryId = null;
  if (subcategoryId) {
    const matchedSubcategory = await Subcategory.findOne({
      _id: subcategoryId,
      userId,
      categoryId: matchedCategory._id,
      isArchived: { $ne: true }
    }).session(session);

    if (!matchedSubcategory) {
      throw new Error('Subcategory not found or does not belong to category');
    }
    resolvedSubcategoryId = matchedSubcategory._id;
  }

  return {
    categoryId: matchedCategory._id,
    subcategoryId: resolvedSubcategoryId,
    category: matchedCategory.name
  };
}

/**
 * Resolves a valid PaymentMethod ObjectId for a transaction.
 * If none is provided or invalid, falls back to the default 'cash' method or the first active method.
 *
 * @param {string|mongoose.Types.ObjectId} [paymentMethodId] - Optional payment method identifier.
 * @param {object} [session] - Optional Mongoose session.
 * @returns {Promise<mongoose.Types.ObjectId>} Resolved PaymentMethod ObjectId.
 */
export async function resolvePaymentMethod(paymentMethodId, session) {
  if (paymentMethodId && mongoose.isValidObjectId(paymentMethodId)) {
    const matchedPm = await PaymentMethod.findOne({
      _id: paymentMethodId,
      isActive: true
    }).session(session);

    if (matchedPm) {
      return matchedPm._id;
    }
  }

  // Fallback to cash or first active payment method
  let defaultPm = await PaymentMethod.findOne({ slug: 'cash', isActive: true }).session(session);
  if (!defaultPm) {
    defaultPm = await PaymentMethod.findOne({ isActive: true }).sort({ sortOrder: 1, _id: 1 }).session(session);
  }

  if (!defaultPm) {
    await seedPaymentMethodsIfEmpty();
    defaultPm = await PaymentMethod.findOne({ slug: 'cash', isActive: true }).session(session);
  }

  if (!defaultPm) {
    throw new Error('No active payment method available in system');
  }

  return defaultPm._id;
}

/**
 * Atomically updates or creates the UserMonthlySummary pre-aggregated document on transaction creation.
 * 
 * @param {object} params - Transaction data containing userId, type, amount, date.
 * @param {object} [session] - Optional Mongoose session.
 */
export async function updateMonthlySummaryOnCreateTransaction({ userId, type, amount, date }, session) {
  const txDate = date ? new Date(date) : new Date();
  const year = txDate.getFullYear();
  const month = txDate.getMonth() + 1;
  const netDelta = type === 'income' ? amount : -amount;

  const sessionOpt = session ? { session } : undefined;

  await UserMonthlySummary.updateOne(
    { userId, year, month },
    {
      $inc: {
        [type]: amount,
        net: netDelta
      }
    },
    { upsert: true, ...sessionOpt }
  );
}

/**
 * Atomically decrements the UserMonthlySummary pre-aggregated document on transaction deletion.
 * 
 * @param {object} params - Transaction data containing userId, type, amount, date.
 * @param {object} [session] - Optional Mongoose session.
 */
export async function updateMonthlySummaryOnDeleteTransaction({ userId, type, amount, date }, session) {
  const txDate = date ? new Date(date) : new Date();
  const year = txDate.getFullYear();
  const month = txDate.getMonth() + 1;
  const netDelta = type === 'income' ? -amount : amount;

  const sessionOpt = session ? { session } : undefined;

  await UserMonthlySummary.updateOne(
    { userId, year, month },
    {
      $inc: {
        [type]: -amount,
        net: netDelta
      }
    },
    sessionOpt
  );
}

/**
 * Retrieves the user's default pocket, falls back to a cash pocket, or creates a default 'Uang Tunai' pocket.
 *
 * @param {string|mongoose.Types.ObjectId} userId - The user ID.
 * @param {object} [session] - Optional Mongoose session.
 * @returns {Promise<object>} The default Pocket document.
 */
export async function getOrCreateDefaultPocket(userId, session) {
  const sessionOpt = session ? { session } : undefined;
  let pocket = await Pocket.findOne({ userId, isDefault: true }).session(session);
  if (!pocket) {
    pocket = await Pocket.findOne({ userId, kind: 'cash' }).session(session);
    if (pocket) {
      pocket.isDefault = true;
      await pocket.save(sessionOpt);
    }
  }
  if (!pocket) {
    pocket = new Pocket({
      userId,
      name: 'Uang Tunai',
      kind: 'cash',
      isDefault: true,
      currentBalance: 0,
      currency: 'IDR'
    });
    await pocket.save(sessionOpt);
  }
  return pocket;
}

/**
 * Determines whether a pocket is an investment/asset pocket requiring unit tracking.
 * Cash and Rekening pockets are monetary fiat pockets and do not track units.
 *
 * @param {object|null} pocket - The pocket model instance.
 * @returns {boolean} True if the pocket is an asset (gold, stock, crypto).
 */
export function isAssetPocket(pocket) {
  return !!(pocket && pocket.kind !== 'cash' && pocket.kind !== 'rekening');
}

/**
 * Executes transaction creation logic including pocket balance calculation, pocket entry generation,
 * and monthly summary updates.
 *
 * @param {object} params - Transaction payload parameters.
 * @param {string|mongoose.Types.ObjectId} params.userId - User identifier.
 * @param {string} params.type - Transaction type ('income', 'expense', 'saving').
 * @param {number} params.amount - Transaction monetary amount.
 * @param {string|mongoose.Types.ObjectId} [params.categoryId] - Optional category ObjectId.
 * @param {string|mongoose.Types.ObjectId} [params.subcategoryId] - Optional subcategory ObjectId.
 * @param {string} [params.category] - Optional category name string.
 * @param {string} [params.note] - Optional transaction note.
 * @param {Date|string} [params.date] - Optional transaction timestamp.
 * @param {string|mongoose.Types.ObjectId} [params.pocketId] - Target pocket identifier.
 * @param {string} [params.source] - Transaction source ('web', 'whatsapp', 'receipt').
 * @param {string} [params.receiptImageUrl] - URL of attached receipt image.
 * @param {Array<string>} [params.labels] - Associated label IDs.
 * @param {string} [params.counterparty] - Transaction counterparty name.
 * @param {string|mongoose.Types.ObjectId} [params.paymentMethodId] - Associated payment method ID.
 * @param {string} [params.location] - Location string.
 * @param {Array<string>} [params.attachments] - Associated attachment IDs.
 * @param {number} [params.units] - Optional asset units count (e.g. grams of gold).
 * @param {number} [params.pricePerUnit] - Optional unit price at transaction time.
 * @param {object} [session] - Optional Mongoose ClientSession.
 * @returns {Promise<{transaction: object, pocketEntry: object|null}>} Resulting transaction and pocket entry.
 */
async function executeCreateTransaction({ userId, type, amount, categoryId, subcategoryId, category, note, date, pocketId, source, receiptImageUrl, labels, counterparty, paymentMethodId, location, attachments, units, pricePerUnit }, session) {
  const sessionOpt = session ? { session } : undefined;
  let createdPocketEntry = null;
  let pocket = null;

  await ensureUserCategories(userId);

  const resolvedCategory = await resolveTransactionCategory({
    userId,
    type,
    categoryId,
    subcategoryId,
    categoryName: category,
    session
  });

  const resolvedPaymentMethodId = await resolvePaymentMethod(paymentMethodId, session);

  if (pocketId) {
    pocket = await Pocket.findOne({ _id: pocketId, userId }).session(session);
    if (!pocket) {
      throw new Error('Pocket not found or does not belong to user');
    }
  } else {
    pocket = await getOrCreateDefaultPocket(userId, session);
    pocketId = pocket._id;
  }

  let effectiveUnits = units ? parseFloat(units) : null;
  let effectivePricePerUnit = pricePerUnit ? parseFloat(pricePerUnit) : null;

  if (pocket && isAssetPocket(pocket) && type === 'saving') {
    if (!amount && effectiveUnits && effectivePricePerUnit) {
      amount = effectiveUnits * effectivePricePerUnit;
    }
    if (!effectivePricePerUnit && pocket.lastPricePerUnit) {
      effectivePricePerUnit = pocket.lastPricePerUnit;
    }
    if (!effectiveUnits && amount && effectivePricePerUnit && effectivePricePerUnit > 0) {
      effectiveUnits = amount / effectivePricePerUnit;
    }
  }

  if (pocket) {
    if (type === 'saving' || type === 'income') {
      if (type === 'saving' && isAssetPocket(pocket)) {
        const addedUnits = effectiveUnits || 0;
        if (addedUnits > 0) {
          pocket.totalUnits = (pocket.totalUnits || 0) + addedUnits;
        }
        if (pocket.lastPricePerUnit && pocket.lastPricePerUnit > 0) {
          pocket.currentBalance = (pocket.totalUnits || 0) * pocket.lastPricePerUnit;
        } else {
          pocket.currentBalance += amount;
        }
      } else {
        pocket.currentBalance += amount;
      }
      await pocket.save(sessionOpt);
    } else if (type === 'expense') {
      pocket.currentBalance -= amount;
      await pocket.save(sessionOpt);
    }
  }

  const transaction = new Transaction({
    userId,
    type,
    amount,
    categoryId: resolvedCategory.categoryId,
    subcategoryId: resolvedCategory.subcategoryId,
    category: resolvedCategory.category,
    note,
    date: date || new Date(),
    source: source || 'web',
    receiptImageUrl: receiptImageUrl || null,
    pocketId: pocketId,
    labels: labels || [],
    counterparty: counterparty || '',
    paymentMethodId: resolvedPaymentMethodId,
    location: location || null,
    attachments: attachments || []
  });
  await transaction.save(sessionOpt);

  if (pocket && type === 'saving') {
    const entry = new PocketEntry({
      pocketId: pocket._id,
      userId,
      transactionId: transaction._id,
      amountIdr: amount,
      units: isAssetPocket(pocket) ? (effectiveUnits || null) : null,
      pricePerUnitAtTime: isAssetPocket(pocket) ? (effectivePricePerUnit || (effectiveUnits > 0 ? (amount / effectiveUnits) : null)) : null,
      note: note || 'Pocket Topup',
      date: date || new Date()
    });
    await entry.save(sessionOpt);
    createdPocketEntry = entry;
  }

  // Pre-aggregate transaction to UserMonthlySummary
  await updateMonthlySummaryOnCreateTransaction({
    userId,
    type,
    amount,
    date: transaction.date
  }, session);

  return { transaction, pocketEntry: createdPocketEntry };
}

/**
 * Creates a financial transaction, updating associated pocket balances and monthly summaries.
 * Wraps operations in a database transaction if supported by the MongoDB cluster.
 *
 * @param {object} data - Transaction creation payload.
 * @returns {Promise<{transaction: object, pocketEntry: object|null}>} Resulting transaction and pocket entry.
 */
export async function createTransaction(data) {
  if (supportsTransactions()) {
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const result = await executeCreateTransaction(data, session);
      await session.commitTransaction();
      session.endSession();
      return result;
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      throw error;
    }
  } else {
    return executeCreateTransaction(data, null);
  }
}

/**
 * Executes deletion of a transaction, reverting pocket balances and monthly summaries.
 *
 * @param {string|mongoose.Types.ObjectId} transactionId - Transaction identifier to delete.
 * @param {string|mongoose.Types.ObjectId} userId - Owner user identifier.
 * @param {object} [session] - Optional Mongoose ClientSession.
 * @returns {Promise<{status: string}>} Deletion confirmation status.
 */
async function executeDeleteTransaction(transactionId, userId, session) {
  const sessionOpt = session ? { session } : undefined;
  const transaction = await Transaction.findOne({ _id: transactionId, userId }).session(session);
  if (!transaction) {
    throw new Error('Transaction not found or does not belong to user');
  }

  if (transaction.pocketId) {
    const pocket = await Pocket.findOne({ _id: transaction.pocketId, userId }).session(session);
    if (pocket) {
      if (transaction.type === 'saving' || transaction.type === 'income') {
        pocket.currentBalance -= transaction.amount;
        if (transaction.type === 'saving' && isAssetPocket(pocket)) {
          const price = pocket.lastPricePerUnit || 0;
          if (price > 0) {
            pocket.totalUnits = Math.max(0, (pocket.totalUnits || 0) - (transaction.amount / price));
          }
        }
        await pocket.save(sessionOpt);
      } else if (transaction.type === 'expense') {
        pocket.currentBalance += transaction.amount;
        await pocket.save(sessionOpt);
      }
    }
  }

  if (transaction.type === 'saving') {
    await PocketEntry.deleteOne({ transactionId: transaction._id, userId }).session(session);
  }

  // Revert pre-aggregated UserMonthlySummary
  await updateMonthlySummaryOnDeleteTransaction({
    userId,
    type: transaction.type,
    amount: transaction.amount,
    date: transaction.date
  }, session);

  await Transaction.deleteOne({ _id: transactionId }).session(session);
  return { status: 'success' };
}

/**
 * Executes update of an existing transaction, reconciling pocket balances,
 * pocket entries, categories, and monthly summaries.
 *
 * @param {string|mongoose.Types.ObjectId} transactionId - Transaction identifier.
 * @param {string|mongoose.Types.ObjectId} userId - Owner user identifier.
 * @param {object} updateData - Updated transaction properties.
 * @param {object} [session] - Optional Mongoose ClientSession.
 * @returns {Promise<{transaction: object, pocketEntry: object|null}>} Updated transaction and pocket entry.
 */
async function executeEditTransaction(transactionId, userId, updateData, session) {
  const sessionOpt = session ? { session } : undefined;
  const existingTx = await Transaction.findOne({ _id: transactionId, userId }).session(session);
  if (!existingTx) {
    throw new Error('Transaction not found or does not belong to user');
  }

  const newType = updateData.type || existingTx.type;
  const newAmount = updateData.amount !== undefined ? updateData.amount : existingTx.amount;
  const newPocketId = updateData.pocketId !== undefined ? updateData.pocketId : existingTx.pocketId;
  const newDate = updateData.date ? new Date(updateData.date) : existingTx.date;

  // 1. Resolve Category if categoryId / subcategoryId / category changed
  let resolvedCategory = {
    categoryId: existingTx.categoryId,
    subcategoryId: existingTx.subcategoryId,
    category: existingTx.category
  };

  if (updateData.categoryId !== undefined || updateData.category !== undefined || updateData.type !== undefined) {
    resolvedCategory = await resolveTransactionCategory({
      userId,
      type: newType,
      categoryId: updateData.categoryId !== undefined ? updateData.categoryId : existingTx.categoryId,
      subcategoryId: updateData.subcategoryId !== undefined ? updateData.subcategoryId : existingTx.subcategoryId,
      categoryName: updateData.category !== undefined ? updateData.category : existingTx.category,
      session
    });
  } else if (updateData.subcategoryId !== undefined) {
    if (updateData.subcategoryId) {
      const matchedSubcategory = await Subcategory.findOne({
        _id: updateData.subcategoryId,
        userId,
        categoryId: existingTx.categoryId,
        isArchived: { $ne: true }
      }).session(session);
      if (!matchedSubcategory) {
        throw new Error('Subcategory not found or does not belong to category');
      }
      resolvedCategory.subcategoryId = matchedSubcategory._id;
    } else {
      resolvedCategory.subcategoryId = null;
    }
  }

  // 2. Revert Old Pocket Impact
  if (existingTx.pocketId) {
    const oldPocket = await Pocket.findOne({ _id: existingTx.pocketId, userId }).session(session);
    if (oldPocket) {
      if (existingTx.type === 'saving' || existingTx.type === 'income') {
        oldPocket.currentBalance -= existingTx.amount;
        if (existingTx.type === 'saving' && isAssetPocket(oldPocket)) {
          const price = oldPocket.lastPricePerUnit || 0;
          if (price > 0) {
            oldPocket.totalUnits = Math.max(0, (oldPocket.totalUnits || 0) - (existingTx.amount / price));
          }
        }
        await oldPocket.save(sessionOpt);
      } else if (existingTx.type === 'expense') {
        oldPocket.currentBalance += existingTx.amount;
        await oldPocket.save(sessionOpt);
      }
    }
  }

  // 3. Apply New Pocket Impact
  let targetPocket = null;
  if (newPocketId) {
    targetPocket = await Pocket.findOne({ _id: newPocketId, userId }).session(session);
    if (!targetPocket) {
      throw new Error('Target pocket not found or does not belong to user');
    }
    if (newType === 'saving' || newType === 'income') {
      targetPocket.currentBalance += newAmount;
      if (newType === 'saving' && isAssetPocket(targetPocket)) {
        const price = targetPocket.lastPricePerUnit || 0;
        if (price > 0) {
          const addedUnits = newAmount / price;
          targetPocket.totalUnits = (targetPocket.totalUnits || 0) + addedUnits;
        }
      }
      await targetPocket.save(sessionOpt);
    } else if (newType === 'expense') {
      targetPocket.currentBalance -= newAmount;
      await targetPocket.save(sessionOpt);
    }
  }

  // 4. Reconcile PocketEntry for Savings
  let updatedPocketEntry = null;
  if (existingTx.type === 'saving' && newType !== 'saving') {
    await PocketEntry.deleteOne({ transactionId: existingTx._id, userId }).session(session);
  } else if (newType === 'saving') {
    const price = (targetPocket && targetPocket.lastPricePerUnit) || 0;
    const addedUnits = price > 0 ? (newAmount / price) : 0;

    const existingEntry = await PocketEntry.findOne({ transactionId: existingTx._id, userId }).session(session);
    if (existingEntry) {
      existingEntry.pocketId = newPocketId;
      existingEntry.amountIdr = newAmount;
      existingEntry.units = isAssetPocket(targetPocket) ? addedUnits : null;
      existingEntry.pricePerUnitAtTime = isAssetPocket(targetPocket) ? price : null;
      existingEntry.note = updateData.note !== undefined ? updateData.note : existingTx.note;
      existingEntry.date = newDate;
      await existingEntry.save(sessionOpt);
      updatedPocketEntry = existingEntry;
    } else if (targetPocket) {
      const newEntry = new PocketEntry({
        pocketId: targetPocket._id,
        userId,
        transactionId: existingTx._id,
        amountIdr: newAmount,
        units: isAssetPocket(targetPocket) ? addedUnits : null,
        pricePerUnitAtTime: isAssetPocket(targetPocket) ? price : null,
        note: updateData.note !== undefined ? updateData.note : 'Pocket Topup',
        date: newDate
      });
      await newEntry.save(sessionOpt);
      updatedPocketEntry = newEntry;
    }
  }

  // 5. Reconcile UserMonthlySummary
  await updateMonthlySummaryOnDeleteTransaction({
    userId,
    type: existingTx.type,
    amount: existingTx.amount,
    date: existingTx.date
  }, session);

  await updateMonthlySummaryOnCreateTransaction({
    userId,
    type: newType,
    amount: newAmount,
    date: newDate
  }, session);

  // 6. Update Transaction Document
  existingTx.type = newType;
  existingTx.amount = newAmount;
  existingTx.categoryId = resolvedCategory.categoryId;
  existingTx.subcategoryId = resolvedCategory.subcategoryId;
  existingTx.category = resolvedCategory.category;
  existingTx.pocketId = newPocketId;
  existingTx.date = newDate;

  if (updateData.note !== undefined) existingTx.note = updateData.note;
  if (updateData.counterparty !== undefined) existingTx.counterparty = updateData.counterparty;
  if (updateData.paymentMethodId !== undefined) existingTx.paymentMethodId = updateData.paymentMethodId || null;
  if (updateData.location !== undefined) existingTx.location = updateData.location || null;
  if (updateData.labels !== undefined) existingTx.labels = updateData.labels;
  if (updateData.attachments !== undefined) existingTx.attachments = updateData.attachments;

  await existingTx.save(sessionOpt);

  const populatedTx = await Transaction.findById(existingTx._id)
    .populate('pocketId')
    .populate('labels')
    .populate('attachments')
    .populate('categoryId')
    .populate('subcategoryId')
    .populate('paymentMethodId')
    .session(session);

  return { transaction: populatedTx || existingTx, pocketEntry: updatedPocketEntry };
}

/**
 * Updates a financial transaction, reconciling pocket balances and monthly summaries.
 * Wraps operations in a database transaction if supported by the MongoDB cluster.
 *
 * @param {string|mongoose.Types.ObjectId} transactionId - Transaction identifier.
 * @param {string|mongoose.Types.ObjectId} userId - Owner user identifier.
 * @param {object} updateData - Updated transaction payload.
 * @returns {Promise<{transaction: object, pocketEntry: object|null}>} Updated transaction and pocket entry.
 */
export async function updateTransaction(transactionId, userId, updateData) {
  if (supportsTransactions()) {
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const result = await executeEditTransaction(transactionId, userId, updateData, session);
      await session.commitTransaction();
      session.endSession();
      return result;
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      throw error;
    }
  } else {
    return executeEditTransaction(transactionId, userId, updateData, null);
  }
}

/**
 * Deletes a financial transaction and reverts its impact on pocket balances and monthly summaries.
 * Uses atomic transactions if supported by the MongoDB cluster.
 *
 * @param {string|mongoose.Types.ObjectId} transactionId - Transaction ID.
 * @param {string|mongoose.Types.ObjectId} userId - Owner user ID.
 * @returns {Promise<{status: string}>} Status object indicating success.
 */
export async function deleteTransaction(transactionId, userId) {
  if (supportsTransactions()) {
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const result = await executeDeleteTransaction(transactionId, userId, session);
      await session.commitTransaction();
      session.endSession();
      return result;
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      throw error;
    }
  } else {
    return executeDeleteTransaction(transactionId, userId, null);
  }
}
