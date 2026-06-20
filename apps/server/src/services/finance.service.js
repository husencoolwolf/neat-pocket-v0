import { Transaction } from '../models/transaction.js';
import { Pocket } from '../models/pocket.js';
import { PocketEntry } from '../models/pocket_entry.js';
import mongoose from 'mongoose';

// Helper to check if database supports replica sets/transactions
function supportsTransactions() {
  const topologyType = mongoose.connection.client?.topology?.description?.type;
  return topologyType && topologyType.toLowerCase().includes('replica');
}

async function executeCreateTransaction({ userId, type, amount, category, note, date, pocketId, source, receiptImageUrl, labels, counterparty, paymentMethodId, location, attachments }, session) {
  const sessionOpt = session ? { session } : undefined;
  let createdPocketEntry = null;

  let finalPocketId = pocketId;
  if (!finalPocketId) {
    let defaultPocket = await Pocket.findOne({ userId, isDefault: true }).session(session);
    if (!defaultPocket) {
      defaultPocket = await Pocket.findOne({ userId }).session(session);
    }
    if (!defaultPocket) {
      defaultPocket = new Pocket({
        userId,
        name: 'Dompet Utama',
        kind: 'cash',
        isDefault: true,
        currentBalance: 0
      });
      await defaultPocket.save(sessionOpt);
    }
    finalPocketId = defaultPocket._id;
  }

  const pocket = await Pocket.findOne({ _id: finalPocketId, userId }).session(session);
  if (!pocket) {
    throw new Error('Pocket not found or does not belong to user');
  }

  if (type === 'saving' || type === 'income') {
    pocket.currentBalance += amount;
    if (pocket.kind !== 'cash') {
      const price = pocket.lastPricePerUnit || 0;
      if (price > 0) {
        const addedUnits = amount / price;
        pocket.totalUnits = (pocket.totalUnits || 0) + addedUnits;
      }
    }
  } else if (type === 'expense') {
    pocket.currentBalance -= amount;
    if (pocket.kind !== 'cash') {
      const price = pocket.lastPricePerUnit || 0;
      if (price > 0) {
        pocket.totalUnits = Math.max(0, (pocket.totalUnits || 0) - (amount / price));
      }
    }
  }
  await pocket.save(sessionOpt);

  const transaction = new Transaction({
    userId,
    type,
    amount,
    category,
    note,
    date: date || new Date(),
    source: source || 'web',
    receiptImageUrl: receiptImageUrl || null,
    pocketId: finalPocketId,
    labels: labels || [],
    counterparty: counterparty || '',
    paymentMethodId: paymentMethodId || null,
    location: location || null,
    attachments: attachments || []
  });
  await transaction.save(sessionOpt);

  if (type === 'saving') {
    const price = pocket.lastPricePerUnit || 0;
    const addedUnits = price > 0 ? (amount / price) : 0;

    const entry = new PocketEntry({
      pocketId: finalPocketId,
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

  const pocket = await Pocket.findOne({ _id: transaction.pocketId, userId }).session(session);
  if (pocket) {
    if (transaction.type === 'saving' || transaction.type === 'income') {
      pocket.currentBalance -= transaction.amount;
      if (pocket.kind !== 'cash') {
        const price = pocket.lastPricePerUnit || 0;
        if (price > 0) {
          pocket.totalUnits = Math.max(0, (pocket.totalUnits || 0) - (transaction.amount / price));
        }
      }
    } else if (transaction.type === 'expense') {
      pocket.currentBalance += transaction.amount;
      if (pocket.kind !== 'cash') {
        const price = pocket.lastPricePerUnit || 0;
        if (price > 0) {
          pocket.totalUnits = (pocket.totalUnits || 0) + (transaction.amount / price);
        }
      }
    }
    await pocket.save(sessionOpt);
  }

  if (transaction.type === 'saving') {
    await PocketEntry.deleteOne({ transactionId: transaction._id, userId }).session(session);
  }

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
