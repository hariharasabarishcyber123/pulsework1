const assert = require('node:assert/strict');
const test = require('node:test');
const validateTaskFields = require('../src/validators/taskValidation');

const validTask = () => ({
  title: 'Implement secure task updates',
  description: 'Validate task fields before saving updates.',
  priority: 'High',
  dueDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
  status: 'In Progress',
});

test('task validation accepts supported create and update values', () => {
  assert.doesNotThrow(() => validateTaskFields(validTask()));
  assert.doesNotThrow(() => validateTaskFields({ status: 'Completed' }, { partial: true }));
});

test('task validation rejects invalid update values', () => {
  for (const [field, value] of [
    ['title', 'x'],
    ['description', 'short'],
    ['priority', 'Urgent'],
    ['dueDate', '2026-02-31'],
    ['status', 'Unknown'],
  ]) {
    assert.throws(
      () => validateTaskFields({ [field]: value }, { partial: true }),
      (error) => error.status === 400,
      `${field} should be rejected`
    );
  }
});

test('task validation requires title, description, priority and due date on create', () => {
  assert.throws(() => validateTaskFields({}), (error) => error.status === 400);
});
