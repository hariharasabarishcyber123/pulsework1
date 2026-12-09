const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { after, test } = require('node:test');
const Activity = require('../src/models/Activity');
const Notification = require('../src/models/Notification');
const Team = require('../src/models/Team');
const User = require('../src/models/User');
const socket = require('../src/socket');

const originalMethods = {
  activityCreate: Activity.create,
  activityFindById: Activity.findById,
  notificationInsertMany: Notification.insertMany,
  teamFind: Team.find,
  userFind: User.find,
  getIO: socket.getIO,
};

const emissions = [];
const emitter = (rooms = []) => ({
  to(room) {
    return emitter([...rooms, room]);
  },
  emit(event, payload) {
    emissions.push({ rooms, event, payload });
  },
});
socket.getIO = () => emitter();
const { recordAndBroadcast } = require('../src/services/activityService');
const safeActivity = require('../src/utils/safeActivity');
originalMethods.emitActivitySafe = safeActivity.emitActivitySafe;

after(() => {
  Activity.create = originalMethods.activityCreate;
  Activity.findById = originalMethods.activityFindById;
  Notification.insertMany = originalMethods.notificationInsertMany;
  Team.find = originalMethods.teamFind;
  User.find = originalMethods.userFind;
  socket.getIO = originalMethods.getIO;
  safeActivity.emitActivitySafe = originalMethods.emitActivitySafe;
});

test('team activity persists notifications only for other active members and emits their live events', async () => {
  const teamId = new mongoose.Types.ObjectId();
  const actorId = new mongoose.Types.ObjectId();
  const memberA = new mongoose.Types.ObjectId();
  const memberB = new mongoose.Types.ObjectId();
  const outsider = new mongoose.Types.ObjectId();
  const activityId = new mongoose.Types.ObjectId();
  let insertedNotifications = [];

  Activity.create = async () => ({ _id: activityId });
  Activity.findById = () => {
    const doc = {
      _id: activityId,
      toJSON: () => ({ id: activityId.toString(), entityType: 'task' }),
      populate() { return this; },
    };
    return doc;
  };
  Team.find = () => ({
    select: async () => [{ manager: actorId, members: [actorId, memberA, memberB] }],
  });
  User.find = (filter) => ({
    select: async () => filter._id.$in
      .filter((id) => id.toString() !== outsider.toString())
      .map((_id) => ({ _id })),
  });
  Notification.insertMany = async (documents) => {
    insertedNotifications = documents;
    return documents.map((document) => ({
      ...document,
      toJSON: () => ({ id: `${document.user.toString()}-notification`, user: document.user.toString() }),
    }));
  };
  emissions.length = 0;

  await recordAndBroadcast({
    type: 'task:created',
    entityType: 'task',
    entityId: new mongoose.Types.ObjectId(),
    notificationType: 'task',
    title: 'Task created',
    message: 'A member created a task.',
    performedBy: actorId,
    targetTeam: teamId,
    broadcastTeamIds: [teamId],
    notifyTeamMembers: true,
  });

  assert.deepEqual(
    insertedNotifications.map((item) => item.user.toString()).sort(),
    [memberA.toString(), memberB.toString()].sort()
  );
  assert.equal(insertedNotifications.some((item) => item.user.toString() === actorId.toString()), false);
  assert.equal(insertedNotifications.some((item) => item.user.toString() === outsider.toString()), false);
  assert.ok(emissions.some((event) =>
    event.event === 'activity:new' && event.rooms.includes(`team:${teamId.toString()}`)
  ));
  assert.deepEqual(
    emissions.filter((event) => event.event === 'notification:new').map((event) => event.rooms[0]).sort(),
    [`user:${memberA.toString()}`, `user:${memberB.toString()}`].sort()
  );
});

test('team activity includes the actor, target user, and admins while retaining team scope', async () => {
  let payload;
  safeActivity.emitActivitySafe = async (value) => { payload = value; };

  await safeActivity.emitTeamActivitySafe('team-1', {
    type: 'task:assigned',
    performedBy: 'actor-1',
    targetUser: 'target-1',
    recipientUserIds: ['recipient-1'],
    broadcastTeamIds: ['team-2'],
  });

  assert.equal(payload.notifyTeamMembers, true);
  assert.equal(payload.includeOtherAdmins, true);
  assert.equal(payload.excludeActorFromNotifications, false);
  assert.deepEqual(payload.recipientUserIds, ['recipient-1', 'target-1']);
  assert.deepEqual(payload.broadcastTeamIds, ['team-2', 'team-1']);
});

test('activity notifications can include the acting user, target user, and active admins', async () => {
  const actorId = new mongoose.Types.ObjectId();
  const targetId = new mongoose.Types.ObjectId();
  const adminId = new mongoose.Types.ObjectId();
  const activityId = new mongoose.Types.ObjectId();
  let insertedNotifications = [];

  Activity.create = async () => ({ _id: activityId });
  Activity.findById = () => ({
    _id: activityId,
    toJSON: () => ({ id: activityId.toString(), entityType: 'user' }),
    populate() { return this; },
  });
  User.find = (filter) => ({
    select: async () => filter.role === 'admin'
      ? [{ _id: actorId }, { _id: adminId }]
      : [],
  });
  Notification.insertMany = async (documents) => {
    insertedNotifications = documents;
    return documents;
  };

  await recordAndBroadcast({
    type: 'admin:signup_approved',
    entityType: 'user',
    notificationType: 'admin',
    title: 'Account approved',
    message: 'An admin approved an account.',
    performedBy: actorId,
    recipientUserIds: [targetId],
    includeOtherAdmins: true,
    excludeActorFromNotifications: false,
  });

  assert.deepEqual(
    insertedNotifications.map((item) => item.user.toString()).sort(),
    [actorId, targetId, adminId].map((id) => id.toString()).sort()
  );
});
