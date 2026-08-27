import { connectDB, disconnectDB } from '../lib/db.js';
import mongoose from 'mongoose';

export async function cleanupLegacySubcategoryIndexes() {
  await connectDB();
  const db = mongoose.connection.db;
  try {
    const indexes = await db.collection('subcategories').indexes();
    console.log('Current indexes on subcategories:', indexes);
    for (const idx of indexes) {
      if (idx.key?.user !== undefined || idx.key?.parent !== undefined) {
        console.log(`Dropping legacy subcategory index: ${idx.name}`);
        await db.collection('subcategories').dropIndex(idx.name);
      }
    }
  } catch (err) {
    console.log('No subcategories collection or error:', err.message);
  }
}

if (process.argv[1] && process.argv[1].endsWith('cleanup_sub_indexes.js')) {
  cleanupLegacySubcategoryIndexes().then(() => disconnectDB()).catch(console.error);
}
