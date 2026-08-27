import { connectDB, disconnectDB } from '../lib/db.js';
import { ensureUserCategories, getUserCategoryTree } from '../services/category.service.js';
import mongoose from 'mongoose';

async function run() {
  await connectDB();
  const userId = '6a8888cda0da08e146eed460';
  console.log(`Ensuring categories for user: ${userId}`);
  const result = await ensureUserCategories(userId);
  console.log('Result:', result);
  const tree = await getUserCategoryTree(userId);
  console.log(`Total active categories: ${tree.length}`);
  for (const cat of tree) {
    console.log(`- ${cat.name} (${cat.type}) [${cat.subcategories?.length || 0} subcategories]`);
  }
  await disconnectDB();
}

run().catch(console.error);
