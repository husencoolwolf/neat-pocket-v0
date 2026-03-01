import mongoose from 'mongoose';

const depositSchema = new mongoose.Schema({
  amount: { type: Number, required: true, min: 0 },
  note: { type: String, trim: true },
  date: { type: Date, default: Date.now },
}, { _id: true });

const savingSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  targetAmount: { type: Number, min: 0 },  // optional — open-ended savings have no target
  currency: { type: String, required: true, default: 'IDR' },
  currentAmount: { type: Number, default: 0, min: 0 },
  targetDate: { type: Date },
  deposits: { type: [depositSchema], default: [] },
  isCompleted: { type: Boolean, default: false },
}, { timestamps: true });

// In dev, clear cached model so hot-reload schema changes are picked up
if (process.env.NODE_ENV !== 'production' && mongoose.models.Saving) {
  delete mongoose.models.Saving;
}

const Saving = mongoose.model('Saving', savingSchema);
export default Saving;
