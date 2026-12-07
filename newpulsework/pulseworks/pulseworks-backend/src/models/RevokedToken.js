const mongoose = require('mongoose');

const revokedTokenSchema = new mongoose.Schema({
  fingerprint: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });

revokedTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
module.exports = mongoose.model('RevokedToken', revokedTokenSchema);
