import mongoose from 'mongoose';

const pocketEntrySchema = new mongoose.Schema({
  pocketId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pocket', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
  amountIdr: { type: Number, required: true },
  units: { type: Number, default: null },
  pricePerUnitAtTime: { type: Number, default: null },
  note: { type: String, default: null },
  date: { type: Date, required: true, default: Date.now }
});

export const PocketEntry = mongoose.models.PocketEntry || mongoose.model('PocketEntry', pocketEntrySchema);
