import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, index: true },
    category: { type: String, trim: true, default: '' },
    sku: { type: String, trim: true, index: true },
    buyingPrice: { type: Number, default: 0 },
    sellingPrice: { type: Number, default: 0 },
    quantity: { type: Number, default: 0 },
    unitType: { type: String, trim: true, default: 'unit' },
    unitsPerStrip: { type: Number, default: 1 },
    stripsPerBox: { type: Number, default: 1 },
    expiryDate: { type: Date },
    batchNumber: { type: String, trim: true, default: '' },
    supplier: { type: String, trim: true, default: '' },
    minStock: { type: Number, default: 10 },
    active: { type: Boolean, default: true },
    description: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

productSchema.index({ name: 'text', category: 'text', sku: 1 });
productSchema.index({ expiryDate: 1, quantity: 1 });

productSchema.methods.toJSON = function () {
  const obj = this.toObject();
  obj.id = obj._id.toString();
  delete obj._id;
  delete obj.__v;
  return obj;
};

export default mongoose.models.Product || mongoose.model('Product', productSchema);
