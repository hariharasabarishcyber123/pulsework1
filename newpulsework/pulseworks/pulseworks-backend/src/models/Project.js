const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema({
  name: { type: String, required: [true, 'Project name is required'], trim: true, minlength: 3, maxlength: 120 },
  description: { type: String, required: [true, 'Project description is required'], trim: true, minlength: 5, maxlength: 1000 },
  startDate: { type: Date, required: [true, 'Start date is required'] },
  endDate: { type: Date, required: [true, 'End date is required'] },
  manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: [true, 'Project manager is required'] },
  team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: [true, 'Assigned team is required'] },
  status: {
    type: String,
    enum: { values: ['Planning', 'Active', 'On Hold', 'Completed'], message: 'Invalid project status' },
    default: 'Planning',
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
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

projectSchema.index({ manager: 1 });
projectSchema.index({ team: 1 });
projectSchema.index({ status: 1 });

module.exports = mongoose.model('Project', projectSchema);
