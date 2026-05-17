import mongoose from 'mongoose';

const saleItemSchema = new mongoose.Schema(
  {
    saleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', required: true, index: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    productName: { type: String, trim: true, required: true },
    quantity: { type: Number, required: true, default: 0 },
    unitType: { type: String, trim: true, default: 'unit' },
    unitPrice: { type: Number, default: 0 },
    subtotal: { type: Number, default: 0 },
    batchNumber: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

saleItemSchema.set('toJSON', {
  transform(doc, ret) {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
  },
});

export default mongoose.models.SaleItem || mongoose.model('SaleItem', saleItemSchema);
