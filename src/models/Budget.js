import mongoose from 'mongoose';

const recurrenceSchema = new mongoose.Schema({
  enabled: { type: Boolean, default: false },
  every: { type: Number, min: 1 },
  unit: { type: String, enum: ['day', 'week', 'month', 'year'] },
}, { _id: false });

const budgetSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  currency: { type: String, required: true },
  amount: { type: Number, required: true, min: 0 },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  recurrence: { type: recurrenceSchema, default: () => ({ enabled: false }) },
}, { timestamps: true });

const Budget = mongoose.models.Budget || mongoose.model('Budget', budgetSchema);
export default Budget;
