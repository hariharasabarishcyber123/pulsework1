const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const test = require('node:test');
const Task = require('../src/models/Task');
const File = require('../src/models/File');

const createTask = (overrides = {}) => new Task({
  title: 'T'.repeat(120),
  description: 'D'.repeat(1000),
  creator: new mongoose.Types.ObjectId(),
  team: new mongoose.Types.ObjectId(),
  dueDate: '2026-12-31',
  ...overrides,
});

test('task model accepts the controller and AI length limits', () => {
  assert.equal(createTask().validateSync(), undefined);
});

test('task model rejects values outside the shared title and description limits', () => {
  const invalidTask = createTask({
    title: 'T'.repeat(121),
    description: 'D'.repeat(1001),
  });

  test('local files validate without a Cloudinary URL while Cloudinary files require one', () => {
    const localFile = new File({
      owner: new mongoose.Types.ObjectId(),
      originalName: 'notes.pdf',
      mimeType: 'application/pdf',
      size: 12,
      storage: 'local',
      url: '',
      data: Buffer.from('local file'),
    });
    const cloudinaryFile = new File({
      owner: new mongoose.Types.ObjectId(),
      originalName: 'notes.pdf',
      mimeType: 'application/pdf',
      size: 12,
      storage: 'cloudinary',
    });

    assert.equal(localFile.validateSync(), undefined);
    assert.ok(cloudinaryFile.validateSync().errors.url);
  });

  test('task due dates are stored as UTC dates and query indexes are declared', () => {
    const task = createTask({ dueDate: '2026-12-31' });
    assert.equal(task.dueDate instanceof Date, true);
    assert.equal(task.dueDate.toISOString(), '2026-12-31T00:00:00.000Z');
    for (const field of ['creator', 'assignedTo', 'team', 'status', 'dueDate']) {
      assert.ok(Task.schema.indexes().some(([fields]) => fields[field] === 1), `missing ${field} index`);
    }
  });
  const validation = invalidTask.validateSync();

  assert.ok(validation.errors.title);
  assert.ok(validation.errors.description);
  assert.ok(createTask({ description: 'short' }).validateSync().errors.description);
});
