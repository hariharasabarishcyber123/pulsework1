const assert = require('node:assert/strict');
const { test, afterEach } = require('node:test');
const User = require('../src/models/User');
const Team = require('../src/models/Team');
const TeamJoinRequest = require('../src/models/TeamJoinRequest');
const Employee = require('../src/models/Employee');
const employeeController = require('../src/controllers/employeeController');
const teamController = require('../src/controllers/teamController');
const userController = require('../src/controllers/userController');

const originals = {
  userFind: User.find,
  userFindOne: User.findOne,
  teamFind: Team.find,
  teamFindOne: Team.findOne,
  teamCreate: Team.create,
  teamUpdateOne: Team.updateOne,
  joinRequestExists: TeamJoinRequest.exists,
  employeeFind: Employee.find,
  employeeFindOne: Employee.findOne,
  employeeCreate: Employee.create,
};

afterEach(() => {
  User.find = originals.userFind;
  User.findOne = originals.userFindOne;
  Team.find = originals.teamFind;
  Team.findOne = originals.teamFindOne;
  Team.create = originals.teamCreate;
  Team.updateOne = originals.teamUpdateOne;
  TeamJoinRequest.exists = originals.joinRequestExists;
  Employee.find = originals.employeeFind;
  Employee.findOne = originals.employeeFindOne;
  Employee.create = originals.employeeCreate;
});

const runHandler = (fn, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { resolve({ status: this.statusCode, body }); },
  };
  fn(req, res, (err) => (err ? reject(err) : resolve({ status: res.statusCode })));
});

test('employee creation rejects unregistered users', async () => {
  User.findOne = async () => null;

  await assert.rejects(
    () => runHandler(employeeController.create, {
      user: { _id: 'admin-1', fullName: 'Admin' },
      body: { name: 'Ghost', email: 'ghost@pulseworks.ai', department: 'Ops', designation: 'Analyst' },
    }),
    (err) => err.status === 400 && /already registered/.test(err.message)
  );
});

test('employee creation links registered user and adds them to admin team', async () => {
  const registeredUser = { _id: 'user-2', email: 'dhanush@pulseworks.ai', active: true };
  const adminTeam = { _id: 'team-1', name: "Admin's Team", manager: 'admin-1', members: ['admin-1'] };
  let addedMemberUpdate = null;
  let createdPayload = null;

  User.findOne = async ({ email }) => (email === 'dhanush@pulseworks.ai' ? registeredUser : null);
  Employee.findOne = async () => null;
  Team.findOne = async () => adminTeam;
  Team.updateOne = async (_q, update) => { addedMemberUpdate = update; };
  Employee.create = async (payload) => {
    createdPayload = payload;
    return {
      ...payload,
      _id: 'emp-1',
      populate: async () => ({ ...payload, id: 'emp-1', linkedUser: registeredUser }),
    };
  };

  const res = await runHandler(employeeController.create, {
    user: { _id: 'admin-1', fullName: 'Admin' },
    body: { name: 'Dhanush', email: 'Dhanush@PulseWorks.ai', department: 'Engineering', designation: 'Developer' },
  });

  assert.equal(res.status, 201);
  assert.equal(createdPayload.linkedUser, 'user-2');
  assert.equal(createdPayload.team, 'team-1');
  assert.deepEqual(addedMemberUpdate, { $addToSet: { members: 'user-2' } });
});

test('getAll only queries and returns employees linked to registered users', async () => {
  let capturedFilter = null;
  Employee.find = (filter) => {
    capturedFilter = filter;
    return {
      populate: () => ({
        sort: async () => [
          { _id: 'emp-1', name: 'Registered Emp', linkedUser: { _id: 'u1', active: true } },
          { _id: 'emp-2', name: 'Orphan Emp', linkedUser: null },
        ],
      }),
    };
  };

  const res = await runHandler(employeeController.getAll, { query: {}, user: { role: 'admin' } });

  assert.deepEqual(capturedFilter.linkedUser, { $ne: null });
  assert.equal(res.body.count, 1);
  assert.equal(res.body.data[0].name, 'Registered Emp');
});

test('non-admin employee searches are restricted to linked members of their teams', async () => {
  let capturedFilter = null;
  Team.find = () => ({
    select: async () => [{ _id: 'team-1', manager: 'manager-1', members: ['manager-1', 'user-1'] }],
  });
  Employee.find = (filter) => {
    capturedFilter = filter;
    return {
      populate: () => ({
        sort: async () => [],
      }),
    };
  };

  await runHandler(employeeController.getAll, {
    query: { assignable: 'true' },
    user: { _id: 'user-1', role: 'employee' },
  });

  assert.equal(capturedFilter.status, 'active');
  assert.deepEqual(capturedFilter.$and[0].$or[0].team.$in, ['team-1']);
  assert.deepEqual(capturedFilter.$and[0].$or[1].linkedUser.$in, ['manager-1', 'user-1']);
});

test('searchByAdminEmail returns 404 when email is not an active admin', async () => {
  User.findOne = () => ({ select: async () => null });

  await assert.rejects(
    () => runHandler(teamController.searchByAdminEmail, { query: { adminEmail: 'user@pulseworks.ai' } }),
    (err) => err.status === 404 && /No active admin found/.test(err.message)
  );
});

test('searchByAdminEmail returns admin team and registered active employees', async () => {
  const admin = { _id: 'admin-1', fullName: 'Admin User', email: 'admin@pulseworks.ai', role: 'admin', active: true };
  User.findOne = () => ({ select: async () => admin });
  TeamJoinRequest.exists = async () => null;
  Team.find = () => ({
    populate: async () => [{
      _id: 'team-1',
      name: 'PulseWorks Team',
      manager: 'admin-1',
      members: [{ _id: 'admin-1', active: true }, { _id: 'user-2', active: true }],
    }],
  });
  Employee.find = () => ({
    populate: () => ({
      sort: async () => [
        {
          _id: 'emp-1',
          name: 'Dhanush',
          department: 'Engineering',
          designation: 'Developer',
          status: 'active',
          linkedUser: { _id: 'user-2', email: 'dhanush@pulseworks.ai', role: 'user', active: true },
        },
        {
          _id: 'emp-2',
          name: 'Disabled User',
          department: 'Ops',
          designation: 'Support',
          status: 'active',
          linkedUser: { _id: 'user-3', email: 'disabled@pulseworks.ai', role: 'user', active: false },
        },
      ],
    }),
  });

  const res = await runHandler(teamController.searchByAdminEmail, {
    query: { adminEmail: 'ADMIN@PULSEWORKS.AI' },
    user: { _id: 'requesting-user' },
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.data.name, 'PulseWorks Team');
  assert.equal(res.body.data.admin.email, 'admin@pulseworks.ai');
  assert.equal(res.body.data.members.length, 1);
  assert.equal(res.body.data.members[0].email, 'dhanush@pulseworks.ai');
  assert.equal(res.body.data.members[0].isRegistered, true);
});

test('getUsers searches registered users by email/name and tags alreadyEmployee', async () => {
  let capturedUserFilter = null;
  User.find = (filter) => {
    capturedUserFilter = filter;
    return {
      sort: async () => [
        { _id: 'u1', toJSON: () => ({ id: 'u1', fullName: 'Dhanush', email: 'dhanush@gmail.com', role: 'user', active: true }) },
        { _id: 'u2', toJSON: () => ({ id: 'u2', fullName: 'Existing Emp', email: 'emp@gmail.com', role: 'user', active: true }) },
      ],
    };
  };
  Employee.find = () => ({
    select: async () => [{ linkedUser: 'u2' }],
  });

  const allRes = await runHandler(userController.getUsers, { query: { q: 'dhanush+1@gmail.com', active: 'true' } });
  assert.equal(capturedUserFilter.active, true);
  assert.equal(capturedUserFilter.$or[1].email.$regex, 'dhanush\\+1@gmail\\.com');
  assert.equal(allRes.body.data[0].alreadyEmployee, false);
  assert.equal(allRes.body.data[1].alreadyEmployee, true);

  const unlinkedRes = await runHandler(userController.getUsers, { query: { unlinked: 'true' } });
  assert.equal(unlinkedRes.body.count, 1);
  assert.equal(unlinkedRes.body.data[0].email, 'dhanush@gmail.com');
});
