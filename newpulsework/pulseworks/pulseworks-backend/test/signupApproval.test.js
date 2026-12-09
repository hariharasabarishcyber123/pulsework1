const assert = require('node:assert/strict');
const { test, after, afterEach } = require('node:test');
const User = require('../src/models/User');
const safeActivity = require('../src/utils/safeActivity');

const originalEmitActivitySafe = safeActivity.emitActivitySafe;
const originalUserFindById = User.findById;
let activityPayload;

safeActivity.emitActivitySafe = async (payload) => {
  activityPayload = payload;
};
const userController = require('../src/controllers/userController');

afterEach(() => {
  User.findById = originalUserFindById;
  activityPayload = null;
});

after(() => {
  safeActivity.emitActivitySafe = originalEmitActivitySafe;
});

const runHandler = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { resolve({ status: this.statusCode, body }); },
  };
  handler(req, res, reject);
});

test('admin approval activates the account and persists notifications for the user and admins after saving', async () => {
  let saved = false;
  const pendingUser = {
    _id: 'new-user',
    fullName: 'New User',
    approvalStatus: 'pending',
    active: false,
    async save() { saved = true; },
  };
  User.findById = async () => pendingUser;

  const result = await runHandler(userController.reviewSignup, {
    params: { id: 'new-user' },
    body: { status: 'approved' },
    user: { _id: 'admin-1', fullName: 'Admin' },
  });

  assert.equal(result.status, 200);
  assert.equal(pendingUser.approvalStatus, 'approved');
  assert.equal(pendingUser.active, true);
  assert.equal(saved, true);
  assert.equal(activityPayload.type, 'admin:signup_approved');
  assert.equal(activityPayload.targetUser, 'new-user');
  assert.deepEqual(activityPayload.recipientUserIds, ['new-user']);
  assert.equal(activityPayload.includeOtherAdmins, true);
  assert.equal(activityPayload.excludeActorFromNotifications, false);
});

test('only pending accounts can be reviewed', async () => {
  User.findById = async () => ({ _id: 'new-user', approvalStatus: 'approved' });

  await assert.rejects(
    () => runHandler(userController.reviewSignup, {
      params: { id: 'new-user' },
      body: { status: 'approved' },
      user: { _id: 'admin-1', fullName: 'Admin' },
    }),
    (error) => error.status === 409
  );
});

test('rejected signup requests cannot be activated through the status endpoint', async () => {
  User.findById = async () => ({ _id: 'new-user', approvalStatus: 'rejected', active: false });

  await assert.rejects(
    () => runHandler(userController.updateStatus, {
      params: { id: 'new-user' },
      body: { active: true },
      user: { _id: 'admin-1', fullName: 'Admin' },
    }),
    (error) => error.status === 409
  );
});
