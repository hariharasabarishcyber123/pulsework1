const { COOKIE_NAME } = require('./auth');
const corsConfig = require('../config/corsConfig');
const httpError = require('../utils/httpError');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

module.exports = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method) || req.headers.authorization) return next();

  const cookieToken = req.cookies?.[COOKIE_NAME];
  if (!cookieToken) return next();

  const origin = req.get('origin');
  if (!origin) return next(httpError(403, 'Origin header is required for cookie-authenticated requests'));
  corsConfig.origin(origin, (error) => {
    if (error) return next(httpError(403, 'Request origin is not allowed'));
    next();
  });
};
