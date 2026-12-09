const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  department: { type: String, required: true, trim: true, maxlength: 80 },
  designation: { type: String, required: true, trim: true, maxlength: 80 },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  linkedUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
}, {
  timestamps: true,
  autoIndex: false,
  toJSON: { transform: (_doc, ret) => { ret.id = ret._id.toString(); delete ret._id; delete ret.__v; return ret; } },
});

employeeSchema.index(
  { linkedUser: 1 },
  { unique: true, partialFilterExpression: { linkedUser: { $type: 'objectId' } } }
);
module.exports = mongoose.model('Employee', employeeSchema);
