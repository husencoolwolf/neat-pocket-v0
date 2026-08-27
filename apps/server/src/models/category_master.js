import mongoose from 'mongoose';

/**
 * Mongoose schema for system-wide master categories.
 */
const categoryMasterSchema = new mongoose.Schema({
  name: { type: String, required: true },
  type: { type: String, enum: ['expense', 'income'], required: true },
  icon: { type: String, default: '🏷️' },
  color: { type: String, default: '#6366f1' },
  sortOrder: { type: Number, default: 0 }
}, { timestamps: true });

categoryMasterSchema.index({ name: 1, type: 1 }, { unique: true });

export const CategoryMaster = mongoose.models.CategoryMaster || mongoose.model('CategoryMaster', categoryMasterSchema);
