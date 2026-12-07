const httpError = require('../utils/httpError');
module.exports = (req, _res, next) => {
  if (!/^[a-f\d]{24}$/i.test(String(req.params.id))) return next(httpError(400, 'Invalid ID format'));
  next();
};
