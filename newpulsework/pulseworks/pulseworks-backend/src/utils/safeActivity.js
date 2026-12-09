const mongoose = require('mongoose');
const { recordAndBroadcast } = require('../services/activityService');
const logger = require('../config/logger');

exports.emitActivitySafe = async (payload) => {
  if (mongoose.connection.readyState !== 1) return null;
  try {
    return await recordAndBroadcast(payload);
  } catch (err) {
    logger.error('Activity broadcast failed', { error: err.message, stack: err.stack });
    return null;
  }
};

exports.emitTeamActivitySafe = async (teamId, payload) => {
  if (!teamId) return null;
  return exports.emitActivitySafe({
    ...payload,
    targetTeam: teamId,
    notifyTeamMembers: true,
    includeOtherAdmins: true,
    excludeActorFromNotifications: false,
    recipientUserIds: [
      ...(payload.recipientUserIds || []),
      ...(payload.targetUser ? [payload.targetUser] : []),
    ],
    broadcastTeamIds: [...(payload.broadcastTeamIds || []), teamId],
  });
};
