import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Saving from '@/models/Saving';

export async function PUT(request, { params }) {
  const userId = request.headers.get('x-user-id');
  const { id } = await params;
  await dbConnect();
  try {
    const { name, description, targetAmount, currency, targetDate } = await request.json();
    const updated = await Saving.findOneAndUpdate(
      { _id: id, user: userId },
      { name, description, targetAmount, currency, targetDate },
      { new: true, runValidators: true }
    );
    if (!updated) return NextResponse.json({ message: 'Saving not found' }, { status: 404 });
    return NextResponse.json(updated, { status: 200 });
  } catch (error) {
    console.error('Error updating saving:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  const userId = request.headers.get('x-user-id');
  const { id } = await params;
  await dbConnect();
  try {
    const deleted = await Saving.findOneAndDelete({ _id: id, user: userId });
    if (!deleted) return NextResponse.json({ message: 'Saving not found' }, { status: 404 });
    return NextResponse.json({ message: 'Saving deleted' }, { status: 200 });
  } catch (error) {
    console.error('Error deleting saving:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
