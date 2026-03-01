import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Budget from '@/models/Budget';

/**
 * GET /api/notifications
 * Returns budgets that have expired (endDate < now) AND have recurrence enabled.
 * These are budgets that need user confirmation to renew.
 */
export async function GET(request) {
  const userId = request.headers.get('x-user-id');
  await dbConnect();

  try {
    const now = new Date();
    const expiredRecurring = await Budget.find({
      user: userId,
      endDate: { $lt: now },
      'recurrence.enabled': true,
    }).populate('category').lean();

    const notifications = expiredRecurring.map(b => ({
      type: 'budget_renewal',
      budgetId: b._id,
      budgetName: b.name,
      category: b.category,
      currency: b.currency,
      amount: b.amount,
      expiredAt: b.endDate,
      recurrence: b.recurrence,
    }));

    return NextResponse.json(notifications, { status: 200 });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
