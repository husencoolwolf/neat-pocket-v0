import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Transaction from '@/models/Transaction';
import Category from '@/models/Category';
import Wallet from '@/models/Wallet';

export async function GET(request) {
  const userId = request.headers.get('x-user-id');
  await dbConnect();

  try {
    const transactions = await Transaction.find({ user: userId }).populate('category');
    return NextResponse.json(transactions, { status: 200 });
  } catch (error) {
    console.error('Error fetching transactions:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request) {
  const userId = request.headers.get('x-user-id');
  await dbConnect();

  try {
    const { type, amount, category, date, description, wallet, currency } = await request.json();

    if (!type || !amount || !category) {
      return NextResponse.json({ message: 'Type, amount, and category are required' }, { status: 400 });
    }

    const newTransaction = await Transaction.create({
      user: userId,
      type,
      amount,
      category,
      date: date || Date.now(),
      description,
      wallet,
      currency: currency || 'USD',
    });

    // Update wallet balance if a wallet is specified
    if (wallet) {
      const balanceDelta = type === 'income' ? amount : -amount;
      await Wallet.findByIdAndUpdate(wallet, { $inc: { balance: balanceDelta } });
    }

    // Populate category so the UI can immediately display the category name
    await newTransaction.populate('category');

    return NextResponse.json(newTransaction, { status: 201 });
  } catch (error) {
    console.error('Error creating transaction:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
