// Task 12 - JWT authentication middleware
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const RevokedToken = require('../models/RevokedToken');
const asyncHandler = require('./asyncHandler');
const httpError = require('../utils/httpError');
const { getSecret, tokenLifetimeSeconds } = require('../config/jwtConfig');

// Verifies "Authorization: Bearer <token>" and attaches the user to req.user
exports.protect = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+([^\s]+)$/i.exec(header);
  if (!match) throw httpError(401, 'Not authorized: provide a Bearer access token');
  const token = match[1];

  let decoded;
  try {
    decoded = jwt.verify(token, getSecret(), { algorithms: ['HS256'], issuer: 'pulseworks', audience: 'pulseworks-api' });
  } catch (err) {
    throw httpError(401, err.name === 'TokenExpiredError' ? 'Token expired, please login again' : 'Invalid token');
  }

  const now = Math.floor(Date.now() / 1000);
  const validTimes = Number.isSafeInteger(decoded.iat) &&
    Number.isSafeInteger(decoded.exp) &&
    decoded.iat <= now &&
    decoded.exp > now &&
    decoded.exp > decoded.iat &&
    decoded.exp - decoded.iat <= tokenLifetimeSeconds;
  if (!decoded.id || typeof decoded.jti !== 'string' || !decoded.jti || !validTimes ||
      !['user', 'admin'].includes(decoded.role)) {
    throw httpError(401, 'Invalid token');
  }
  const fingerprint = crypto.createHash('sha256').update(token).digest('hex');
  if (await RevokedToken.exists({ fingerprint })) throw httpError(401, 'Token has been revoked');
  const user = await User.findById(decoded.id);
  if (!user) throw httpError(401, 'The user belonging to this token no longer exists');
  if (!user.active) throw httpError(401, 'Account is disabled');
  if (user.role !== decoded.role) throw httpError(401, 'Token role is no longer valid');
  req.authToken = token;
  req.authClaims = decoded;
  req.user = user;
  next();
});

// Role guard, e.g. authorize('admin', 'manager')
exports.authorize = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(httpError(403, 'Forbidden: insufficient permissions'));
