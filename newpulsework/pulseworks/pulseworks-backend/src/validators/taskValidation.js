const httpError = require('../utils/httpError');

const has = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const validStatus = ['Pending', 'In Progress', 'In Review', 'Completed'];
const validPriority = ['Low', 'Medium', 'High'];

const validateTaskFields = (data, { partial = false } = {}) => {
  const shouldValidate = (field) => !partial || has(data, field);

  if (shouldValidate('title') &&
      (typeof data.title !== 'string' || data.title.trim().length < 3 || data.title.trim().length > 120)) {
    throw httpError(400, 'Title must be 3-120 characters');
  }
  if (shouldValidate('description') &&
      (typeof data.description !== 'string' || data.description.trim().length < 10 || data.description.trim().length > 1000)) {
    throw httpError(400, 'Description must be 10-1000 characters');
  }
  if (shouldValidate('priority') && !validPriority.includes(data.priority)) {
    throw httpError(400, 'Invalid priority');
  }
  if (shouldValidate('dueDate')) {
    const date = data.dueDate;
    const parsedDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? new Date(`${date}T00:00:00.000Z`)
      : null;
    const allowPastOnEdit = partial;
    if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date ||
        (!allowPastOnEdit && date < new Date().toISOString().slice(0, 10))) {
      throw httpError(400, 'Due date is required, valid, and cannot be in the past');
    }
  }
  if (shouldValidate('status') && has(data, 'status') && !validStatus.includes(data.status)) {
    throw httpError(400, 'Invalid status');
  }
};

module.exports = validateTaskFields;
module.exports.validStatus = validStatus;
module.exports.validPriority = validPriority;
