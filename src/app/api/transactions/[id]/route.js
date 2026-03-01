import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Transaction from '@/models/Transaction';
import Category from '@/models/Category';
import Wallet from '@/models/Wallet';

export async function PUT(request, { params }) {
  await dbConnect();
  const { id } = await params;

  try {
    const { type, amount, category, date, description, wallet, currency } = await request.json();
    const userId = request.headers.get('x-user-id');

    // Fetch the OLD transaction BEFORE updating, to reverse its wallet effect
    const oldTransaction = await Transaction.findOne({ _id: id, user: userId });
    if (!oldTransaction) {
      return NextResponse.json({ message: 'Transaction not found or unauthorized' }, { status: 404 });
    }

    const updatedTransaction = await Transaction.findOneAndUpdate(
      { _id: id, user: userId },
      { type, amount, category, date, description, wallet, currency },
      { new: true, runValidators: true }
    ).populate('category');

    // Reverse old wallet effect, then apply new wallet effect
    const oldWalletId = oldTransaction.wallet;
    const newWalletId = wallet;

    if (oldWalletId) {
      // Reverse old transaction effect
      const reverseDelta = oldTransaction.type === 'income' ? -oldTransaction.amount : +oldTransaction.amount;
      await Wallet.findByIdAndUpdate(oldWalletId, { $inc: { balance: reverseDelta } });
    }

    if (newWalletId) {
      // Apply new transaction effect
      const newDelta = type === 'income' ? +amount : -amount;
      await Wallet.findByIdAndUpdate(newWalletId, { $inc: { balance: newDelta } });
    }

    return NextResponse.json(updatedTransaction, { status: 200 });
  } catch (error) {
    console.error('Error updating transaction:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  await dbConnect();
  const { id } = await params;

  try {
    const userId = request.headers.get('x-user-id');
    const deletedTransaction = await Transaction.findOneAndDelete({ _id: id, user: userId });

    if (!deletedTransaction) {
      return NextResponse.json({ message: 'Transaction not found or unauthorized' }, { status: 404 });
    }

    // Reverse the deleted transaction's effect on wallet balance
    if (deletedTransaction.wallet) {
      const reverseDelta = deletedTransaction.type === 'income'
        ? -deletedTransaction.amount
        : +deletedTransaction.amount;
      await Wallet.findByIdAndUpdate(deletedTransaction.wallet, { $inc: { balance: reverseDelta } });
    }

    return NextResponse.json({ message: 'Transaction deleted successfully' }, { status: 200 });
  } catch (error) {
    console.error('Error deleting transaction:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
