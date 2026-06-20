import mongoose from 'mongoose';

const labelSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true },
  color: { type: String, default: '#6366f1' }
}, { timestamps: true });

export const Label = mongoose.models.Label || mongoose.model('Label', labelSchema);
