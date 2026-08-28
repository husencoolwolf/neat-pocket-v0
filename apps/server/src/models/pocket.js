import mongoose from 'mongoose';

const pocketSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true },
  description: { type: String, default: null },
  icon: { type: String, default: null },
  color: { type: String, default: null },
  kind: { type: String, enum: ['cash', 'rekening', 'gold', 'stock', 'crypto'], required: true },
  targetAmount: { type: Number, default: null },
  currentBalance: { type: Number, default: 0 },
  assetTicker: { type: String, default: null },
  totalUnits: { type: Number, default: null },
  lastPricePerUnit: { type: Number, default: null },
  lastPriceUpdatedAt: { type: Date, default: null },
  currency: { type: String, default: 'IDR' },
  isDefault: { type: Boolean, default: false }
}, { timestamps: true });

export const Pocket = mongoose.models.Pocket || mongoose.model('Pocket', pocketSchema);
