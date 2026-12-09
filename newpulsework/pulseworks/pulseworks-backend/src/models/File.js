const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
  originalName: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  storage: { type: String, enum: ['cloudinary', 'local'], default: 'cloudinary' },
  publicId: { type: String },
  url: { type: String, default: '', required: function requiredForCloudinary() { return this.storage === 'cloudinary'; } },
  data: { type: Buffer, select: false },
}, { timestamps: true });

fileSchema.index({ team: 1, createdAt: -1 });

module.exports = mongoose.model('File', fileSchema);
