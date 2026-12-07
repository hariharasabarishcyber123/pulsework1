const mongoose = require('mongoose');
const Task = require('../models/Task');
const Employee = require('../models/Employee');
const Team = require('../models/Team');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const pick = require('../utils/pick');
const { uploadImage, removeImageOrThrow, safeDeleteImage } = require('../utils/cloudinaryUpload');

const FIELDS = ['title', 'description', 'assignedTo', 'priority', 'dueDate', 'status'];
const populate = 'name email department designation status linkedUser';

const getPersonalTeam = async (user) => {
  let team = await Team.findOne({ members: user._id });
  if (!team) team = await Team.create({ name: `${user.fullName}'s Team`, manager: user._id, members: [user._id] });
  return team;
};
const getTaskAccess = async (user) => {
  if (user.role === 'admin') {
    const [teams, employee] = await Promise.all([
      Team.find({ $or: [{ manager: user._id }, { members: user._id }] }).select('_id'),
      Employee.findOne({ linkedUser: user._id }).select('_id'),
    ]);
    return {
      filter: { team: { $in: teams.map((team) => team._id) } },
      employeeId: employee?._id || null,
    };
  }
  const employee = await Employee.findOne({ linkedUser: user._id }).select('_id');
  const ownedOrAssigned = [{ creator: user._id }];
  if (employee) ownedOrAssigned.push({ assignedTo: employee._id });
  return {
    filter: { $or: ownedOrAssigned },
    employeeId: employee?._id || null,
  };
};
const TASK_UPLOAD_OPTIONS = {
  folder: 'pulseworks/tasks',
  transformation: [{ width: 1200, height: 800, crop: 'limit' }],
};

const checkAssignee = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Assigned employee does not exist or is not assignable');
  const employee = await Employee.findById(id).populate('linkedUser', 'active');
  if (!employee || employee.status !== 'active' || !employee.linkedUser?.active) {
    throw httpError(400, 'Assigned employee must be active and linked to an active account');
  }
};

exports.getTasks = asyncHandler(async (req, res) => {
  const access = await getTaskAccess(req.user);
  const scope = req.query.scope;
  if (scope && !['mine', 'created', 'assigned', 'team'].includes(scope)) throw httpError(400, 'Invalid task scope');
  if (scope === 'team' && req.user.role !== 'admin') throw httpError(403, 'Only admins can view team tasks');
  const filters = [access.filter];
  if (scope === 'created') filters.push({ creator: req.user._id });
  if (scope === 'assigned') {
    filters.push(access.employeeId ? { assignedTo: access.employeeId } : { _id: { $in: [] } });
  }
  if (scope === 'mine' && req.user.role === 'admin') {
    const ownOrAssigned = [{ creator: req.user._id }];
    if (access.employeeId) ownOrAssigned.push({ assignedTo: access.employeeId });
    filters.push({ $or: ownOrAssigned });
  }
  const filter = filters.length > 1 ? { $and: filters } : filters[0];
  const { status, priority } = req.query;
  if (typeof status === 'string' && ['Pending', 'In Progress', 'Completed'].includes(status)) filter.status = status;
  if (typeof priority === 'string' && ['Low', 'Medium', 'High'].includes(priority)) filter.priority = priority;
  const tasks = await Task.find(filter).populate('assignedTo', populate).sort('-createdAt');
  res.json({ success: true, count: tasks.length, data: tasks });
});

exports.getTask = asyncHandler(async (req, res) => {
  const { filter } = await getTaskAccess(req.user);
  const task = await Task.findOne({ _id: req.params.id, ...filter }).populate('assignedTo', populate);
  if (!task) throw httpError(404, 'Task not found');
  res.json({ success: true, data: task });
});

exports.createTask = asyncHandler(async (req, res) => {
  const data = pick(req.body, FIELDS);
  if (data.status === 'done') data.status = 'Completed';
  if (typeof data.title !== 'string' || data.title.trim().length < 3 || data.title.trim().length > 120) throw httpError(400, 'Title must be 3-120 characters');
  if (typeof data.description !== 'string' || data.description.trim().length < 10 || data.description.trim().length > 1000) throw httpError(400, 'Description must be 10-1000 characters');
  if (!['Low', 'Medium', 'High'].includes(data.priority)) throw httpError(400, 'Invalid priority');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data.dueDate)) || String(data.dueDate) < new Date().toISOString().slice(0, 10)) throw httpError(400, 'Due date is required and cannot be in the past');
  if (req.user.role !== 'admin' && data.assignedTo) throw httpError(403, 'Only admins can assign tasks');
  if (req.user.role !== 'admin') data.assignedTo = undefined;
  if (req.user.role === 'admin' && data.assignedTo === '') data.assignedTo = undefined;
  if (req.user.role === 'admin' && data.assignedTo) {
    await checkAssignee(data.assignedTo);
  }
  const team = await getPersonalTeam(req.user);
  data.team = team._id;
  data.creator = req.user._id;
  const uploadedImage = req.file ? await uploadImage(req.file.buffer, TASK_UPLOAD_OPTIONS) : null;
  if (uploadedImage) data.image = uploadedImage;
  let task;
  try {
    task = await Task.create(data);
  } catch (err) {
    if (uploadedImage) await safeDeleteImage(uploadedImage.publicId, 'Task image cleanup');
    throw err;
  }
  res.status(201).json({ success: true, data: await task.populate('assignedTo', populate) });
});

exports.updateTask = asyncHandler(async (req, res) => {
  const access = await getTaskAccess(req.user);
  const task = await Task.findOne({ _id: req.params.id, ...access.filter });
  if (!task) throw httpError(404, 'Task not found');
  const isCreator = task.creator?.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';
  const isAssignee = access.employeeId && task.assignedTo?.toString() === access.employeeId.toString();
  if (!isAdmin && !isCreator && !isAssignee) throw httpError(404, 'Task not found');
  const data = pick(req.body, FIELDS);
  if (data.status === 'done') data.status = 'Completed';
  if (!isAdmin && req.body.assignedTo && req.body.assignedTo !== '') {
    throw httpError(403, 'Only admins can assign tasks');
  }
  if (!isAdmin && !isCreator) {
    const changesOtherThanStatus = Object.keys(data).some((field) => field !== 'status');
    if (changesOtherThanStatus || req.file || req.body.removeImage) {
      throw httpError(403, 'Assignees may only update task status');
    }
  }
  if (isAdmin && data.assignedTo === '') data.assignedTo = null;
  if (isAdmin && data.assignedTo) {
    await checkAssignee(data.assignedTo);
  }
  if (!isAdmin) delete data.assignedTo;
  const oldPublicId = task.image?.publicId;
  const shouldRemoveImage = !req.file && (req.body?.removeImage === true || req.body?.removeImage === 'true');
  const uploadedImage = req.file ? await uploadImage(req.file.buffer, TASK_UPLOAD_OPTIONS) : null;
  if (uploadedImage) data.image = uploadedImage;
  task.set(data);
  if (shouldRemoveImage) task.image = undefined;
  try {
    await task.save();
  } catch (err) {
    if (uploadedImage) await safeDeleteImage(uploadedImage.publicId, 'Task image cleanup');
    throw err;
  }
  if ((uploadedImage || shouldRemoveImage) && oldPublicId) {
    await safeDeleteImage(oldPublicId, 'Task image cleanup');
  }
  res.json({ success: true, data: await task.populate('assignedTo', populate) });
});

exports.deleteTaskImage = asyncHandler(async (req, res) => {
  const access = await getTaskAccess(req.user);
  const task = await Task.findOne({ _id: req.params.id, ...access.filter });
  if (!task) throw httpError(404, 'Task not found');
  if (req.user.role !== 'admin' && task.creator.toString() !== req.user._id.toString()) {
    throw httpError(403, 'Only the task creator or an admin can remove its image');
  }
  const publicId = task.image?.publicId;
  if (!publicId) throw httpError(404, 'No task image to delete');

  await removeImageOrThrow(publicId);
  task.image = undefined;
  await task.save();
  res.json({ success: true, message: 'Task image deleted', data: await task.populate('assignedTo', populate) });
});

exports.deleteTask = asyncHandler(async (req, res) => {
  const access = await getTaskAccess(req.user);
  const task = await Task.findOne({ _id: req.params.id, ...access.filter });
  if (!task) throw httpError(404, 'Task not found');
  if (req.user.role !== 'admin' && task.creator.toString() !== req.user._id.toString()) throw httpError(404, 'Task not found');
  await task.deleteOne();
  await safeDeleteImage(task.image?.publicId, 'Task image cleanup');
  res.json({ success: true, message: 'Task deleted' });
});
