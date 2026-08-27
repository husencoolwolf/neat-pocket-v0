import mongoose from 'mongoose';

/**
 * Mongoose schema for user-specific subcategories.
 */
const subcategorySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
  subcategoryMasterId: { type: mongoose.Schema.Types.ObjectId, ref: 'SubcategoryMaster', default: null, index: true },
  name: { type: String, required: true },
  icon: { type: String, default: null },
  sortOrder: { type: Number, default: 0 },
  isArchived: { type: Boolean, default: false, index: true }
}, { timestamps: true });

export const Subcategory = mongoose.models.Subcategory || mongoose.model('Subcategory', subcategorySchema);
