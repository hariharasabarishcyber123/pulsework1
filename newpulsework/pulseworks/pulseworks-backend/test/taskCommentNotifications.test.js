const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { afterEach, test } = require('node:test');
const Employee = require('../src/models/Employee');
const Task = require('../src/models/Task');
const Team = require('../src/models/Team');
const safeActivity = require('../src/utils/safeActivity');

const originals = {
  employeeFindOne: Employee.findOne,
  taskFindOne: Task.findOne,
  teamFind: Team.find,
  teamExists: Team.exists,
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
  Employee.findOne = originals.employeeFindOne;
  Task.findOne = originals.taskFindOne;
  Team.find = originals.teamFind;
  Team.exists = originals.teamExists;
  safeActivity.emitTeamActivitySafe = originals.emitTeamActivitySafe;
});

test('adding a team task comment persists first and then creates a team-scoped activity', async () => {
  const teamId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const task = new Task({
    title: 'Login Page',
    description: 'Implement the login page for the application.',
    team: teamId,
    creator: userId,
    dueDate: new Date('2027-01-01T00:00:00.000Z'),
  });
  let saved = false;
  let emitted = null;
  task.save = async () => { saved = true; return task; };
  task.populate = async () => task;
  Employee.findOne = () => ({ select: async () => null });
  Team.find = () => ({ select: async () => [{ _id: teamId }] });
  Team.exists = async () => true;
  Task.findOne = async () => task;
  safeActivity.emitTeamActivitySafe = async (targetTeam, payload) => {
    assert.equal(saved, true);
    emitted = { targetTeam, payload };
  };

  const result = await runHandler(require('../src/controllers/taskController').addComment, {
    params: { id: task._id.toString() },
    body: { text: 'The layout is ready for review.' },
    user: { _id: userId, fullName: 'Priya', role: 'employee' },
  });

  assert.equal(result.status, 201);
  assert.equal(result.body.data.text, 'The layout is ready for review.');
  assert.equal(emitted.targetTeam.toString(), teamId.toString());
  assert.equal(emitted.payload.type, 'task:comment_added');
  assert.equal(emitted.payload.entityType, 'task');
  assert.equal(emitted.payload.entityId.toString(), task._id.toString());
});

test('non-members cannot comment on another team task', async () => {
  const teamId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const task = new Task({
    title: 'Login Page',
    description: 'Implement the login page for the application.',
    team: teamId,
    creator: new mongoose.Types.ObjectId(),
    dueDate: new Date('2027-01-01T00:00:00.000Z'),
  });
  let saved = false;
  task.save = async () => { saved = true; return task; };
  Employee.findOne = () => ({ select: async () => null });
  Team.find = () => ({ select: async () => [{ _id: teamId }] });
  Team.exists = async () => false;
  Task.findOne = async () => task;

  await assert.rejects(
    () => runHandler(require('../src/controllers/taskController').addComment, {
      params: { id: task._id.toString() },
      body: { text: 'Unauthorized comment.' },
      user: { _id: userId, fullName: 'Outsider', role: 'employee' },
    }),
    (error) => error.status === 403
  );
  assert.equal(saved, false);
});
