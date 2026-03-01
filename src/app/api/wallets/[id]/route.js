import { NextResponse } from 'next/server';
import connectDB from '@/utils/db';
import Wallet from '@/models/Wallet';

export async function GET(request, { params }) {
  await connectDB();
  try {
  const { id } = await params;
    const userId = request.headers.get('x-user-id');

    if (!userId) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const wallet = await Wallet.findOne({ _id: id, user: userId });

    if (!wallet) {
      return NextResponse.json({ message: 'Wallet not found' }, { status: 404 });
    }

    return NextResponse.json(wallet);
  } catch (error) {
    return NextResponse.json({ message: 'Error fetching wallet', error: error.message }, { status: 500 });
  }
}

export async function PUT(request, { params }) {
  await connectDB();
  try {
    const { id } = await params;
    const userId = request.headers.get('x-user-id');

    if (!userId) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const updatedWallet = await Wallet.findOneAndUpdate(
      { _id: id, user: userId },
      body,
      { new: true }
    );

    if (!updatedWallet) {
      return NextResponse.json({ message: 'Wallet not found' }, { status: 404 });
    }

    return NextResponse.json(updatedWallet);
  } catch (error) {
    return NextResponse.json({ message: 'Error updating wallet', error: error.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  await connectDB();
  try {
    const { id } = await params;
    const userId = request.headers.get('x-user-id');

    if (!userId) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const deletedWallet = await Wallet.findOneAndDelete({ _id: id, user: userId });

    if (!deletedWallet) {
      return NextResponse.json({ message: 'Wallet not found' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Wallet deleted successfully' });
  } catch (error) {
    return NextResponse.json({ message: 'Error deleting wallet', error: error.message }, { status: 500 });
  }
}
