import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Saving from '@/models/Saving';

/**
 * POST /api/savings/[id]/deposit
 * Adds a deposit to a saving goal and increments currentAmount.
 * Body: { amount: Number, note?: String, date?: String }
 */
export async function POST(request, { params }) {
  const userId = request.headers.get('x-user-id');
  const { id } = await params;
  await dbConnect();

  try {
    const { amount, note, date } = await request.json();

    if (!amount || amount <= 0) {
      return NextResponse.json({ message: 'Amount must be positive' }, { status: 400 });
    }

    const saving = await Saving.findOne({ _id: id, user: userId });
    if (!saving) return NextResponse.json({ message: 'Saving not found' }, { status: 404 });

    const deposit = { amount, note: note || '', date: date ? new Date(date) : new Date() };
    saving.deposits.push(deposit);
    saving.currentAmount += amount;

    // Check and mark completed
    if (saving.currentAmount >= saving.targetAmount) {
      saving.isCompleted = true;
    }

    await saving.save();
    return NextResponse.json(saving, { status: 200 });
  } catch (error) {
    console.error('Error adding deposit:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
