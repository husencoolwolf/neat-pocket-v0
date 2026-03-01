import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Budget from '@/models/Budget';
import Transaction from '@/models/Transaction';
import Wallet from '@/models/Wallet';

export async function GET(request) {
  const userId = request.headers.get('x-user-id');
  await dbConnect();

  try {
    const budgets = await Budget.find({ user: userId }).populate('category').lean();

    // Get all wallets to compute balance warning per currency
    const wallets = await Wallet.find({ user: userId }).lean();
    const walletBalanceByCurrency = {};
    wallets.forEach(w => {
      walletBalanceByCurrency[w.currency] = (walletBalanceByCurrency[w.currency] || 0) + w.balance;
    });

    // Compute spent for each budget from matching transactions
    const budgetsWithMeta = await Promise.all(budgets.map(async (budget) => {
      const spent = await Transaction.aggregate([
        {
          $match: {
            user: budget.user,
            wallet: { $exists: true },
            type: 'expense',
            currency: budget.currency,
            category: budget.category?._id,
            date: { $gte: new Date(budget.startDate), $lte: new Date(budget.endDate) },
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]);

      const spentAmount = spent[0]?.total || 0;
      const walletBalance = walletBalanceByCurrency[budget.currency] ?? null;

      return {
        ...budget,
        spent: spentAmount,
        walletBalance,
      };
    }));

    return NextResponse.json(budgetsWithMeta, { status: 200 });
  } catch (error) {
    console.error('Error fetching budgets:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request) {
  const userId = request.headers.get('x-user-id');
  await dbConnect();

  try {
    const { name, category, currency, amount, startDate, endDate, recurrence } = await request.json();

    if (!name || !category || !currency || !amount || !startDate || !endDate) {
      return NextResponse.json({ message: 'All fields are required' }, { status: 400 });
    }

    const newBudget = await Budget.create({
      user: userId,
      name,
      category,
      currency,
      amount,
      startDate,
      endDate,
      recurrence: recurrence || { enabled: false },
    });

    const populated = await newBudget.populate('category');
    return NextResponse.json({ ...populated.toObject(), spent: 0 }, { status: 201 });
  } catch (error) {
    console.error('Error creating budget:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT_TRANSFER(request) {
  // Handled in /api/budgets/transfer/route.js
}
