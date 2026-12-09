const mongoose = require('mongoose');

const teamSchema = new mongoose.Schema({
  name: { type: String, required: [true, 'Team name is required'], trim: true, minlength: 2, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: [true, 'Team leader is required'] },
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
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

teamSchema.index({ manager: 1 });
teamSchema.index({ members: 1 });

module.exports = mongoose.model('Team', teamSchema);
