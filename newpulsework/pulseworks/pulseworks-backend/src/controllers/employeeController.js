const Employee = require('../models/Employee');
const User = require('../models/User');
const Team = require('../models/Team');
const Task = require('../models/Task');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const { emitTeamActivitySafe } = require('../utils/safeActivity');
const { addUserToTeamRoom, removeUserFromTeamRoom } = require('../socket');

const POPULATE_USER = 'fullName email role active profileImage';
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const ensureAdminTeam = async (adminUser) => {
  let team = await Team.findOne({ manager: adminUser._id });
  if (!team) {
    team = await Team.create({
      name: `${adminUser.fullName}'s Team`,
      manager: adminUser._id,
      members: [adminUser._id],
    });
  }
  return team;
};

const removeTeamMembership = async (teamId, userId) => {
  const team = await Team.findById(teamId).select('manager');
  if (!team || team.manager.toString() === userId.toString()) return;
  await Team.updateOne({ _id: teamId }, { $pull: { members: userId } });
  await removeUserFromTeamRoom(userId, teamId);
};

const findRegisteredUser = async (email, linkedUser, excludeEmployeeId = null) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw httpError(400, 'Employee can only be added if this email is already registered');
  }
  if (!user.active) {
    throw httpError(400, 'Only active registered user accounts can be added as employees');
  }
  if (linkedUser && user._id.toString() !== String(linkedUser)) {
    throw httpError(400, 'Linked account email must match employee email');
  }

  const conflictQuery = excludeEmployeeId
    ? { linkedUser: user._id, _id: { $ne: excludeEmployeeId } }
    : { linkedUser: user._id };
  const conflict = await Employee.findOne(conflictQuery);
  if (conflict) {
    throw httpError(409, 'This registered user is already listed as an employee');
  }

  return user;
};

exports.getAll = asyncHandler(async (req, res) => {
  const filter = { linkedUser: { $ne: null } };
  if (req.query.q) {
    const pattern = escapeRegex(req.query.q.trim());
    if (pattern) {
      filter.$or = [
        { name: { $regex: pattern, $options: 'i' } },
        { email: { $regex: pattern, $options: 'i' } },
        { designation: { $regex: pattern, $options: 'i' } },
      ];
    }
  }
  if (req.query.department) filter.department = req.query.department;
  if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
  if (req.query.assignable === 'true') filter.status = 'active';
  if (req.user.role !== 'admin' || req.query.assignable === 'true') {
    const teams = await Team.find({
      $or: [{ manager: req.user._id }, { members: req.user._id }],
    }).select('_id members manager');
    const teamIds = teams.map((team) => team._id);
    const teamUserIds = Array.from(new Set(
      teams.flatMap((team) => [team.manager, ...(team.members || [])]).map((id) => id.toString())
    ));
    filter.$and = [
      ...(filter.$and || []),
      teamIds.length > 0
        ? { $or: [{ team: { $in: teamIds } }, { linkedUser: { $in: teamUserIds } }] }
        : { _id: { $in: [] } },
    ];
  }
  const employees = await Employee.find(filter).populate('linkedUser', POPULATE_USER).sort('name');
  const registered = employees.filter((employee) =>
    Boolean(employee.linkedUser) && (req.query.assignable !== 'true' || employee.linkedUser.active)
  );
  res.json({ success: true, count: registered.length, data: registered });
});

exports.getOne = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id).populate('linkedUser', POPULATE_USER);
  if (!employee || !employee.linkedUser) throw httpError(404, 'Employee not found');
  res.json({ success: true, data: employee });
});

exports.create = asyncHandler(async (req, res) => {
  const { name, email, department, designation, status = 'active', linkedUser = null } = req.body;
  if (!name || !email || !department || !designation) throw httpError(400, 'Name, email, department and designation are required');
  const normalizedEmail = email.trim().toLowerCase();
  const user = await findRegisteredUser(normalizedEmail, linkedUser);
  const team = await ensureAdminTeam(req.user);

  const employee = await Employee.create({
    name: name.trim(),
    email: normalizedEmail,
    department: department.trim(),
    designation: designation.trim(),
    status,
    linkedUser: user._id,
    team: team._id,
  });

  if (status === 'active') {
    await Team.updateOne({ _id: team._id }, { $addToSet: { members: user._id } });
    await addUserToTeamRoom(user._id, team._id);
    await emitTeamActivitySafe(team._id, {
      type: 'team:member_added',
      entityType: 'team',
      entityId: team._id,
      notificationType: 'team',
      title: 'Added to Team',
      message: `${req.user.fullName} added ${employee.name} to ${team.name}.`,
      performedBy: req.user._id,
      targetUser: user._id,
      targetTeam: team._id,
    });
  }

  res.status(201).json({ success: true, data: await employee.populate('linkedUser', POPULATE_USER) });
});

exports.update = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id);
  if (!employee) throw httpError(404, 'Employee not found');
  const previous = {
    linkedUser: employee.linkedUser?.toString() || null,
    status: employee.status,
    team: employee.team,
  };
  const fields = ['name', 'email', 'department', 'designation', 'status'];
  for (const field of fields) if (req.body[field] !== undefined) employee[field] = req.body[field];
  employee.email = employee.email.trim().toLowerCase();

  const user = await findRegisteredUser(employee.email, req.body.linkedUser, employee._id);
  employee.linkedUser = user._id;
  if (!employee.team) {
    const team = await ensureAdminTeam(req.user);
    employee.team = team._id;
  }

  await employee.save();
  if (previous.team && previous.linkedUser &&
      (previous.linkedUser !== user._id.toString() || employee.status !== 'active')) {
    await removeTeamMembership(previous.team, previous.linkedUser);
  }
  if (employee.team && employee.status === 'active') {
    await Team.updateOne({ _id: employee.team, manager: { $ne: user._id } }, { $addToSet: { members: user._id } });
    await addUserToTeamRoom(user._id, employee.team);
  }
  const becameInactive = previous.status === 'active' &&
    (employee.status !== 'active' || previous.linkedUser !== user._id.toString());
  const becameActive = employee.status === 'active' &&
    (previous.status !== 'active' || previous.linkedUser !== user._id.toString());
  await emitTeamActivitySafe(employee.team, {
    type: becameInactive ? 'team:member_removed' : becameActive ? 'team:member_added' : 'team:member_updated',
    entityType: 'team',
    entityId: employee.team,
    notificationType: 'team',
    title: becameInactive ? 'Team Member Removed' : becameActive ? 'Team Member Added' : 'Team Member Updated',
    message: becameInactive
      ? `${req.user.fullName} removed ${employee.name} from the team.`
      : becameActive
        ? `${req.user.fullName} added ${employee.name} to the team.`
        : `${req.user.fullName} updated team member details for ${employee.name}.`,
    performedBy: req.user._id,
    targetUser: user._id,
    recipientUserIds: previous.linkedUser ? [previous.linkedUser] : [],
    metadata: { employeeId: employee._id.toString() },
  });
  res.json({ success: true, data: await employee.populate('linkedUser', POPULATE_USER) });
});

exports.remove = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id);
  if (!employee) throw httpError(404, 'Employee not found');
  const linkedUserId = employee.linkedUser;
  const teamId = employee.team;

  if (await Task.exists({ assignedTo: employee._id })) {
    employee.status = 'inactive';
    employee.linkedUser = null;
    await employee.save();
    if (teamId && linkedUserId) {
      await removeTeamMembership(teamId, linkedUserId);
      await emitTeamActivitySafe(teamId, {
        type: 'team:member_removed',
        entityType: 'team',
        entityId: teamId,
        notificationType: 'team',
        title: 'Team Member Removed',
        message: `${req.user.fullName} removed ${employee.name} from the team.`,
        performedBy: req.user._id,
        targetUser: linkedUserId,
      });
    }
    return res.json({ success: true, data: employee, message: 'Employee deactivated because task history exists' });
  }

  await employee.deleteOne();
  if (teamId && linkedUserId) {
    await removeTeamMembership(teamId, linkedUserId);
    await emitTeamActivitySafe(teamId, {
      type: 'team:member_removed',
      entityType: 'team',
      entityId: teamId,
      notificationType: 'team',
      title: 'Team Member Removed',
      message: `${req.user.fullName} removed ${employee.name} from the team.`,
      performedBy: req.user._id,
      targetUser: linkedUserId,
    });
  }
  res.json({ success: true, message: 'Employee deleted' });
});
