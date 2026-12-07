const assert = require('node:assert/strict');
const test = require('node:test');
const Employee = require('../src/models/Employee');
const { ensureEmployeeIndexes } = require('../src/config/ensureEmployeeIndexes');

const makeCollection = (indexes) => ({
  indexes: async () => indexes,
  dropped: [],
  created: [],
  async dropIndex(name) {
    this.dropped.push(name);
  },
  async createIndex(key, options) {
    this.created.push({ key, options });
  },
});

test('employee linked account uniqueness excludes unlinked null values', () => {
  const [, linkedUserIndex] = Employee.schema.indexes()
    .find(([key]) => key.linkedUser === 1);

  assert.equal(linkedUserIndex.unique, true);
  assert.equal(linkedUserIndex.sparse, undefined);
  assert.deepEqual(linkedUserIndex.partialFilterExpression, {
    linkedUser: { $type: 'objectId' },
  });
  assert.equal(Employee.schema.options.autoIndex, false);
});

test('employee index migration replaces the old sparse unique index', async () => {
  const collection = makeCollection([
    { name: '_id_', key: { _id: 1 } },
    { name: 'email_1', key: { email: 1 }, unique: true },
    { name: 'linkedUser_1', key: { linkedUser: 1 }, unique: true, sparse: true },
  ]);

  await ensureEmployeeIndexes(collection);

  assert.deepEqual(collection.dropped, ['linkedUser_1']);
  assert.equal(collection.created.length, 1);
  assert.deepEqual(collection.created[0].options.partialFilterExpression, {
    linkedUser: { $type: 'objectId' },
  });
});

test('employee index migration preserves an already-correct linked account index', async () => {
  const collection = makeCollection([
    { name: '_id_', key: { _id: 1 } },
    { name: 'email_1', key: { email: 1 }, unique: true },
    {
      name: 'linkedUser_1',
      key: { linkedUser: 1 },
      unique: true,
      partialFilterExpression: { linkedUser: { $type: 'objectId' } },
    },
  ]);

  await ensureEmployeeIndexes(collection);

  assert.deepEqual(collection.dropped, []);
  assert.deepEqual(collection.created, []);
});

test('employee index migration initializes indexes for a new collection', async () => {
  const collection = makeCollection([]);
  collection.indexes = async () => {
    const error = new Error('collection does not exist yet');
    error.code = 26;
    throw error;
  };

  await ensureEmployeeIndexes(collection);

  assert.equal(collection.created.length, Employee.schema.indexes().length);
  assert.ok(collection.created.some(({ key }) => key.email === 1));
  assert.ok(collection.created.some(({ key }) => key.linkedUser === 1));
});
