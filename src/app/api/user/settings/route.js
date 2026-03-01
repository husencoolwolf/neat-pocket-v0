import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User from '@/models/User';
import { jwtVerify } from 'jose';

// This route handles user settings. It uses cookie auth directly since the
// middleware 'x-user-id' header injection may not work reliably for all methods.
async function getUserId(request) {
  // First try the middleware-injected header
  const headerUserId = request.headers.get('x-user-id');
  if (headerUserId) return headerUserId;

  // Fallback: verify cookie directly
  const token = request.cookies.get('token')?.value;
  if (!token) return null;
  try {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);
    return payload.userId;
  } catch {
    return null;
  }
}

export async function GET(request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

  await dbConnect();
  try {
    const user = await User.findById(userId).select('email defaultCurrency');
    if (!user) return NextResponse.json({ message: 'User not found' }, { status: 404 });
    return NextResponse.json(user, { status: 200 });
  } catch (error) {
    return NextResponse.json({ message: 'Error fetching settings', error: error.message }, { status: 500 });
  }
}

export async function PUT(request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

  await dbConnect();
  try {
    const { defaultCurrency } = await request.json();
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { defaultCurrency },
      { new: true, runValidators: true }
    ).select('email defaultCurrency');
    return NextResponse.json(updatedUser, { status: 200 });
  } catch (error) {
    return NextResponse.json({ message: 'Error updating settings', error: error.message }, { status: 500 });
  }
}
