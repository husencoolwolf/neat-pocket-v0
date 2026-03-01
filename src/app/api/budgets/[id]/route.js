import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Budget from '@/models/Budget';

export async function PUT(request, { params }) {
  const userId = request.headers.get('x-user-id');
  const { id } = await params;
  await dbConnect();

  try {
    const body = await request.json();
    const { name, category, currency, amount, startDate, endDate, recurrence } = body;

    const updated = await Budget.findOneAndUpdate(
      { _id: id, user: userId },
      { name, category, currency, amount, startDate, endDate, recurrence },
      { new: true, runValidators: true }
    ).populate('category');

    if (!updated) {
      return NextResponse.json({ message: 'Budget not found' }, { status: 404 });
    }

    return NextResponse.json(updated, { status: 200 });
  } catch (error) {
    console.error('Error updating budget:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  const userId = request.headers.get('x-user-id');
  const { id } = await params;
  await dbConnect();

  try {
    const deleted = await Budget.findOneAndDelete({ _id: id, user: userId });

    if (!deleted) {
      return NextResponse.json({ message: 'Budget not found' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Budget deleted' }, { status: 200 });
  } catch (error) {
    console.error('Error deleting budget:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
