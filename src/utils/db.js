import mongoose from 'mongoose';

const connectDB = async () => {
  if (mongoose.connections[0].readyState) {
    return;
  }
  try {
    const MONGODB_URI_RAW = process.env.MONGODB_URI;
    const MONGODB_USERNAME = encodeURIComponent(process.env.MONGODB_USERNAME);
    const MONGODB_PASSWORD = encodeURIComponent(process.env.MONGODB_PASSWORD);
    const MONGODB_URI = MONGODB_URI_RAW
    .replace('username', MONGODB_USERNAME)
    .replace('password', MONGODB_PASSWORD);
    await mongoose.connect(MONGODB_URI, {
      // useNewUrlParser: true,
      // useUnifiedTopology: true,
    });
    console.log('MongoDB connected.');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

export default connectDB;
