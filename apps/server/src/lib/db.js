import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

export async function connectDB() {
  if (mongoose.connection.readyState >= 1) return;
  
  let uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/neat_pocket';
  const isTestEnvironment = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);
  
  if (isTestEnvironment) {
    uri = process.env.MONGODB_URI_TEST || 'mongodb://localhost:27017/neat_pocket_test';
  }
  
  try {
    await mongoose.connect(uri);
    console.log(`Connected to MongoDB successfully: ${uri}`);
  } catch (error) {
    console.error('MongoDB connection error:', error);
    throw error;
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.disconnect();
}
