import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Budget from '@/models/Budget';

/**
 * POST /api/budgets/transfer
 * Zero-sum reallocation: move `amount` from one budget to another (same currency).
 * Body: { fromId, toId, amount }
 */
export async function POST(request) {
  const userId = request.headers.get('x-user-id');
  await dbConnect();

  try {
    const { fromId, toId, amount } = await request.json();

    if (!fromId || !toId || !amount || amount <= 0) {
      return NextResponse.json({ message: 'fromId, toId, and a positive amount are required' }, { status: 400 });
    }

    const [from, to] = await Promise.all([
      Budget.findOne({ _id: fromId, user: userId }),
      Budget.findOne({ _id: toId, user: userId }),
    ]);

    if (!from || !to) {
      return NextResponse.json({ message: 'One or both budgets not found' }, { status: 404 });
    }

    if (from.currency !== to.currency) {
      return NextResponse.json({ message: 'Cannot transfer between budgets with different currencies' }, { status: 400 });
    }

    if (from.amount < amount) {
      return NextResponse.json({ message: `Insufficient budget: can only transfer up to ${from.currency} ${from.amount}` }, { status: 400 });
    }

    const [updatedFrom, updatedTo] = await Promise.all([
      Budget.findByIdAndUpdate(fromId, { $inc: { amount: -amount } }, { new: true }).populate('category'),
      Budget.findByIdAndUpdate(toId, { $inc: { amount: amount } }, { new: true }).populate('category'),
    ]);

    return NextResponse.json({ from: updatedFrom, to: updatedTo }, { status: 200 });
  } catch (error) {
    console.error('Error transferring budget:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
