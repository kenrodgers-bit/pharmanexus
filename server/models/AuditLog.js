import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, trim: true, required: true },
    action: { type: String, required: true, trim: true },
    details: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

auditLogSchema.set('toJSON', {
  transform(doc, ret) {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
  },
});

export default mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
