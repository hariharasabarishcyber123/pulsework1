const logger = require('../config/logger');

module.exports = (err, req, res, _next) => {
  let status = err.status || 500;
  let message = err.message || 'Server error';
  let errors;

  if (err.name === 'ZodError') {
    status = 400;
    errors = Object.fromEntries((err.issues || []).map((issue) => [issue.path.join('.') || 'field', issue.message]));
    message = 'Validation failed';
  } else if (err.name === 'ValidationError') {
    status = 400;
    errors = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message]));
    message = 'Validation failed';
  } else if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    message = `Duplicate value: ${field} already exists`;
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}`;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON body';
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    status = 401;
    message = 'Invalid or expired token';
  }
  if (status === 500 && process.env.NODE_ENV === 'production') message = 'Internal server error';
  const logDetails = { method: req.method, path: req.path, status };
  if (status >= 500) {
    logger.error(`API error: ${err.message || 'Server error'}`, { ...logDetails, stack: err.stack });
  } else {
    logger.warn(`API error: ${message}`, logDetails);
  }
  res.status(status).json({ success: false, message, ...(errors && { errors }) });
};
