import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, index: true },
  passwordHash: { type: String, required: false },
  phone: { type: String, default: null, index: true },
  waJid: { type: String, default: null, index: true },
  waVerified: { type: Boolean, default: false },
  otpCode: { type: String, default: null },
  otpExpires: { type: Date, default: null },
  defaultCurrency: { type: String, default: 'IDR' },
  isOnboarded: { type: Boolean, default: false },
  googleId: { type: String, unique: true, sparse: true },
  facebookId: { type: String, unique: true, sparse: true }
}, { timestamps: true });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
