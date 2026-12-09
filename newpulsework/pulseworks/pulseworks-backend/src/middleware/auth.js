// Task 12 & 16 - JWT authentication middleware (Bearer header or HttpOnly cookie)
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const RevokedToken = require('../models/RevokedToken');
const asyncHandler = require('./asyncHandler');
const httpError = require('../utils/httpError');
const { getSecret, tokenLifetimeSeconds } = require('../config/jwtConfig');

const VALID_ROLES = ['admin', 'manager', 'employee', 'user'];
const COOKIE_NAME = 'pw_token';

const parseCookieHeader = (cookieHeader = '') => {
  const cookies = {};
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  }
  return cookies;
};

const extractToken = (req) => {
  const header = req.headers?.authorization || '';
  const match = /^Bearer\s+([^\s]+)$/i.exec(header);
  if (match) return match[1];
  if (req.cookies?.[COOKIE_NAME]) return req.cookies[COOKIE_NAME];
  if (req.headers?.cookie) return parseCookieHeader(req.headers.cookie)[COOKIE_NAME] || null;
  return null;
};

const verifyTokenAndLoadUser = async (token) => {
  if (!token) throw httpError(401, 'Not authorized: provide a Bearer access token');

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
      !VALID_ROLES.includes(decoded.role)) {
    throw httpError(401, 'Invalid token');
  }

  const fingerprint = crypto.createHash('sha256').update(token).digest('hex');
  if (await RevokedToken.exists({ fingerprint })) throw httpError(401, 'Token has been revoked');

  const user = await User.findById(decoded.id);
  if (!user) throw httpError(401, 'The user belonging to this token no longer exists');
  if (user.approvalStatus && user.approvalStatus !== 'approved') {
    throw httpError(401, 'Account approval is required');
  }
  if (!user.active) throw httpError(401, 'Account is disabled');
  if (user.role !== decoded.role) throw httpError(401, 'Token role is no longer valid');

  return { user, decoded, token };
};

// Verifies Bearer token or HttpOnly cookie and attaches user to req.user
exports.protect = asyncHandler(async (req, _res, next) => {
  const rawToken = extractToken(req);
  const { user, decoded, token } = await verifyTokenAndLoadUser(rawToken);
  req.authToken = token;
  req.authClaims = decoded;
  req.user = user;
  next();
});

// Role guard, e.g. authorize('admin', 'manager')
exports.authorize = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(httpError(403, 'Forbidden: insufficient permissions'));

exports.COOKIE_NAME = COOKIE_NAME;
exports.VALID_ROLES = VALID_ROLES;
exports.parseCookieHeader = parseCookieHeader;
exports.verifyTokenAndLoadUser = verifyTokenAndLoadUser;
