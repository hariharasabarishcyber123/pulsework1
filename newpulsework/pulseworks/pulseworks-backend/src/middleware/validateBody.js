const httpError = require('../utils/httpError');

module.exports = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const errors = result.error.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`);
    return next(httpError(400, errors.join('; ')));
  }
  req.body = result.data;
  next();
};
