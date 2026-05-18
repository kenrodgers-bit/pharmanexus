import mongoose from 'mongoose';

const saleSchema = new mongoose.Schema(
  {
    receiptNumber: { type: String, required: true, unique: true, index: true },
    cashierId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    cashierLocalId: { type: String, trim: true, default: '', index: true },
    cashierName: { type: String, required: true, trim: true },
    paymentMethod: { type: String, trim: true, default: 'Cash' },
    totalAmount: { type: Number, default: 0 },
    profit: { type: Number, default: 0 },
    synced: { type: Boolean, default: false },
    items: [{ type: mongoose.Schema.Types.ObjectId, ref: 'SaleItem' }],
    clientId: { type: String },
    timestamp: { type: Date, default: Date.now, index: true },
    status: { type: String, enum: ['completed', 'refunded', 'pending'], default: 'completed' },
  },
  { timestamps: true }
);

saleSchema.set('toJSON', {
  transform(doc, ret) {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
  },
});

export default mongoose.models.Sale || mongoose.model('Sale', saleSchema);
