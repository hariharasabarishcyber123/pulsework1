const mongoose = require('mongoose');
const httpError = require('../utils/httpError');
module.exports = (_req, _res, next) =>
  mongoose.connection.readyState === 1 ? next() : next(httpError(503, 'Database not connected'));
