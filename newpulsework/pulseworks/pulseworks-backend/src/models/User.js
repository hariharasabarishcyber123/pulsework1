const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: [true, 'Full name is required'], trim: true, minlength: [2, 'Full name is too short'], maxlength: 80 },
    tenantId: { type: String, trim: true, index: true, default: function defaultTenant() { return this._id?.toString(); } },
    email: {
      type: String, required: [true, 'Email is required'], unique: true, lowercase: true, trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    password: { type: String, required: [true, 'Password is required'], minlength: [8, 'Password must be at least 8 characters'], select: false },
    profileImage: {
      url: { type: String },
      publicId: { type: String },
    },
    role: { type: String, enum: ['admin', 'manager', 'employee', 'user'], default: 'employee' },
    active: { type: Boolean, default: true },
    approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
  },
  {
    timestamps: true,
    toJSON: { transform: (_d, ret) => { ret.id = ret._id.toString(); delete ret._id; delete ret.password; delete ret.__v; if (ret.profileImage && !ret.profileImage.url) delete ret.profileImage; return ret; } },
  }
);

userSchema.pre('save', async function hash(next) {
  if (!this.isModified('password')) return next();
  const cost = Math.max(10, Number(process.env.BCRYPT_COST) || 12);
  this.password = await bcrypt.hash(this.password, cost);
  next();
});
userSchema.methods.comparePassword = function compare(plain) { return bcrypt.compare(plain, this.password); };

module.exports = mongoose.model('User', userSchema);
