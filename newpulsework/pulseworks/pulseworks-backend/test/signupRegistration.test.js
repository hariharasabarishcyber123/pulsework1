const assert = require('node:assert/strict');
const { test, after, afterEach } = require('node:test');
const User = require('../src/models/User');
const safeActivity = require('../src/utils/safeActivity');

const originalEmitActivitySafe = safeActivity.emitActivitySafe;
const originalUserCreate = User.create;
const originalUserFindOne = User.findOne;
let activityPayload;

safeActivity.emitActivitySafe = async (payload) => {
  activityPayload = payload;
};
const authController = require('../src/controllers/authController');

afterEach(() => {
  User.create = originalUserCreate;
  User.findOne = originalUserFindOne;
  activityPayload = null;
});

after(() => {
  safeActivity.emitActivitySafe = originalEmitActivitySafe;
});

const runHandler = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    cookie() { reject(new Error('Pending registrations must not receive an auth cookie')); },
    json(body) { resolve({ status: this.statusCode, body }); },
  };
  handler(req, res, reject);
});

test('public registration creates a pending account and notifies admins without authenticating it', async () => {
  let createdUser;
  User.create = async (payload) => {
    createdUser = { ...payload, _id: 'new-user' };
    return createdUser;
  };

  const result = await runHandler(authController.register, {
    body: { fullName: 'New User', email: ' New@Example.com ', password: 'StrongPass1!' },
  });

  assert.equal(result.status, 201);
  assert.equal(createdUser.email, 'new@example.com');
  assert.equal(createdUser.active, false);
  assert.equal(createdUser.approvalStatus, 'pending');
  assert.equal(result.body.token, undefined);
  assert.equal(activityPayload.type, 'admin:signup_requested');
  assert.equal(activityPayload.includeOtherAdmins, true);
});

test('pending signup users cannot log in before approval', async () => {
  User.findOne = () => ({
    select: async () => ({
      approvalStatus: 'pending',
      active: false,
      comparePassword: async () => true,
    }),
  });

  await assert.rejects(
    () => runHandler(authController.login, {
      body: { email: 'new@example.com', password: 'StrongPass1!' },
    }),
    (error) => error.status === 403 && /pending admin approval/i.test(error.message)
  );
});
