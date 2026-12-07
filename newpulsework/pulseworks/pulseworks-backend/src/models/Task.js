const mongoose = require('mongoose');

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
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    priority: { type: String, enum: { values: ['Low', 'Medium', 'High'], message: 'Priority must be Low, Medium or High' }, default: 'Medium' },
    dueDate: { type: String, required: [true, 'Due date is required'], match: /^\d{4}-\d{2}-\d{2}$/ },
    status: { type: String, enum: { values: ['Pending', 'In Progress', 'Completed'], message: 'Invalid status' }, default: 'Pending' },
  },
  { timestamps: true, toJSON: { transform: (_d, ret) => { ret.id = ret._id.toString(); delete ret._id; delete ret.__v; if (ret.image && !ret.image.url) delete ret.image; return ret; } } }
);

module.exports = mongoose.model('Task', taskSchema);
