import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    role: { type: String, enum: ['admin', 'cashier'], default: 'cashier' },
    active: { type: Boolean, default: true },
    passwordHash: { type: String, required: true, select: false },
    avatarUrl: { type: String, trim: true },
    refreshToken: { type: String, select: false },
    lastLogin: { type: Date },
    passwordUpdatedAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.set('toJSON', {
  transform(doc, ret) {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    delete ret.passwordHash;
    delete ret.refreshToken;
  },
});

export default mongoose.models.User || mongoose.model('User', userSchema);
