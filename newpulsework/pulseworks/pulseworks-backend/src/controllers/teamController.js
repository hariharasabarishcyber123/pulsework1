const mongoose = require('mongoose');
const Team = require('../models/Team');
const TeamJoinRequest = require('../models/TeamJoinRequest');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Project = require('../models/Project');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const { parsePagination } = require('../utils/pagination');
const { emitActivitySafe, emitTeamActivitySafe } = require('../utils/safeActivity');
const { addUserToTeamRoom, removeUserFromTeamRoom } = require('../socket');
const logger = require('../config/logger');

const USER_FIELDS = 'fullName email role active profileImage';
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const formatTeamDetails = async (team) => {
  const manager = team.manager;
  const memberIds = (team.members || [])
    .filter((m) => m && m.active !== false)
    .map((m) => m._id || m);

  const employees = memberIds.length > 0
    ? await Employee.find({ linkedUser: { $in: memberIds } }).populate('linkedUser', USER_FIELDS)
    : [];
  const empByUserId = new Map(
    employees
      .filter((e) => e.linkedUser)
      .map((e) => [e.linkedUser._id.toString(), e])
  );

  const members = (team.members || [])
    .filter((m) => m && m.active !== false)
    .map((member) => {
      const uid = (member.id || member._id).toString();
      const emp = empByUserId.get(uid);
      return {
        id: uid,
        userId: uid,
        employeeId: emp ? (emp.id || emp._id.toString()) : null,
        name: emp?.name || member.fullName,
        fullName: member.fullName,
        email: member.email,
        role: member.role,
        department: emp?.department || (uid === (manager?.id || manager?._id)?.toString() ? 'Leadership' : 'Team'),
        designation: emp?.designation || (uid === (manager?.id || manager?._id)?.toString() ? 'Team Leader' : member.role),
        status: emp?.status || 'active',
        profileImage: member.profileImage?.url ? member.profileImage : null,
        isLeader: uid === (manager?.id || manager?._id)?.toString(),
        isRegistered: true,
      };
    });

  return {
    id: (team.id || team._id).toString(),
    name: team.name,
    description: team.description || '',
    manager: manager ? {
      id: (manager.id || manager._id).toString(),
      fullName: manager.fullName,
      email: manager.email,
      role: manager.role,
      profileImage: manager.profileImage?.url ? manager.profileImage : null,
    } : null,
    admin: manager ? {
      id: (manager.id || manager._id).toString(),
      fullName: manager.fullName,
      email: manager.email,
      role: manager.role,
      profileImage: manager.profileImage?.url ? manager.profileImage : null,
    } : null,
    members,
    createdAt: team.createdAt,
  };
};

const buildTeamPayload = async (admin, teams, currentUser) => {
  const adminId = (admin.id || admin._id).toString();
  const teamIds = teams.map((team) => team._id);
  const memberUserIds = teams.flatMap((team) =>
    (team.members || [])
      .filter((member) => member && member.active !== false)
      .map((member) => member._id || member)
  );

  let registeredEmployees = [];
  if (teamIds.length > 0 || memberUserIds.length > 0) {
    const query = {
      linkedUser: { $ne: null },
      status: 'active',
      $or: [
        ...(teamIds.length > 0 ? [{ team: { $in: teamIds } }] : []),
        ...(memberUserIds.length > 0 ? [{ linkedUser: { $in: memberUserIds } }] : []),
      ],
    };
    const employees = await Employee.find(query)
      .populate('linkedUser', USER_FIELDS)
      .sort('name');
    registeredEmployees = employees.filter((employee) => employee.linkedUser?.active);
  }

  const members = registeredEmployees.map((employee) => ({
    id: employee.id || employee._id.toString(),
    userId: (employee.linkedUser.id || employee.linkedUser._id).toString(),
    name: employee.name,
    email: employee.linkedUser.email,
    department: employee.department,
    designation: employee.designation,
    status: employee.status,
    role: employee.linkedUser.role,
    profileImage: employee.linkedUser.profileImage?.url ? employee.linkedUser.profileImage : null,
    isRegistered: true,
  }));

  const primaryTeam = teams[0];
  const isMember = Boolean(primaryTeam?.members.some((member) =>
    member && (member._id || member).toString() === currentUser._id.toString()
  ));
  const pendingRequest = primaryTeam
    ? await TeamJoinRequest.exists({
      team: primaryTeam._id,
      user: currentUser._id,
      status: 'pending',
    })
    : null;
  return {
    id: primaryTeam?._id?.toString() || null,
    name: primaryTeam?.name || `${admin.fullName}'s Team`,
    description: primaryTeam?.description || '',
    admin: {
      id: adminId,
      fullName: admin.fullName,
      email: admin.email,
      role: admin.role,
      profileImage: admin.profileImage?.url ? admin.profileImage : null,
    },
    members,
    membershipStatus: isMember ? 'member' : pendingRequest ? 'pending' : 'not_member',
  };
};

const canManageTeam = (team, user) =>
  user.role === 'admin' || (user.role === 'manager' && team.manager?.toString() === user._id.toString());

const syncTeamRooms = async (teamId, previousUserIds, currentUserIds) => {
  const previous = new Set(previousUserIds.map((id) => id.toString()));
  const current = new Set(currentUserIds.map((id) => id.toString()));
  const changes = [
    ...Array.from(previous).filter((id) => !current.has(id)).map((id) => removeUserFromTeamRoom(id, teamId)),
    ...Array.from(current).filter((id) => !previous.has(id)).map((id) => addUserToTeamRoom(id, teamId)),
  ];
  const results = await Promise.allSettled(changes);
  for (const result of results) {
    if (result.status === 'rejected') {
      logger.error('Failed to synchronize team socket membership', { error: result.reason?.message || result.reason });
    }
  }
};

exports.getTeams = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role !== 'admin') {
    filter.$or = [{ manager: req.user._id }, { members: req.user._id }];
  }
  const q = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
  if (q) {
    const pattern = escapeRegex(q);
    filter.name = { $regex: pattern, $options: 'i' };
  }

  const { hasPagination, skip, limit, meta } = parsePagination(req.query, { defaultLimit: 12 });
  const total = await Team.countDocuments(filter);
  const query = Team.find(filter)
    .populate('manager', USER_FIELDS)
    .populate('members', USER_FIELDS)
    .sort('-createdAt');
  if (hasPagination) query.skip(skip).limit(limit);
  const teams = await query;

  const data = await Promise.all(teams.map(formatTeamDetails));
  res.json({ success: true, count: data.length, total, pagination: meta(total), data });
});

exports.getTeam = asyncHandler(async (req, res) => {
  const team = await Team.findById(req.params.id)
    .populate('manager', USER_FIELDS)
    .populate('members', USER_FIELDS);
  if (!team) throw httpError(404, 'Team not found');

  const userId = req.user._id.toString();
  const isMember = team.members.some((m) => (m._id || m).toString() === userId);
  const isManager = team.manager && (team.manager._id || team.manager).toString() === userId;
  if (req.user.role !== 'admin' && !isMember && !isManager) {
    throw httpError(403, 'You do not have access to this team');
  }

  const [details, projects] = await Promise.all([
    formatTeamDetails(team),
    Project.find({ team: team._id })
      .select('name description status startDate endDate manager createdBy team')
      .populate('manager', 'fullName')
      .populate('createdBy', 'fullName')
      .sort('-createdAt'),
  ]);
  res.json({ success: true, data: { ...details, projects } });
});

exports.createTeam = asyncHandler(async (req, res) => {
  const { name, description = '', managerId, memberIds = [] } = req.body;
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    throw httpError(400, 'Team name must be at least 2 characters');
  }

  const leaderId = managerId || req.user._id.toString();
  if (!mongoose.isValidObjectId(leaderId)) throw httpError(400, 'Valid team leader is required');
  const leader = await User.findById(leaderId);
  if (!leader || !leader.active) throw httpError(400, 'Team leader must be an active registered user');

  const uniqueMemberSet = new Set([leader._id.toString()]);
  for (const rawId of Array.isArray(memberIds) ? memberIds : []) {
    if (mongoose.isValidObjectId(rawId)) uniqueMemberSet.add(rawId.toString());
  }
  const activeMembers = await User.find({
    _id: { $in: Array.from(uniqueMemberSet) },
    active: true,
  }).select('_id');

  const team = await Team.create({
    name: name.trim(),
    description: String(description || '').trim(),
    manager: leader._id,
    members: activeMembers.map((u) => u._id),
  });

  await syncTeamRooms(team._id, [], activeMembers.map((member) => member._id));

  const populated = await Team.findById(team._id)
    .populate('manager', USER_FIELDS)
    .populate('members', USER_FIELDS);

  await emitTeamActivitySafe(team._id, {
    type: 'team:created',
    entityType: 'team',
    entityId: team._id,
    notificationType: 'team',
    title: 'New Team Created',
    message: `${req.user.fullName} created team "${team.name}" led by ${leader.fullName}.`,
    performedBy: req.user._id,
    targetTeam: team._id,
  });

  res.status(201).json({ success: true, data: await formatTeamDetails(populated) });
});

exports.updateTeam = asyncHandler(async (req, res) => {
  const team = await Team.findById(req.params.id);
  if (!team) throw httpError(404, 'Team not found');
  if (!canManageTeam(team, req.user)) throw httpError(403, 'Forbidden: insufficient permissions');
  const previousRoomUserIds = [team.manager, ...(team.members || [])].filter(Boolean);

  if (req.body.name !== undefined) {
    if (typeof req.body.name !== 'string' || req.body.name.trim().length < 2) {
      throw httpError(400, 'Team name must be at least 2 characters');
    }
    team.name = req.body.name.trim();
  }
  if (req.body.description !== undefined) {
    team.description = String(req.body.description || '').trim();
  }
  if (req.body.managerId && req.user.role === 'admin') {
    if (!mongoose.isValidObjectId(req.body.managerId)) throw httpError(400, 'Invalid team leader');
    const leader = await User.findById(req.body.managerId);
    if (!leader || !leader.active) throw httpError(400, 'Team leader must be an active registered user');
    team.manager = leader._id;
    if (!team.members.some((m) => m.toString() === leader._id.toString())) {
      team.members.push(leader._id);
    }
  }
  if (Array.isArray(req.body.memberIds)) {
    const uniqueSet = new Set([team.manager.toString()]);
    for (const id of req.body.memberIds) {
      if (mongoose.isValidObjectId(id)) uniqueSet.add(id.toString());
    }
    const validUsers = await User.find({ _id: { $in: Array.from(uniqueSet) }, active: true }).select('_id');
    team.members = validUsers.map((u) => u._id);
  }

  await team.save();
  const currentRoomUserIds = [team.manager, ...(team.members || [])].filter(Boolean);
  const removedUserIds = previousRoomUserIds.filter((previousId) =>
    !currentRoomUserIds.some((currentId) => currentId.toString() === previousId.toString())
  );
  await syncTeamRooms(
    team._id,
    previousRoomUserIds,
    currentRoomUserIds
  );
  const populated = await Team.findById(team._id)
    .populate('manager', USER_FIELDS)
    .populate('members', USER_FIELDS);

  await emitTeamActivitySafe(team._id, {
    type: 'team:updated',
    entityType: 'team',
    entityId: team._id,
    notificationType: 'team',
    title: 'Team Updated',
    message: `${req.user.fullName} updated team "${team.name}".`,
    performedBy: req.user._id,
    targetTeam: team._id,
    recipientUserIds: removedUserIds,
  });

  res.json({ success: true, data: await formatTeamDetails(populated) });
});

exports.addMember = asyncHandler(async (req, res) => {
  const team = await Team.findById(req.params.id);
  if (!team) throw httpError(404, 'Team not found');
  if (!canManageTeam(team, req.user)) throw httpError(403, 'Forbidden: insufficient permissions');

  const { userId, email } = req.body;
  let user = null;
  if (userId) {
    if (!mongoose.isValidObjectId(userId)) throw httpError(400, 'Invalid userId');
    user = await User.findById(userId);
  } else if (email) {
    user = await User.findOne({ email: String(email).trim().toLowerCase() });
  }
  if (!user || !user.active) {
    throw httpError(400, 'Only active registered users can be added to a team');
  }

  if (team.members.some((m) => m.toString() === user._id.toString())) {
    throw httpError(409, 'User is already a member of this team');
  }

  const previousRoomUserIds = [team.manager, ...(team.members || [])].filter(Boolean);
  team.members.push(user._id);
  await team.save();
  await syncTeamRooms(
    team._id,
    previousRoomUserIds,
    [team.manager, ...(team.members || [])].filter(Boolean)
  );

  const populated = await Team.findById(team._id)
    .populate('manager', USER_FIELDS)
    .populate('members', USER_FIELDS);

  await emitTeamActivitySafe(team._id, {
    type: 'team:member_added',
    entityType: 'team',
    entityId: team._id,
    notificationType: 'team',
    title: 'Team Member Added',
    message: `${req.user.fullName} added ${user.fullName} to team "${team.name}".`,
    performedBy: req.user._id,
    targetUser: user._id,
    targetTeam: team._id,
  });

  res.json({ success: true, data: await formatTeamDetails(populated) });
});

exports.removeMember = asyncHandler(async (req, res) => {
  const team = await Team.findById(req.params.id);
  if (!team) throw httpError(404, 'Team not found');
  if (!canManageTeam(team, req.user)) throw httpError(403, 'Forbidden: insufficient permissions');

  const targetId = req.params.userId;
  if (!mongoose.isValidObjectId(targetId)) throw httpError(400, 'Invalid user ID');
  if (team.manager?.toString() === targetId) {
    throw httpError(400, 'Cannot remove the team leader. Reassign the team leader first.');
  }
  if (!team.members.some((m) => m.toString() === targetId)) {
    throw httpError(404, 'User is not a member of this team');
  }

  const previousRoomUserIds = [team.manager, ...(team.members || [])].filter(Boolean);
  const targetUser = await User.findById(targetId).select('fullName');
  team.members = team.members.filter((m) => m.toString() !== targetId);
  await team.save();
  await syncTeamRooms(
    team._id,
    previousRoomUserIds,
    [team.manager, ...(team.members || [])].filter(Boolean)
  );

  const populated = await Team.findById(team._id)
    .populate('manager', USER_FIELDS)
    .populate('members', USER_FIELDS);

  await emitTeamActivitySafe(team._id, {
    type: 'team:member_removed',
    entityType: 'team',
    entityId: team._id,
    notificationType: 'team',
    title: 'Team Member Removed',
    message: `${req.user.fullName} removed ${targetUser?.fullName || 'a member'} from team "${team.name}".`,
    performedBy: req.user._id,
    targetUser: targetId,
    targetTeam: team._id,
  });

  res.json({ success: true, data: await formatTeamDetails(populated) });
});

exports.requestToJoin = asyncHandler(async (req, res) => {
  if (req.user.role === 'admin') {
    throw httpError(400, 'Admins cannot request membership in a team');
  }
  const team = await Team.findById(req.params.id);
  if (!team) throw httpError(404, 'Team not found');
  if (team.members.some((member) => member.toString() === req.user._id.toString())) {
    throw httpError(409, 'You are already a member of this team');
  }
  if (await TeamJoinRequest.exists({ team: team._id, user: req.user._id, status: 'pending' })) {
    throw httpError(409, 'Your request to join this team is already pending');
  }

  let joinRequest;
  try {
    joinRequest = await TeamJoinRequest.create({ team: team._id, user: req.user._id });
  } catch (error) {
    if (error.code === 11000) {
      throw httpError(409, 'Your request to join this team is already pending');
    }
    throw error;
  }

  await emitActivitySafe({
    type: 'team:join_requested',
    entityType: 'team',
    entityId: team._id,
    notificationType: 'admin',
    title: 'Team Membership Requested',
    message: `${req.user.fullName} requested to join "${team.name}".`,
    performedBy: req.user._id,
    targetUser: req.user._id,
    targetTeam: team._id,
    includeOtherAdmins: true,
    excludeActorFromNotifications: false,
    metadata: { joinRequestId: joinRequest._id.toString() },
  });

  res.status(201).json({
    success: true,
    message: 'Your request was sent to the administrators.',
    data: { id: joinRequest._id, status: joinRequest.status },
  });
});

exports.getJoinRequests = asyncHandler(async (req, res) => {
  const team = await Team.findById(req.params.id).select('_id manager');
  if (!team) throw httpError(404, 'Team not found');
  if (!canManageTeam(team, req.user)) {
    throw httpError(403, 'Only admins or this team manager can review membership requests');
  }
  const requests = await TeamJoinRequest.find({ team: team._id, status: 'pending' })
    .populate('user', 'fullName email role active')
    .sort('createdAt');
  res.json({ success: true, count: requests.length, data: requests });
});

exports.reviewJoinRequest = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['approved', 'rejected'].includes(status)) {
    throw httpError(400, 'Status must be approved or rejected');
  }
  if (!mongoose.isValidObjectId(req.params.userId)) throw httpError(400, 'Invalid user ID');

  const team = await Team.findById(req.params.id);
  if (!team) throw httpError(404, 'Team not found');
  if (!canManageTeam(team, req.user)) {
    throw httpError(403, 'Only admins or this team manager can review membership requests');
  }
  const previousRoomUserIds = [team.manager, ...(team.members || [])].filter(Boolean);

  const requestFilter = { team: team._id, user: req.params.userId, status: 'pending' };
  const pendingRequest = await TeamJoinRequest.findOne(requestFilter)
    .populate('user', 'fullName email role active');
  if (!pendingRequest) throw httpError(404, 'Pending membership request not found');
  if (status === 'approved' && (!pendingRequest.user || !pendingRequest.user.active)) {
    throw httpError(409, 'Only active users can be added to a team');
  }

  const request = await TeamJoinRequest.findOneAndUpdate(
    requestFilter,
    { $set: { status, reviewedBy: req.user._id, reviewedAt: new Date() } },
    { new: true }
  ).populate('user', 'fullName email role active');
  if (!request) throw httpError(409, 'This membership request was already reviewed');

  if (status === 'approved') {
    await Team.updateOne({ _id: team._id }, { $addToSet: { members: request.user._id } });
    await syncTeamRooms(
      team._id,
      previousRoomUserIds,
      [...previousRoomUserIds, request.user._id]
    );
  }

  const activityPayload = {
    type: status === 'approved' ? 'team:member_added' : 'team:join_rejected',
    entityType: 'team',
    entityId: team._id,
    notificationType: 'team',
    title: status === 'approved' ? 'Team Request Approved' : 'Team Request Declined',
    message: status === 'approved'
      ? `Your request to join "${team.name}" was approved.`
      : `Your request to join "${team.name}" was declined.`,
    performedBy: req.user._id,
    targetUser: request.user._id,
    targetTeam: team._id,
    recipientUserIds: request.user ? [request.user._id] : [],
    includeOtherAdmins: true,
    excludeActorFromNotifications: false,
  };
  if (status === 'approved') {
    await emitTeamActivitySafe(team._id, activityPayload);
  } else {
    await emitActivitySafe(activityPayload);
  }

  res.json({ success: true, data: request });
});

exports.deleteTeam = asyncHandler(async (req, res) => {
  const team = await Team.findById(req.params.id);
  if (!team) throw httpError(404, 'Team not found');
  const members = [...new Set([team.manager, ...team.members].map((id) => id.toString()))];
  await team.deleteOne();

  await emitActivitySafe({
    type: 'team:deleted',
    entityType: 'team',
    entityId: team._id,
    notificationType: 'team',
    title: 'Team Deleted',
    message: `${req.user.fullName} deleted team "${team.name}".`,
    performedBy: req.user._id,
    recipientUserIds: members,
    targetTeam: team._id,
    broadcastTeamIds: [team._id],
    includeOtherAdmins: true,
    excludeActorFromNotifications: false,
  });
  const results = await Promise.allSettled(members.map((memberId) => removeUserFromTeamRoom(memberId, team._id)));
  for (const result of results) {
    if (result.status === 'rejected') {
      logger.error('Failed to remove deleted team socket room', { error: result.reason?.message || result.reason });
    }
  }

  res.json({ success: true, message: 'Team deleted' });
});

exports.getMyTeams = exports.getTeams;

exports.searchByAdminEmail = asyncHandler(async (req, res) => {
  const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
  if (!adminEmail) {
    throw httpError(400, 'Please enter an admin email address');
  }

  const admin = await User.findOne({
    email: adminEmail,
    role: 'admin',
    active: true,
  }).select(USER_FIELDS);

  if (!admin) {
    throw httpError(404, `No active admin found with email "${adminEmail}"`);
  }

  const teams = await Team.find({ manager: admin._id }).populate('members', USER_FIELDS);
  const data = await buildTeamPayload(admin, teams, req.user);

  res.json({ success: true, data });
});
