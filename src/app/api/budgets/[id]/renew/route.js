import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Budget from '@/models/Budget';
import dayjs from 'dayjs';

/**
 * POST /api/budgets/[id]/renew
 * Creates the next budget period based on the recurrence config of the given budget.
 */
export async function POST(request, { params }) {
  const userId = request.headers.get('x-user-id');
  const { id } = await params;
  await dbConnect();

  try {
    const budget = await Budget.findOne({ _id: id, user: userId });
    if (!budget) {
      return NextResponse.json({ message: 'Budget not found' }, { status: 404 });
    }

    if (!budget.recurrence?.enabled) {
      return NextResponse.json({ message: 'Budget has no recurrence configured' }, { status: 400 });
    }

    const { every, unit } = budget.recurrence;
    const newStart = dayjs(budget.endDate).add(1, 'day').toDate();
    const newEnd = dayjs(newStart).add(every, unit).subtract(1, 'day').toDate();

    const renewed = await Budget.create({
      user: userId,
      name: budget.name,
      category: budget.category,
      currency: budget.currency,
      amount: budget.amount,
      startDate: newStart,
      endDate: newEnd,
      recurrence: budget.recurrence,
    });

    const populated = await renewed.populate('category');
    return NextResponse.json({ ...populated.toObject(), spent: 0 }, { status: 201 });
  } catch (error) {
    console.error('Error renewing budget:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
