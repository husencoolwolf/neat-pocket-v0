import mongoose from 'mongoose';

/**
 * Mongoose schema for user-specific categories.
 */
const categorySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  categoryMasterId: { type: mongoose.Schema.Types.ObjectId, ref: 'CategoryMaster', default: null, index: true },
  name: { type: String, required: true },
  type: { type: String, enum: ['expense', 'income', 'saving'], required: true },
  icon: { type: String, default: '🏷️' },
  color: { type: String, default: '#6366f1' },
  sortOrder: { type: Number, default: 0 },
  isArchived: { type: Boolean, default: false, index: true }
}, { timestamps: true });

export const Category = mongoose.models.Category || mongoose.model('Category', categorySchema);
