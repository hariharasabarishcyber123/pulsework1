const mongoose = require('mongoose');
const Project = require('../models/Project');
const Team = require('../models/Team');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const { emitTeamActivitySafe } = require('../utils/safeActivity');

const PROJECT_STATUSES = ['Planning', 'Active', 'On Hold', 'Completed'];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const parseDate = (value) => {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
};

const requireTeamAccess = async (teamId, user) => {
  if (!mongoose.isValidObjectId(teamId)) throw httpError(400, 'Valid team ID is required');
  const team = await Team.findById(teamId).select('_id manager members name');
  if (!team) throw httpError(404, 'Team not found');
  const isMember = team.manager.toString() === user._id.toString() ||
    team.members.some((member) => member.toString() === user._id.toString());
  if (!isMember && user.role !== 'admin') throw httpError(403, 'You must be a team member to access its projects');
  return team;
};

const validateNameAndDescription = ({ name, description }) => {
  if (typeof name !== 'string' || name.trim().length < 3 || name.trim().length > 120) {
    throw httpError(400, 'Project name must be between 3 and 120 characters');
  }
  if (typeof description !== 'string' || description.trim().length < 5 || description.trim().length > 1000) {
    throw httpError(400, 'Project description must be between 5 and 1000 characters');
  }
};

const populatedProject = (query) => query
  .populate('manager', 'fullName email')
  .populate('createdBy', 'fullName email');

exports.list = asyncHandler(async (req, res) => {
  const teams = await Team.find(req.user.role === 'admin'
    ? {}
    : { $or: [{ manager: req.user._id }, { members: req.user._id }] }).select('_id');
  const projects = await populatedProject(Project.find({ team: { $in: teams.map((team) => team._id) } })
    .sort('-updatedAt'));
  res.json({ success: true, count: projects.length, data: projects });
});

exports.get = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  if (!project) throw httpError(404, 'Project not found');
  await requireTeamAccess(project.team, req.user);
  res.json({ success: true, data: await populatedProject(Project.findById(project._id)) });
});

exports.create = asyncHandler(async (req, res) => {
  const { teamId, name, description, startDate: rawStartDate, endDate: rawEndDate, status = 'Planning' } = req.body;
  const team = await requireTeamAccess(teamId, req.user);
  validateNameAndDescription({ name, description });
  const startDate = parseDate(rawStartDate);
  const endDate = parseDate(rawEndDate);
  if (!startDate || !endDate) throw httpError(400, 'Project start and end dates must be valid dates');
  if (endDate < startDate) throw httpError(400, 'Project end date cannot be before its start date');
  if (!PROJECT_STATUSES.includes(status)) throw httpError(400, 'Invalid project status');

  const project = await Project.create({
    name: name.trim(),
    description: description.trim(),
    startDate,
    endDate,
    status,
    manager: req.user._id,
    createdBy: req.user._id,
    team: team._id,
  });
  await emitTeamActivitySafe(team._id, {
    type: 'project:created',
    entityType: 'project',
    entityId: project._id,
    targetProject: project._id,
    notificationType: 'project',
    title: 'Project created',
    message: `${req.user.fullName} created the project: ${project.name}.`,
    performedBy: req.user._id,
    metadata: { action: 'created' },
  });
  res.status(201).json({ success: true, data: await populatedProject(Project.findById(project._id)) });
});

exports.update = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  if (!project) throw httpError(404, 'Project not found');
  const team = await requireTeamAccess(project.team, req.user);
  const previous = {
    name: project.name,
    description: project.description,
    startDate: project.startDate.getTime(),
    endDate: project.endDate.getTime(),
    status: project.status,
  };
  const updates = {};
  for (const field of ['name', 'description']) {
    if (req.body[field] !== undefined) {
      if (typeof req.body[field] !== 'string') throw httpError(400, `Project ${field} must be a string`);
      updates[field] = req.body[field].trim();
    }
  }
  if (updates.name !== undefined && (updates.name.length < 3 || updates.name.length > 120)) {
    throw httpError(400, 'Project name must be between 3 and 120 characters');
  }
  if (updates.description !== undefined && (updates.description.length < 5 || updates.description.length > 1000)) {
    throw httpError(400, 'Project description must be between 5 and 1000 characters');
  }
  for (const field of ['startDate', 'endDate']) {
    if (req.body[field] !== undefined) {
      const date = parseDate(req.body[field]);
      if (!date) throw httpError(400, `Project ${field} must be a valid date`);
      updates[field] = date;
    }
  }
  if (req.body.status !== undefined) {
    if (!PROJECT_STATUSES.includes(req.body.status)) throw httpError(400, 'Invalid project status');
    updates.status = req.body.status;
  }
  const startDate = updates.startDate || project.startDate;
  const endDate = updates.endDate || project.endDate;
  if (endDate < startDate) throw httpError(400, 'Project end date cannot be before its start date');

  project.set(updates);
  await project.save();

  const deadlineChanged = previous.endDate !== project.endDate.getTime();
  await emitTeamActivitySafe(team._id, {
    type: deadlineChanged ? 'project:deadline_changed' : 'project:updated',
    entityType: 'project',
    entityId: project._id,
    targetProject: project._id,
    notificationType: 'project',
    title: deadlineChanged ? 'Project deadline changed' : 'Project updated',
    message: deadlineChanged
      ? `${req.user.fullName} changed the deadline for ${project.name} to ${project.endDate.toISOString().slice(0, 10)}.`
      : `${req.user.fullName} updated the project: ${project.name}.`,
    performedBy: req.user._id,
    metadata: { action: deadlineChanged ? 'deadline_changed' : 'updated' },
  });
  res.json({ success: true, data: await populatedProject(Project.findById(project._id)) });
});

exports.remove = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  if (!project) throw httpError(404, 'Project not found');
  const team = await requireTeamAccess(project.team, req.user);
  const canDelete = req.user.role === 'admin' ||
    project.createdBy.toString() === req.user._id.toString() ||
    project.manager.toString() === req.user._id.toString() ||
    team.manager.toString() === req.user._id.toString();
  if (!canDelete) throw httpError(403, 'Only the project creator, team manager, or an admin can delete this project');

  await project.deleteOne();
  await emitTeamActivitySafe(team._id, {
    type: 'project:deleted',
    entityType: 'project',
    entityId: project._id,
    targetProject: project._id,
    notificationType: 'project',
    title: 'Project deleted',
    message: `${req.user.fullName} deleted the project: ${project.name}.`,
    performedBy: req.user._id,
    metadata: { action: 'deleted' },
  });
  res.json({ success: true, message: 'Project deleted' });
});
