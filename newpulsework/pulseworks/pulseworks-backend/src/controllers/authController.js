const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { randomUUID } = require('crypto');
const User = require('../models/User');
const RevokedToken = require('../models/RevokedToken');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const { getSecret, tokenLifetimeSeconds } = require('../config/jwtConfig');

const sign = (user) => jwt.sign(
  { id: user._id.toString(), role: user.role, jti: randomUUID(), iss: 'pulseworks', aud: 'pulseworks-api' },
  getSecret(),
  { algorithm: 'HS256', expiresIn: tokenLifetimeSeconds }
);

// POST /api/auth/register - password is hashed by the User model (bcrypt) before saving
exports.register = asyncHandler(async (req, res) => {
  const { fullName, email, password } = req.body;
  const user = await User.create({ fullName: fullName.trim(), email: email.trim().toLowerCase(), password, role: 'user', active: true });
  res.status(201).json({ success: true, token: sign(user), user });
});

// POST /api/auth/login - compares plain password with the stored bcrypt hash
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string') throw httpError(400, 'Email and password are required');
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) throw httpError(401, 'Invalid email or password');
  if (!user.active) throw httpError(401, 'Account is disabled');
  res.json({ success: true, token: sign(user), user });
});

exports.logout = asyncHandler(async (req, res) => {
  const fingerprint = crypto.createHash('sha256').update(req.authToken).digest('hex');
  await RevokedToken.findOneAndUpdate(
    { fingerprint },
    { fingerprint, expiresAt: new Date(req.authClaims.exp * 1000) },
    { upsert: true }
  );
  res.json({ success: true, message: 'Logged out' });
});

// GET /api/auth/me - requires a valid Bearer token
exports.me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
});
