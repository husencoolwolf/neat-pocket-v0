import { Transaction } from '../models/transaction.js';
import { Pocket } from '../models/pocket.js';
import { PocketEntry } from '../models/pocket_entry.js';
import { UserMonthlySummary } from '../models/user_monthly_summary.js';
import mongoose from 'mongoose';

// Helper to check if database supports replica sets/transactions
function supportsTransactions() {
  const topologyType = mongoose.connection.client?.topology?.description?.type;
  return topologyType && topologyType.toLowerCase().includes('replica');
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

async function executeCreateTransaction({ userId, type, amount, category, note, date, pocketId, source, receiptImageUrl, labels, counterparty, paymentMethodId, location, attachments }, session) {
  const sessionOpt = session ? { session } : undefined;
  let createdPocketEntry = null;
  let pocket = null;

  if (pocketId) {
    pocket = await Pocket.findOne({ _id: pocketId, userId }).session(session);
    if (!pocket) {
      throw new Error('Pocket not found or does not belong to user');
    }

    if (type === 'saving' || type === 'income') {
      pocket.currentBalance += amount;
      if (type === 'saving' && pocket.kind !== 'cash') {
        const price = pocket.lastPricePerUnit || 0;
        if (price > 0) {
          const addedUnits = amount / price;
          pocket.totalUnits = (pocket.totalUnits || 0) + addedUnits;
        }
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
    category,
    note,
    date: date || new Date(),
    source: source || 'web',
    receiptImageUrl: receiptImageUrl || null,
    pocketId: pocketId || null,
    labels: labels || [],
    counterparty: counterparty || '',
    paymentMethodId: paymentMethodId || null,
    location: location || null,
    attachments: attachments || []
  });
  await transaction.save(sessionOpt);

  if (pocket && type === 'saving') {
    const price = pocket.lastPricePerUnit || 0;
    const addedUnits = price > 0 ? (amount / price) : 0;

    const entry = new PocketEntry({
      pocketId: pocket._id,
      userId,
      transactionId: transaction._id,
      amountIdr: amount,
      units: pocket.kind !== 'cash' ? addedUnits : null,
      pricePerUnitAtTime: pocket.kind !== 'cash' ? price : null,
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
        if (transaction.type === 'saving' && pocket.kind !== 'cash') {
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

  await Transaction.deleteOne({ _id: transactionId }).session(sessionOpt);
  return { status: 'success' };
}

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
