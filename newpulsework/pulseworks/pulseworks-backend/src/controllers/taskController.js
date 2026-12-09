const mongoose = require('mongoose');
const Task = require('../models/Task');
const Employee = require('../models/Employee');
const Team = require('../models/Team');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const pick = require('../utils/pick');
const validateTaskFields = require('../validators/taskValidation');
const { uploadImage, removeImageOrThrow, safeDeleteImage } = require('../utils/cloudinaryUpload');
const { emitTeamActivitySafe } = require('../utils/safeActivity');

const FIELDS = ['title', 'description', 'assignedTo', 'priority', 'dueDate', 'status'];
const populate = 'name email department designation status linkedUser';
const dateOnlyToUtc = (date) => {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return parsed && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    ? parsed
    : null;
};

const getPersonalTeam = async (user) => {
  let team = await Team.findOne({ $or: [{ manager: user._id }, { members: user._id }] });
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
  const teams = await Team.find({
    $or: [{ manager: user._id }, { members: user._id }],
  }).select('_id');
  const ownedOrAssigned = [{ creator: user._id }, { team: { $in: teams.map((team) => team._id) } }];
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

const checkAssignee = async (id, teamId) => {
  if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Assigned employee does not exist or is not assignable');
  const employee = await Employee.findById(id).populate('linkedUser', 'active');
  if (!employee || employee.status !== 'active' || !employee.linkedUser?.active) {
    throw httpError(400, 'Assigned employee must be active and linked to an active account');
  }
  const isTeamMember = await Team.exists({
    _id: teamId,
    $or: [{ manager: employee.linkedUser._id }, { members: employee.linkedUser._id }],
  });
  if (!isTeamMember) throw httpError(400, 'Assigned employee must belong to the task team');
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
  const task = await Task.findOne({ _id: req.params.id, ...filter })
    .populate('assignedTo', populate)
    .populate('comments.author', 'fullName profileImage');
  if (!task) throw httpError(404, 'Task not found');
  res.json({ success: true, data: task });
});

exports.createTask = asyncHandler(async (req, res) => {
  const data = pick(req.body, FIELDS);
  if (data.status === 'done') data.status = 'Completed';
  validateTaskFields(data);
  if (data.dueDate) data.dueDate = dateOnlyToUtc(data.dueDate);
  if (data.assignedTo === '') data.assignedTo = undefined;
  const existingTeam = await Team.findOne({ $or: [{ manager: req.user._id }, { members: req.user._id }] });
  if (data.assignedTo && !existingTeam) {
    throw httpError(400, 'You must belong to a team before assigning a task');
  }
  const team = existingTeam || await getPersonalTeam(req.user);
  if (data.assignedTo) await checkAssignee(data.assignedTo, team._id);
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
  await emitTeamActivitySafe(team._id, {
    type: 'task:created',
    entityType: 'task',
    entityId: task._id,
    notificationType: 'task',
    title: 'Task created',
    message: `${req.user.fullName} created a new task: ${task.title}.`,
    performedBy: req.user._id,
    targetProject: task.project,
    metadata: { action: 'created' },
  });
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
  validateTaskFields(data, { partial: true });
  if (data.dueDate) data.dueDate = dateOnlyToUtc(data.dueDate);
  if (!isAdmin && !isCreator && data.assignedTo !== undefined) {
    throw httpError(403, 'Only the task creator or an admin can assign tasks');
  }
  if (!isAdmin && !isCreator) {
    const changesOtherThanStatus = Object.keys(data).some((field) => field !== 'status');
    if (changesOtherThanStatus || req.file || req.body.removeImage) {
      throw httpError(403, 'Assignees may only update task status');
    }
  }
  if (data.assignedTo === '') data.assignedTo = null;
  if (data.assignedTo) await checkAssignee(data.assignedTo, task.team);
  const previous = {
    title: task.title,
    description: task.description,
    priority: task.priority,
    status: task.status,
    dueDate: task.dueDate?.getTime(),
    assignedTo: task.assignedTo?.toString() || null,
    image: task.image?.publicId || task.image?.url || null,
  };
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
  const currentAssignedId = task.assignedTo?.toString() || null;
  const assignedChanged = previous.assignedTo !== currentAssignedId;
  const populatedTask = await task.populate('assignedTo', populate);
  const actions = [];
  if (previous.status !== task.status) actions.push(`changed the status to ${task.status}`);
  if (assignedChanged) {
    if (task.assignedTo) {
      const assignee = populatedTask.assignedTo?.name || populatedTask.assignedTo?.linkedUser?.fullName || 'a team member';
      actions.push(`assigned the task to ${assignee}`);
    } else {
      actions.push('removed the task assignment');
    }
  }
  const detailsChanged = ['title', 'description', 'priority'].some((field) =>
    previous[field] !== task[field]
  ) || (data.dueDate !== undefined && previous.dueDate !== task.dueDate?.getTime());
  if (detailsChanged) actions.push('updated the task');
  if (previous.image !== (task.image?.publicId || task.image?.url || null)) {
    actions.push(uploadedImage ? 'uploaded an attachment to the task' : 'removed an attachment from the task');
  }
  if (actions.length > 0) {
    await emitTeamActivitySafe(task.team, {
      type: previous.status !== task.status ? 'task:status_changed'
        : assignedChanged ? 'task:assigned'
          : uploadedImage ? 'task:file_uploaded' : 'task:updated',
      entityType: 'task',
      entityId: task._id,
      notificationType: 'task',
      title: 'Task updated',
      message: `${req.user.fullName} ${actions.join(' and ')}: ${task.title}.`,
      performedBy: req.user._id,
      targetProject: task.project,
      metadata: { action: 'updated' },
    });
  }
  res.json({ success: true, data: populatedTask });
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
  await emitTeamActivitySafe(task.team, {
    type: 'task:file_removed',
    entityType: 'task',
    entityId: task._id,
    notificationType: 'task',
    title: 'Task attachment removed',
    message: `${req.user.fullName} removed an attachment from the task: ${task.title}.`,
    performedBy: req.user._id,
    targetProject: task.project,
  });
  res.json({ success: true, message: 'Task image deleted', data: await task.populate('assignedTo', populate) });
});

exports.addComment = asyncHandler(async (req, res) => {
  const access = await getTaskAccess(req.user);
  const task = await Task.findOne({ _id: req.params.id, ...access.filter });
  if (!task) throw httpError(404, 'Task not found');
  const teamMembership = await Team.exists({
    _id: task.team,
    $or: [{ manager: req.user._id }, { members: req.user._id }],
  });
  if (!teamMembership && req.user.role !== 'admin') {
    throw httpError(403, 'Only team members can comment on this task');
  }

  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 1000) throw httpError(400, 'Comment must be between 1 and 1000 characters');
  task.comments.push({ author: req.user._id, text });
  await task.save();
  const comment = task.comments[task.comments.length - 1];
  await emitTeamActivitySafe(task.team, {
    type: 'task:comment_added',
    entityType: 'task',
    entityId: task._id,
    notificationType: 'comment',
    title: 'New task comment',
    message: `${req.user.fullName} commented on the task: ${task.title}.`,
    performedBy: req.user._id,
    targetProject: task.project,
    metadata: { taskId: task._id.toString() },
  });
  await task.populate('comments.author', 'fullName profileImage');
  res.status(201).json({ success: true, data: task.comments[task.comments.length - 1] });
});

exports.deleteTask = asyncHandler(async (req, res) => {
  const access = await getTaskAccess(req.user);
  const task = await Task.findOne({ _id: req.params.id, ...access.filter });
  if (!task) throw httpError(404, 'Task not found');
  if (req.user.role !== 'admin' && task.creator.toString() !== req.user._id.toString()) throw httpError(404, 'Task not found');
  await task.deleteOne();
  await safeDeleteImage(task.image?.publicId, 'Task image cleanup');
  await emitTeamActivitySafe(task.team, {
    type: 'task:deleted',
    entityType: 'task',
    entityId: task._id,
    notificationType: 'task',
    title: 'Task deleted',
    message: `${req.user.fullName} deleted the task: ${task.title}.`,
    performedBy: req.user._id,
    targetProject: task.project,
  });
  res.json({ success: true, message: 'Task deleted' });
});
