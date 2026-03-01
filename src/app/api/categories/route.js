import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Category from '@/models/Category';

export async function GET(request) {
  const userId = request.headers.get('x-user-id');
  await dbConnect();
  try {
    // Fetch global categories (both legacy schema with 'userId' and new schema with 'user')
    // and user-specific categories
    const categories = await Category.find({
      $or: [
        { user: null },          // New schema, global
        { user: { $exists: false } }, // Legacy schema, no user field (global)
        { user: userId }             // User-specific
      ]
    }).populate('parent');
    
    return NextResponse.json(categories, { status: 200 });
  } catch (error) {
    console.error('Error fetching categories:', error);
    return NextResponse.json({ message: 'Error fetching categories', error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  const userId = request.headers.get('x-user-id');
  await dbConnect();
  try {
    const { name, type, parent, isParent } = await request.json();
    
    if (!name || !type) {
      return NextResponse.json({ message: 'Name and type are required' }, { status: 400 });
    }

    const newCategory = await Category.create({
      name,
      type,
      parent: parent || null,
      isParent: isParent ?? (parent ? false : true),
      user: userId
    });

    return NextResponse.json(newCategory, { status: 201 });
  } catch (error) {
    console.error('Error creating category:', error);
    return NextResponse.json({ message: 'Error creating category', error: error.message }, { status: 500 });
  }
}
