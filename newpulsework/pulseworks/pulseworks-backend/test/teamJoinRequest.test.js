const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { afterEach, test } = require('node:test');
const Team = require('../src/models/Team');
const TeamJoinRequest = require('../src/models/TeamJoinRequest');
const teamController = require('../src/controllers/teamController');
const { getSocketToken } = require('../src/socket');

const originalTeamFindById = Team.findById;
const originalTeamUpdateOne = Team.updateOne;
const originalJoinFind = TeamJoinRequest.find;
const originalJoinFindOne = TeamJoinRequest.findOne;
const originalJoinExists = TeamJoinRequest.exists;
const originalJoinCreate = TeamJoinRequest.create;
const originalJoinFindOneAndUpdate = TeamJoinRequest.findOneAndUpdate;

afterEach(() => {
  Team.findById = originalTeamFindById;
  Team.updateOne = originalTeamUpdateOne;
  TeamJoinRequest.find = originalJoinFind;
  TeamJoinRequest.findOne = originalJoinFindOne;
  TeamJoinRequest.exists = originalJoinExists;
  TeamJoinRequest.create = originalJoinCreate;
  TeamJoinRequest.findOneAndUpdate = originalJoinFindOneAndUpdate;
});

const runHandler = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { resolve({ status: this.statusCode, body }); },
  };
  handler(req, res, (error) => error ? reject(error) : resolve({ status: res.statusCode }));
});

test('active non-admin users can request membership and receive a pending response', async () => {
  const teamId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const created = { _id: new mongoose.Types.ObjectId(), status: 'pending' };
  Team.findById = async () => ({ _id: teamId, name: 'Engineering', members: [] });
  TeamJoinRequest.exists = async () => false;
  TeamJoinRequest.create = async (data) => {
    assert.equal(data.team.toString(), teamId.toString());
    assert.equal(data.user.toString(), userId.toString());
    return created;
  };

  const result = await runHandler(teamController.requestToJoin, {
    params: { id: teamId.toString() },
    user: { _id: userId, fullName: 'Sample User', role: 'employee' },
  });

  assert.equal(result.status, 201);
  assert.equal(result.body.data.status, 'pending');
});

test('duplicate pending requests and already-member requests are rejected', async () => {
  const teamId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const team = { _id: teamId, name: 'Engineering', members: [] };
  Team.findById = async () => team;
  TeamJoinRequest.exists = async () => true;
  TeamJoinRequest.create = async () => assert.fail('should not create a duplicate pending request');

  await assert.rejects(
    () => runHandler(teamController.requestToJoin, {
      params: { id: teamId.toString() },
      user: { _id: userId, fullName: 'Sample User', role: 'user' },
    }),
    (error) => error.status === 409
  );

  team.members.push(userId);
  TeamJoinRequest.exists = async () => false;
  await assert.rejects(
    () => runHandler(teamController.requestToJoin, {
      params: { id: teamId.toString() },
      user: { _id: userId, fullName: 'Sample User', role: 'user' },
    }),
    (error) => error.status === 409
  );
});

test('only admins or the owning team manager can approve requests', async () => {
  const teamId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const adminId = new mongoose.Types.ObjectId();
  const managerId = new mongoose.Types.ObjectId();
  const team = { _id: teamId, name: 'Engineering', manager: managerId, members: [] };
  let updatedMembership = null;
  TeamJoinRequest.findOne = () => ({
    populate: async () => ({ user: { _id: userId, fullName: 'Sample User', role: 'employee', active: true } }),
  });
  Team.findById = async () => team;
  Team.updateOne = async (...args) => { updatedMembership = args; };
  TeamJoinRequest.findOneAndUpdate = (filter, update) => ({
    populate: async () => {
      assert.equal(filter.status, 'pending');
      assert.equal(filter.user.toString(), userId.toString());
      assert.equal(update.$set.status, 'approved');
      return { user: { _id: userId, fullName: 'Sample User', role: 'employee' } };
    },
  });

  await assert.rejects(
    () => runHandler(teamController.reviewJoinRequest, {
      params: { id: teamId.toString(), userId: userId.toString() },
      body: { status: 'approved' },
      user: { _id: userId, role: 'employee' },
    }),
    (error) => error.status === 403
  );

  const managerResult = await runHandler(teamController.reviewJoinRequest, {
    params: { id: teamId.toString(), userId: userId.toString() },
    body: { status: 'approved' },
    user: { _id: managerId, fullName: 'Manager', role: 'manager' },
  });
  assert.equal(managerResult.status, 200);

  const result = await runHandler(teamController.reviewJoinRequest, {
    params: { id: teamId.toString(), userId: userId.toString() },
    body: { status: 'approved' },
    user: { _id: adminId, fullName: 'Admin', role: 'admin' },
  });

  assert.equal(result.status, 200);
  assert.equal(updatedMembership[0]._id.toString(), teamId.toString());
  assert.equal(updatedMembership[1].$addToSet.members.toString(), userId.toString());
});

test('a team manager can read their own pending requests but not another team’s requests', async () => {
  const teamId = new mongoose.Types.ObjectId();
  const managerId = new mongoose.Types.ObjectId();
  let queriedRequests = false;
  Team.findById = () => ({
    select: async () => ({ _id: teamId, manager: managerId }),
  });
  TeamJoinRequest.find = (filter) => {
    queriedRequests = true;
    assert.equal(filter.team.toString(), teamId.toString());
    return {
      populate() { return this; },
      sort: async () => [{ _id: 'request-1' }],
    };
  };

  const result = await runHandler(teamController.getJoinRequests, {
    params: { id: teamId.toString() },
    user: { _id: managerId, role: 'manager' },
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.data.length, 1);

  queriedRequests = false;
  Team.findById = () => ({
    select: async () => ({ _id: teamId, manager: new mongoose.Types.ObjectId() }),
  });
  await assert.rejects(
    () => runHandler(teamController.getJoinRequests, {
      params: { id: teamId.toString() },
      user: { _id: managerId, role: 'manager' },
    }),
    (error) => error.status === 403
  );
  assert.equal(queriedRequests, false);
});

test('Socket.IO accepts the HttpOnly auth cookie and ignores client-supplied tokens', () => {
  assert.equal(
    getSocketToken({ handshake: { headers: { cookie: 'pw_token=signed.jwt.value; other=ok' } } }),
    'signed.jwt.value'
  );
  assert.equal(
    getSocketToken({ handshake: { headers: {}, auth: { token: 'untrusted' } } }),
    null
  );
});

test('join requests have a unique pending-request index per team and user', () => {
  const pendingIndex = TeamJoinRequest.schema.indexes()
    .find(([key]) => key.team === 1 && key.user === 1);
  assert.equal(pendingIndex[1].unique, true);
  assert.deepEqual(pendingIndex[1].partialFilterExpression, { status: 'pending' });
});
