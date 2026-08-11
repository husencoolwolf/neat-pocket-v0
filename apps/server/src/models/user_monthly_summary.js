import mongoose from 'mongoose';

const userMonthlySummarySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  year: { type: Number, required: true },
  month: { type: Number, required: true },
  income: { type: Number, default: 0 },
  expense: { type: Number, default: 0 },
  saving: { type: Number, default: 0 },
  net: { type: Number, default: 0 }
}, { timestamps: true });

userMonthlySummarySchema.index({ userId: 1, year: 1, month: 1 }, { unique: true });

export const UserMonthlySummary = mongoose.models.UserMonthlySummary || mongoose.model('UserMonthlySummary', userMonthlySummarySchema);
