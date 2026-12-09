const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { randomUUID } = require('crypto');
const User = require('../models/User');
const RevokedToken = require('../models/RevokedToken');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const { getSecret, tokenLifetimeSeconds } = require('../config/jwtConfig');
const { COOKIE_NAME } = require('../middleware/auth');
const { disconnectUserSockets } = require('../socket');
const { emitActivitySafe } = require('../utils/safeActivity');

const sign = (user) => jwt.sign(
  { id: user._id.toString(), role: user.role, jti: randomUUID(), iss: 'pulseworks', aud: 'pulseworks-api' },
  getSecret(),
  { algorithm: 'HS256', expiresIn: tokenLifetimeSeconds }
);

const cookieOptions = () => {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: tokenLifetimeSeconds * 1000,
  };
};

// POST /api/auth/register - password is hashed by the User model (bcrypt) before saving
exports.register = asyncHandler(async (req, res) => {
  const { fullName, email, password } = req.body;
  const user = await User.create({
    fullName: fullName.trim(),
    email: email.trim().toLowerCase(),
    password,
    role: 'employee',
    active: false,
    approvalStatus: 'pending',
  });
  await emitActivitySafe({
    type: 'admin:signup_requested',
    entityType: 'user',
    entityId: user._id,
    notificationType: 'admin',
    title: 'New Account Requires Approval',
    message: `${user.fullName} (${user.email}) requested an account.`,
    performedBy: user._id,
    targetUser: user._id,
    includeOtherAdmins: true,
  });
  res.status(201).json({
    success: true,
    message: 'Your account request was sent to the administrators. You can log in after it is approved.',
  });
});

// POST /api/auth/login - compares plain password with the stored bcrypt hash
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string') throw httpError(400, 'Email and password are required');
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) throw httpError(401, 'Invalid email or password');
  if (user.approvalStatus === 'pending') throw httpError(403, 'Your account is pending admin approval.');
  if (user.approvalStatus === 'rejected') throw httpError(403, 'Your account request was not approved.');
  if (!user.active) throw httpError(401, 'Account is disabled');
  const token = sign(user);
  res.cookie(COOKIE_NAME, token, cookieOptions());
  res.json({ success: true, token, user });
});

exports.logout = asyncHandler(async (req, res) => {
  const fingerprint = crypto.createHash('sha256').update(req.authToken).digest('hex');
  await RevokedToken.findOneAndUpdate(
    { fingerprint },
    { fingerprint, expiresAt: new Date(req.authClaims.exp * 1000) },
    { upsert: true }
  );
  await disconnectUserSockets(req.user._id);
  res.clearCookie(COOKIE_NAME, { ...cookieOptions(), maxAge: undefined });
  res.json({ success: true, message: 'Logged out' });
});

// GET /api/auth/me - requires a valid Bearer token or HttpOnly cookie
exports.me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
});
