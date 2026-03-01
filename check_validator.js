import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config({ path: './.env.development' });

const dbUri = process.env.MONGODB_URI.replace('username', encodeURIComponent(process.env.MONGODB_USERNAME)).replace('password', encodeURIComponent(process.env.MONGODB_PASSWORD));

async function main() {
  await mongoose.connect(dbUri);
  const db = mongoose.connection.db;
  const collections = await db.collections();
  for (let c of collections) {
    if (c.collectionName === 'transactions') {
      const info = await db.command({ listCollections: 1, filter: { name: 'transactions' } });
      console.log(JSON.stringify(info.cursor.firstBatch[0].options, null, 2));
    }
  }
  process.exit(0);
}
main();
