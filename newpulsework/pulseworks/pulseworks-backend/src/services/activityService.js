const Activity = require('../models/Activity');
const Notification = require('../models/Notification');
const User = require('../models/User');
const Team = require('../models/Team');
const { getIO } = require('../socket');
const logger = require('../config/logger');

const toIdString = (val) => {
  if (!val) return null;
  if (typeof val === 'string') return val;
  if (val._id) return val._id.toString();
  if (typeof val.toString === 'function') return val.toString();
  return null;
};

const uniqueIds = (ids = [], excludeIds = []) => {
  const excluded = new Set(excludeIds.map(toIdString).filter(Boolean));
  const seen = new Set();
  for (const id of ids) {
    const str = toIdString(id);
    if (str && !excluded.has(str)) seen.add(str);
  }
  return Array.from(seen);
};

exports.recordAndBroadcast = async ({
  type,
  entityType,
  entityId = null,
  notificationType,
  title,
  message,
  performedBy,
  targetUser = null,
  targetTeam = null,
  targetProject = null,
  recipientUserIds = [],
  notifyTeamMembers = false,
  includeOtherAdmins = false,
  broadcastTeamIds = [],
  excludeActorFromNotifications = true,
  metadata,
}) => {
  const actorId = toIdString(performedBy);
  if (!actorId) return { activity: null, notifications: [] };

  let activityDoc = await Activity.create({
    type,
    entityType,
    entityId,
    message,
    performedBy: actorId,
    targetUser: toIdString(targetUser),
    targetTeam: toIdString(targetTeam),
    targetProject: toIdString(targetProject),
    metadata,
  });

  activityDoc = await Activity.findById(activityDoc._id)
    .populate('performedBy', 'fullName email role profileImage')
    .populate('targetUser', 'fullName email role')
    .populate('targetTeam', 'name')
    .populate('targetProject', 'name');

  const adminIds = includeOtherAdmins
    ? (await User.find({ role: 'admin', active: true }).select('_id')).map((u) => u._id)
    : [];
  const teamIds = uniqueIds([
    ...broadcastTeamIds,
    ...(notifyTeamMembers ? [targetTeam] : []),
  ]);
  let teamMemberIds = [];
  if (notifyTeamMembers && teamIds.length > 0) {
    const teams = await Team.find({ _id: { $in: teamIds } }).select('manager members');
    const candidateIds = teams.flatMap((team) => [team.manager, ...(team.members || [])]);
    teamMemberIds = (await User.find({
      _id: { $in: uniqueIds(candidateIds) },
      active: true,
    }).select('_id')).map((user) => user._id);
  }

  const finalRecipients = uniqueIds(
    [...recipientUserIds, ...adminIds, ...teamMemberIds],
    excludeActorFromNotifications ? [actorId] : []
  );

  let createdNotifications = [];
  if (finalRecipients.length > 0) {
    const docs = finalRecipients.map((recipientId) => ({
      user: recipientId,
      type: notificationType || entityType,
      title,
      message,
      activity: activityDoc._id,
      entityType,
      entityId,
      dedupeKey: `${activityDoc._id.toString()}:${recipientId}`,
    }));
    createdNotifications = await Notification.insertMany(docs, { ordered: false }).catch((err) => {
      if (err?.insertedDocs) return err.insertedDocs;
      logger.error('Notification insert failed', { error: err.message, stack: err.stack });
      return [];
    });
  }

  const io = getIO();
  if (io) {
    const activityPayload = typeof activityDoc.toJSON === 'function' ? activityDoc.toJSON() : activityDoc;
    const activityRooms = new Set([`user:${actorId}`]);
    for (const recipientId of finalRecipients) activityRooms.add(`user:${recipientId}`);
    for (const teamId of teamIds) activityRooms.add(`team:${teamId}`);
    if (includeOtherAdmins) activityRooms.add('role:admin');

    let emitter = io;
    for (const room of activityRooms) emitter = emitter.to(room);
    emitter.emit('activity:new', activityPayload);

    for (const notif of createdNotifications) {
      const notifPayload = typeof notif.toJSON === 'function' ? notif.toJSON() : notif;
      io.to(`user:${notif.user.toString()}`).emit('notification:new', notifPayload);
    }
  }

  return { activity: activityDoc, notifications: createdNotifications };
};
