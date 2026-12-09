const mongoose = require('mongoose');

const teamJoinRequestSchema = new mongoose.Schema({
  team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', required: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
}, {
  timestamps: true,
  toJSON: {
    transform: (_doc, ret) => {
      ret.id = ret._id.toString();
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
});

teamJoinRequestSchema.index(
  { team: 1, user: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);
teamJoinRequestSchema.index({ team: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('TeamJoinRequest', teamJoinRequestSchema);
