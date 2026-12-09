const User = require('../models/User');
const Employee = require('../models/Employee');
const Team = require('../models/Team');
const Task = require('../models/Task');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const pick = require('../utils/pick');
const { safeDeleteImage } = require('../utils/cloudinaryUpload');
const { disconnectUserSockets } = require('../socket');
const { parsePagination } = require('../utils/pagination');
const { emitActivitySafe } = require('../utils/safeActivity');

const VALID_ROLES = ['admin', 'manager', 'employee', 'user'];
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.getUsers = asyncHandler(async (req, res) => {
  const filter = {};
  const q = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
  if (q) {
    const pattern = escapeRegex(q);
    filter.$or = [
      { fullName: { $regex: pattern, $options: 'i' } },
      { email: { $regex: pattern, $options: 'i' } },
    ];
  }
  if (req.query?.role && VALID_ROLES.includes(req.query.role)) {
    filter.role = req.query.role === 'employee' ? { $in: ['employee', 'user'] } : req.query.role;
  }
  if (req.query?.active === 'true') filter.active = true;
  if (req.query?.active === 'false') filter.active = false;

  const { hasPagination, skip, limit, meta } = parsePagination(req.query, { defaultLimit: 12 });

  const [users, linkedEmployees] = await Promise.all([
    User.find(filter).sort('fullName'),
    Employee.find({ linkedUser: { $ne: null } }).select('linkedUser'),
  ]);

  const linkedUserIds = new Set(linkedEmployees.map((employee) => employee.linkedUser.toString()));
  const mappedAll = users
    .map((user) => ({
      ...(typeof user.toJSON === 'function' ? user.toJSON() : user),
      alreadyEmployee: linkedUserIds.has((user._id || user.id).toString()),
    }))
    .filter((user) => req.query?.unlinked !== 'true' || !user.alreadyEmployee);

  const total = mappedAll.length;
  const data = hasPagination ? mappedAll.slice(skip, skip + limit) : mappedAll;

  res.json({
    success: true,
    count: data.length,
    total,
    pagination: meta(total),
    data,
  });
});

exports.getUser = asyncHandler(async (req, res) => {
  if (req.user.role !== 'admin' && req.params.id !== req.user._id.toString()) {
    throw httpError(403, 'You can only view your own account');
  }
  const user = await User.findById(req.params.id);
  if (!user) throw httpError(404, 'User not found');
  res.json({ success: true, data: user });
});

exports.createUser = asyncHandler(async (req, res) => {
  const payload = pick(req.body, ['fullName', 'email', 'password', 'role', 'active']);
  if (payload.role !== undefined && !VALID_ROLES.includes(payload.role)) {
    throw httpError(400, 'Role must be admin, manager, or employee');
  }
  const user = await User.create({
    ...payload,
    email: String(payload.email || '').trim().toLowerCase(),
    role: payload.role || 'employee',
    active: payload.active !== undefined ? Boolean(payload.active) : true,
  });

  await emitActivitySafe({
    type: 'admin:user_created',
    entityType: 'user',
    entityId: user._id,
    notificationType: 'admin',
    title: 'New User Created',
    message: `${req.user.fullName} created ${user.role} account for ${user.fullName} (${user.email}).`,
    performedBy: req.user._id,
    targetUser: user._id,
    includeOtherAdmins: true,
    excludeActorFromNotifications: false,
  });

  res.status(201).json({ success: true, data: user });
});

exports.updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('+password');
  if (!user) throw httpError(404, 'User not found');

  const updates = pick(req.body, ['fullName', 'email', 'password', 'role', 'active']);
  if (updates.role !== undefined && !VALID_ROLES.includes(updates.role)) {
    throw httpError(400, 'Role must be admin, manager, or employee');
  }
  if (user.approvalStatus !== 'approved' && updates.active === true) {
    throw httpError(409, 'Signup requests must be approved through the review action');
  }
  if (updates.password === '' || updates.password === undefined) delete updates.password;
  if (req.params.id === req.user._id.toString()) {
    if (updates.role !== undefined && updates.role !== user.role) {
      throw httpError(403, 'You cannot change your own role');
    }
    if (updates.active === false) {
      throw httpError(403, 'You cannot disable your own account');
    }
  }

  const prevActive = user.active;
  user.set(updates);
  await user.save();

  const activityType = updates.active !== undefined && updates.active !== prevActive
    ? (user.active ? 'admin:user_activated' : 'admin:user_deactivated')
    : 'admin:user_updated';

  await emitActivitySafe({
    type: activityType,
    entityType: 'user',
    entityId: user._id,
    notificationType: 'admin',
    title: user.active !== prevActive ? (user.active ? 'User Activated' : 'User Deactivated') : 'User Updated',
    message: `${req.user.fullName} updated account ${user.fullName} (${user.email}).`,
    performedBy: req.user._id,
    targetUser: user._id,
    includeOtherAdmins: true,
    excludeActorFromNotifications: false,
  });

  res.json({ success: true, data: user });
});

exports.deleteUser = asyncHandler(async (req, res) => {
  if (req.params.id === req.user._id.toString()) throw httpError(403, 'You cannot delete your own account');
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) throw httpError(404, 'User not found');
  await disconnectUserSockets(user._id);
  const employee = await Employee.findOne({ linkedUser: user._id });
  if (employee) {
    if (await Task.exists({ assignedTo: employee._id })) {
      employee.status = 'inactive';
      employee.linkedUser = null;
      await employee.save();
    } else {
      await employee.deleteOne();
    }
  }
  await Team.updateMany({ members: user._id }, { $pull: { members: user._id } });
  await safeDeleteImage(user.profileImage?.publicId, 'User profile image cleanup');

  await emitActivitySafe({
    type: 'admin:user_updated',
    entityType: 'user',
    entityId: user._id,
    notificationType: 'admin',
    title: 'User Deleted',
    message: `${req.user.fullName} deleted user account ${user.fullName} (${user.email}).`,
    performedBy: req.user._id,
    includeOtherAdmins: true,
    excludeActorFromNotifications: false,
  });

  res.json({ success: true, message: 'User deleted' });
});

exports.updateRole = asyncHandler(async (req, res) => {
  if (req.params.id === req.user._id.toString()) throw httpError(403, 'You cannot change your own role');
  const user = await User.findById(req.params.id);
  if (!user) throw httpError(404, 'User not found');
  if (!VALID_ROLES.includes(req.body.role)) throw httpError(400, 'Role must be admin, manager, or employee');
  user.role = req.body.role;
  await user.save();
  await disconnectUserSockets(user._id);

  await emitActivitySafe({
    type: 'admin:user_updated',
    entityType: 'user',
    entityId: user._id,
    notificationType: 'admin',
    title: 'User Role Updated',
    message: `${req.user.fullName} changed ${user.fullName}'s role to ${user.role}.`,
    performedBy: req.user._id,
    targetUser: user._id,
    includeOtherAdmins: true,
    excludeActorFromNotifications: false,
  });

  res.json({ success: true, data: user });
});

exports.updateStatus = asyncHandler(async (req, res) => {
  if (req.params.id === req.user._id.toString()) throw httpError(403, 'You cannot disable your own account');
  const user = await User.findById(req.params.id);
  if (!user) throw httpError(404, 'User not found');
  if (typeof req.body.active !== 'boolean') throw httpError(400, 'active must be a boolean');
  if (req.body.active && user.approvalStatus !== 'approved') {
    throw httpError(409, 'Pending or rejected signup requests must be approved through the review action');
  }
  user.active = req.body.active;
  await user.save();
  if (!user.active) await disconnectUserSockets(user._id);

  await emitActivitySafe({
    type: user.active ? 'admin:user_activated' : 'admin:user_deactivated',
    entityType: 'user',
    entityId: user._id,
    notificationType: 'admin',
    title: user.active ? 'User Account Activated' : 'User Account Deactivated',
    message: `${req.user.fullName} ${user.active ? 'activated' : 'deactivated'} ${user.fullName}'s account.`,
    performedBy: req.user._id,
    targetUser: user._id,
    includeOtherAdmins: true,
    excludeActorFromNotifications: false,
  });

  res.json({ success: true, data: user });
});

exports.reviewSignup = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['approved', 'rejected'].includes(status)) {
    throw httpError(400, 'Status must be approved or rejected');
  }

  const user = await User.findById(req.params.id);
  if (!user) throw httpError(404, 'User not found');
  if (user.approvalStatus !== 'pending') {
    throw httpError(409, 'This signup request has already been reviewed');
  }

  user.approvalStatus = status;
  user.active = status === 'approved';
  await user.save();
  if (status === 'rejected') await disconnectUserSockets(user._id);

  await emitActivitySafe({
    type: status === 'approved' ? 'admin:signup_approved' : 'admin:signup_rejected',
    entityType: 'user',
    entityId: user._id,
    notificationType: 'admin',
    title: status === 'approved' ? 'Account Approved' : 'Account Request Declined',
    message: status === 'approved'
      ? `${req.user.fullName} approved ${user.fullName}'s account.`
      : `${req.user.fullName} declined ${user.fullName}'s account request.`,
    performedBy: req.user._id,
    targetUser: user._id,
    recipientUserIds: [user._id],
    includeOtherAdmins: true,
    excludeActorFromNotifications: false,
  });

  res.json({ success: true, data: user });
});
