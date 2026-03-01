import mongoose from 'mongoose';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

// 1. Tentukan environment dulu (dari script runner atau default)
const ENV = process.env.NODE_ENV || 'development';

// 2. Load file .env sesegera mungkin
dotenv.config({ path: `./.env.${ENV}` });

// 3. Sekarang baru aman mengakses variabel lainnya
const MONGODB_URI_RAW = process.env.MONGODB_URI;
const MONGODB_USERNAME = encodeURIComponent(process.env.MONGODB_USERNAME);
const MONGODB_PASSWORD = encodeURIComponent(process.env.MONGODB_PASSWORD);
const MONGODB_URI = MONGODB_URI_RAW
  .replace('username', MONGODB_USERNAME)
  .replace('password', MONGODB_PASSWORD);
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

if (!MONGODB_URI) {
  console.error('Error: MONGODB_URI is not defined in environment variables.');
  process.exit(1);
}

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error('Error: ADMIN_EMAIL or ADMIN_PASSWORD is not defined in environment variables.');
  process.exit(1);
}

const connectDB = async () => {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('MongoDB connected successfully.');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    match: [/^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$/, 'Please fill a valid email address']
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user'
  }
}, { timestamps: true });

const User = mongoose.model('User', userSchema);

const initializeDatabase = async () => {
  await connectDB();

  try {
    // 1. User collection validation
    await mongoose.connection.db.command({
      collMod: 'users',
      validator: {
        $jsonSchema: {
          bsonType: 'object',
          required: ['email', 'password', 'role'],
          properties: {
            email: {
              bsonType: 'string',
              pattern: '^[\\w\\-\\.]+@([\\w\\-]+\\.)+[\\w\\-]{2,4}$'
            },
            password: { bsonType: 'string', minLength: 6 },
            role: { bsonType: 'string', enum: ['user', 'admin'] }
          }
        }
      }
    });
    console.log('User validation applied.');

    // 2. Category collection validation
    await mongoose.connection.db.command({
      collMod: 'categories',
      validator: {
        $jsonSchema: {
          bsonType: 'object',
          required: ['name', 'type', 'isParent'],
          properties: {
            name: { bsonType: 'string' },
            type: { bsonType: 'string', enum: ['income', 'expense'] },
            isParent: { bsonType: 'bool' },
            user: { bsonType: ['objectId', 'null'] },
            parent: { bsonType: ['objectId', 'null'] }
          }
        }
      }
    });
    console.log('Category validation applied.');

    // 3. Transaction collection validation (RESTORED & FIXED)
    await mongoose.connection.db.command({
      collMod: 'transactions',
      validator: {
        $jsonSchema: {
          bsonType: 'object',
          required: ['user', 'type', 'amount', 'category'],
          properties: {
            user: { bsonType: 'objectId' },
            type: { bsonType: 'string', enum: ['income', 'expense'] },
            amount: { bsonType: 'number', minimum: 0 },
            category: { bsonType: 'objectId' },
            date: { bsonType: 'date' },
            description: { bsonType: 'string' },
            wallet: { bsonType: ['string', 'null'] }
          }
        }
      }
    });
    console.log('Transaction validation applied.');

    // Create admin user
    const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await User.findOneAndUpdate(
      { email: ADMIN_EMAIL },
      { email: ADMIN_EMAIL, password: hashedPassword, role: 'admin' },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    console.log('Admin user created/updated.');

    // Seed default categories if none exist
    const Category = mongoose.model('Category', categorySchema);
    const count = await Category.countDocuments();
    if (count === 0) {
      const food = await Category.create({ name: 'Makanan', type: 'expense', isParent: true });
      await Category.create({ name: 'Warung', type: 'expense', isParent: false, parent: food._id });
      await Category.create({ name: 'Gaji', type: 'income', isParent: true });
      console.log('Default categories seeded.');
    }

  } catch (error) {
    console.error('Database initialization error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('MongoDB disconnected.');
  }
};

const categorySchema = new mongoose.Schema({
  name: String,
  type: String,
  isParent: Boolean,
  user: mongoose.Schema.Types.ObjectId,
  parent: mongoose.Schema.Types.ObjectId
});

initializeDatabase();
