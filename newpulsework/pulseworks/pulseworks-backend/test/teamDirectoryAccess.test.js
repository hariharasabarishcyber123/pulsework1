const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const Team = require('../src/models/Team');
const TeamJoinRequest = require('../src/models/TeamJoinRequest');
const teamController = require('../src/controllers/teamController');

const originalTeamCountDocuments = Team.countDocuments;
const originalTeamFind = Team.find;
const originalTeamFindById = Team.findById;
const originalJoinRequestExists = TeamJoinRequest.exists;

afterEach(() => {
  Team.countDocuments = originalTeamCountDocuments;
  Team.find = originalTeamFind;
  Team.findById = originalTeamFindById;
  TeamJoinRequest.exists = originalJoinRequestExists;
});

const runHandler = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { resolve({ status: this.statusCode, body }); },
  };
  handler(req, res, (error) => error ? reject(error) : resolve({ status: res.statusCode }));
});

test('admin Team Directory query is unrestricted and returns every team', async () => {
  const teams = [
    { _id: 'team-a', name: 'Team A', manager: { _id: 'admin', fullName: 'Admin', email: 'admin@example.com' }, members: [] },
    { _id: 'team-b', name: 'Team B', manager: { _id: 'admin', fullName: 'Admin', email: 'admin@example.com' }, members: [] },
  ];
  let capturedFilter;
  Team.countDocuments = async (filter) => {
    capturedFilter = filter;
    return teams.length;
  };
  Team.find = (filter) => {
    capturedFilter = filter;
    return {
      populate() { return this; },
      sort: async () => teams,
    };
  };
  TeamJoinRequest.exists = async () => null;

  const result = await runHandler(teamController.getTeams, {
    query: {},
    user: { _id: 'admin', role: 'admin' },
  });

  assert.deepEqual(capturedFilter, {});
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data.map((team) => team.id), ['team-a', 'team-b']);
});

test('regular Team Directory query is restricted to the signed-in user teams', async () => {
  const userId = 'member-1';
  let capturedFilter;
  Team.countDocuments = async (filter) => {
    capturedFilter = filter;
    return 0;
  };
  Team.find = (filter) => {
    capturedFilter = filter;
    return {
      populate() { return this; },
      sort: async () => [],
    };
  };

  const result = await runHandler(teamController.getTeams, {
    query: {},
    user: { _id: userId, role: 'employee' },
  });

  assert.deepEqual(capturedFilter.$or, [{ manager: userId }, { members: userId }]);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, []);
});

test('users outside a team cannot fetch its details', async () => {
  const team = { _id: 'team-a', manager: 'manager-1', members: ['member-1'] };
  const query = Promise.resolve(team);
  query.populate = () => query;
  Team.findById = () => query;

  await assert.rejects(
    () => runHandler(teamController.getTeam, {
      params: { id: 'team-a' },
      user: { _id: 'outsider-1', role: 'employee' },
    }),
    (error) => error.status === 403 && /do not have access/.test(error.message)
  );
});
