import { connectDB, disconnectDB } from '../lib/db.js';
import mongoose from 'mongoose';

export async function migrateCategoryValidator() {
  await connectDB();
  const db = mongoose.connection.db;
  try {
    await db.command({
      collMod: 'categories',
      validator: {},
      validationLevel: 'off'
    });
    console.log('Successfully cleared outdated collection validator on categories');
  } catch (err) {
    console.warn('collMod error (might not exist or already updated):', err.message);
  }
}

if (process.argv[1] && process.argv[1].endsWith('migrate_validator.js')) {
  migrateCategoryValidator().then(() => disconnectDB()).catch(console.error);
}
