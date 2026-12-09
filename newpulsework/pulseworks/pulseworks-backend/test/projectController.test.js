const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { afterEach, test } = require('node:test');
const Project = require('../src/models/Project');
const Team = require('../src/models/Team');
const safeActivity = require('../src/utils/safeActivity');

const originals = {
  projectCreate: Project.create,
  projectFindById: Project.findById,
  teamFindById: Team.findById,
  emitTeamActivitySafe: safeActivity.emitTeamActivitySafe,
};

const runHandler = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { resolve({ status: this.statusCode, body }); },
  };
  handler(req, res, (error) => (error ? reject(error) : resolve({ status: res.statusCode })));
});

afterEach(() => {
  Project.create = originals.projectCreate;
  Project.findById = originals.projectFindById;
  Team.findById = originals.teamFindById;
  safeActivity.emitTeamActivitySafe = originals.emitTeamActivitySafe;
});

test('team member project creation persists before broadcasting to the team', async () => {
  const teamId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const projectId = new mongoose.Types.ObjectId();
  const team = { _id: teamId, manager: new mongoose.Types.ObjectId(), members: [userId] };
  let createdProject = null;
  let activity = null;
  Team.findById = () => ({ select: async () => team });
  Project.create = async (data) => {
    createdProject = { ...data, _id: projectId };
    return createdProject;
  };
  Project.findById = () => ({
    ...createdProject,
    populate() { return this; },
  });
  safeActivity.emitTeamActivitySafe = async (targetTeam, payload) => {
    assert.ok(createdProject);
    activity = { targetTeam, payload };
  };

  const result = await runHandler(require('../src/controllers/projectController').create, {
    body: {
      teamId: teamId.toString(),
      name: 'Student Portal',
      description: 'Build the student portal.',
      startDate: '2026-12-01',
      endDate: '2027-01-31',
    },
    user: { _id: userId, fullName: 'Hari', role: 'employee' },
  });

  assert.equal(result.status, 201);
  assert.equal(createdProject.team.toString(), teamId.toString());
  assert.equal(activity.targetTeam.toString(), teamId.toString());
  assert.equal(activity.payload.type, 'project:created');
  assert.equal(activity.payload.entityId.toString(), projectId.toString());
});

test('users outside a team cannot create projects for it', async () => {
  const teamId = new mongoose.Types.ObjectId();
  Team.findById = () => ({
    select: async () => ({
      _id: teamId,
      manager: new mongoose.Types.ObjectId(),
      members: [],
    }),
  });
  Project.create = async () => assert.fail('project should not be created');

  await assert.rejects(
    () => runHandler(require('../src/controllers/projectController').create, {
      body: {
        teamId: teamId.toString(),
        name: 'Student Portal',
        description: 'Build the student portal.',
        startDate: '2026-12-01',
        endDate: '2027-01-31',
      },
      user: { _id: new mongoose.Types.ObjectId(), fullName: 'Outsider', role: 'employee' },
    }),
    (error) => error.status === 403
  );
});
