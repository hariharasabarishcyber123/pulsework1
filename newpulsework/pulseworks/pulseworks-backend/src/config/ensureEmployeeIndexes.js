const Employee = require('../models/Employee');

const expectedIndexes = Employee.schema.indexes();

const sameKey = (left, right) => {
  const leftEntries = Object.entries(left);
  const rightEntries = Object.entries(right);
  return leftEntries.length === rightEntries.length &&
    leftEntries.every(([key, value], index) =>
      rightEntries[index]?.[0] === key && rightEntries[index]?.[1] === value
    );
};

const hasExpectedOptions = (existing, options) =>
  Boolean(existing) &&
  Boolean(existing.unique) === Boolean(options.unique) &&
  Boolean(existing.sparse) === Boolean(options.sparse) &&
  JSON.stringify(existing.partialFilterExpression || null) ===
    JSON.stringify(options.partialFilterExpression || null);

const ensureEmployeeIndexes = async (collection) => {
  const existingIndexes = await collection.indexes().catch((error) => {
    if (error.code === 26 || error.codeName === 'NamespaceNotFound') return [];
    throw error;
  });

  for (const [key, options] of expectedIndexes) {
    const existing = existingIndexes.find((index) => sameKey(index.key, key));
    if (existing && hasExpectedOptions(existing, options)) continue;
    if (existing) await collection.dropIndex(existing.name);
    const mongoOptions = { ...options };
    delete mongoOptions._autoIndex;
    delete mongoOptions.background;
    await collection.createIndex(key, mongoOptions);
  }
};

module.exports = () => ensureEmployeeIndexes(Employee.collection);
module.exports.ensureEmployeeIndexes = ensureEmployeeIndexes;
