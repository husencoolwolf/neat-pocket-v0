import mongoose from 'mongoose';

const waSessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  phone: { type: String, required: true, index: true },
  state: { type: String, enum: ['pending_confirm', 'pending_pocket_select', 'pending_manual_amount'], required: true },
  pendingData: { type: Object, required: true },
  expiresAt: { type: Date, required: true }
}, { timestamps: true });

waSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const WASession = mongoose.models.WASession || mongoose.model('WASession', waSessionSchema);
