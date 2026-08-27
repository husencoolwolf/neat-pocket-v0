import mongoose from 'mongoose';

/**
 * Mongoose schema for system-wide master subcategories.
 */
const subcategoryMasterSchema = new mongoose.Schema({
  categoryMasterId: { type: mongoose.Schema.Types.ObjectId, ref: 'CategoryMaster', required: true, index: true },
  name: { type: String, required: true },
  icon: { type: String, default: null },
  sortOrder: { type: Number, default: 0 }
}, { timestamps: true });

export const SubcategoryMaster = mongoose.models.SubcategoryMaster || mongoose.model('SubcategoryMaster', subcategoryMasterSchema);
