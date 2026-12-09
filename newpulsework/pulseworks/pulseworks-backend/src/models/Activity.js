const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema({
  type: { type: String, required: true, trim: true, maxlength: 80 },
  entityType: { type: String, enum: ['user', 'team', 'project', 'task', 'comment'], required: true },
  entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
  message: { type: String, required: true, trim: true, maxlength: 500 },
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  targetUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  targetTeam: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
  targetProject: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
  metadata: { type: mongoose.Schema.Types.Mixed, default: undefined },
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

activitySchema.index({ createdAt: -1 });
activitySchema.index({ targetTeam: 1, createdAt: -1 });
activitySchema.index({ targetUser: 1, createdAt: -1 });
activitySchema.index({ performedBy: 1, createdAt: -1 });

module.exports = mongoose.model('Activity', activitySchema);
