import { connectDB, disconnectDB } from '../lib/db.js';
import mongoose from 'mongoose';

async function checkValidation() {
  await connectDB();
  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();
  for (const col of collections) {
    if (col.name.includes('cat')) {
      console.log(`Collection: ${col.name}`);
      console.log('Options / Validator:', JSON.stringify(col.options, null, 2));
    }
  }
  await disconnectDB();
}

checkValidation().catch(console.error);
