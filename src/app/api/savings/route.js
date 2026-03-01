import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Saving from '@/models/Saving';

export async function GET(request) {
  const userId = request.headers.get('x-user-id');
  await dbConnect();
  try {
    const savings = await Saving.find({ user: userId }).lean();
    return NextResponse.json(savings, { status: 200 });
  } catch (error) {
    console.error('Error fetching savings:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request) {
  const userId = request.headers.get('x-user-id');
  await dbConnect();
  try {
    const { name, description, targetAmount, currency, targetDate } = await request.json();

    if (!name || !currency) {
      return NextResponse.json({ message: 'Name and currency are required' }, { status: 400 });
    }

    const newSaving = await Saving.create({
      user: userId,
      name,
      description,
      targetAmount,
      currency,
      targetDate: targetDate || undefined,
      currentAmount: 0,
      deposits: [],
    });

    return NextResponse.json(newSaving, { status: 201 });
  } catch (error) {
    console.error('Error creating saving:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
