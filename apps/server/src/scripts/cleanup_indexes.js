import { connectDB, disconnectDB } from '../lib/db.js';
import mongoose from 'mongoose';

export async function cleanupLegacyCategoryIndexes() {
  await connectDB();
  const db = mongoose.connection.db;
  const indexes = await db.collection('categories').indexes();
  console.log('Current indexes on categories:', indexes);

  for (const idx of indexes) {
    if (idx.name === 'name_1_user_1' || idx.key?.user !== undefined) {
      console.log(`Dropping legacy index: ${idx.name}`);
      await db.collection('categories').dropIndex(idx.name);
      console.log(`Dropped index: ${idx.name}`);
    }
  }
}

if (process.argv[1] && process.argv[1].endsWith('cleanup_indexes.js')) {
  cleanupLegacyCategoryIndexes().then(() => disconnectDB()).catch(console.error);
}
