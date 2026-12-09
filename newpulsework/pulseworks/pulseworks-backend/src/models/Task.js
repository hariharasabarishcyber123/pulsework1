const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 },
}, {
  timestamps: true,
  toJSON: {
    transform: (_d, ret) => {
      ret.id = ret._id.toString();
      delete ret._id;
      return ret;
    },
  },
});

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Task title is required'], trim: true, minlength: [3, 'Title must be at least 3 characters'], maxlength: 120 },
    description: { type: String, required: [true, 'Description is required'], trim: true, minlength: [10, 'Description must be at least 10 characters'], maxlength: 1000 },
    image: {
      url: { type: String },
      publicId: { type: String },
    },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    priority: { type: String, enum: { values: ['Low', 'Medium', 'High'], message: 'Priority must be Low, Medium or High' }, default: 'Medium' },
    dueDate: { type: Date, required: [true, 'Due date is required'] },
    status: { type: String, enum: { values: ['Pending', 'In Progress', 'In Review', 'Completed'], message: 'Invalid status' }, default: 'Pending' },
    comments: { type: [commentSchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_d, ret) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        if (ret.image && !ret.image.url) delete ret.image;
        return ret;
      },
    },
  }
);

taskSchema.index({ creator: 1 });
taskSchema.index({ assignedTo: 1 });
taskSchema.index({ team: 1 });
taskSchema.index({ project: 1 });
taskSchema.index({ status: 1 });
taskSchema.index({ dueDate: 1 });

module.exports = mongoose.model('Task', taskSchema);
