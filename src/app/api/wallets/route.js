import { NextResponse } from 'next/server';
import connectDB from '@/utils/db';
import Wallet from '@/models/Wallet';
import User from '@/models/User'; // Assuming you have a User model

export async function GET(request) {
  await connectDB();
  try {
    const userId = request.headers.get('x-user-id');
    console.log("🚀 ~ GET ~ userId:", userId)
    if (!userId) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const wallets = await Wallet.find({ user: userId });
    console.log("🚀 ~ GET ~ wallets:", wallets)
    return NextResponse.json(wallets);
  } catch (error) {
    return NextResponse.json({ message: 'Error fetching wallets', error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  await connectDB();
  try {
    const userId = request.headers.get('x-user-id');
    console.log("🚀 ~ wallets - POST ~ userId:", userId)
    if (!userId) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json();
    const newWallet = new Wallet({ ...body, user: userId });
    await newWallet.save();
    return NextResponse.json(newWallet, { status: 201 });
  } catch (error) {
    return NextResponse.json({ message: 'Error creating wallet', error: error.message }, { status: 500 });
  }
}
