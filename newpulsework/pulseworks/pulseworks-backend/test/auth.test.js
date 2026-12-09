const assert = require('node:assert/strict');
const { test, beforeEach, afterEach } = require('node:test');
const jwt = require('jsonwebtoken');
const User = require('../src/models/User');
const RevokedToken = require('../src/models/RevokedToken');
const { protect, authorize } = require('../src/middleware/auth');
const { registerSchema } = require('../src/validators/authSchemas');

const originalSecret = process.env.JWT_SECRET;
const originalFindById = User.findById;
const originalRevokedExists = RevokedToken.exists;
const secret = 'test-secret-with-more-than-32-bytes-long';
let account;
let revoked;

beforeEach(() => {
  process.env.JWT_SECRET = secret;
  account = { _id: 'user-id', role: 'user', active: true };
  revoked = false;
  User.findById = async (id) => id === account._id ? account : null;
  RevokedToken.exists = async () => revoked;
});

afterEach(() => {
  User.findById = originalFindById;
  RevokedToken.exists = originalRevokedExists;
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});

test('registration normalizes email and rejects client-selected roles', () => {
  const valid = registerSchema.safeParse({
    fullName: 'Sample User',
    email: '  SAMPLE@EXAMPLE.COM ',
    password: 'StrongPass1!',
  });
  const roleEscalation = registerSchema.safeParse({
    fullName: 'Sample User',
    email: 'sample@example.com',
    password: 'StrongPass1!',
    role: 'admin',
  });

  assert.equal(valid.success, true);
  assert.equal(valid.data.email, 'sample@example.com');
  assert.equal(roleEscalation.success, false);
});

const tokenFor = (claims = {}, options = { expiresIn: '1m' }) => jwt.sign(
  {
    id: account._id,
    role: account.role,
    jti: 'unique-token-id',
    iss: 'pulseworks',
    aud: 'pulseworks-api',
    ...claims,
  },
  secret,
  { algorithm: 'HS256', ...options }
);

const callProtect = (authorization) => {
  const req = { headers: authorization ? { authorization } : {} };
  return new Promise((resolve) => protect(req, {}, (error) => resolve({ error, req })));
};

test('rejects missing and malformed bearer tokens', async () => {
  const missing = await callProtect();
  const malformed = await callProtect('Basic abc');

  assert.equal(missing.error.status, 401);
  assert.equal(malformed.error.status, 401);
});

test('rejects JWTs without required issue and expiry claims', async () => {
  const token = tokenFor({}, { noTimestamp: true });
  const { error } = await callProtect(`Bearer ${token}`);

  assert.equal(error.status, 401);
});

test('rejects expired and revoked JWTs', async () => {
  const expiredToken = tokenFor({}, { expiresIn: -1 });
  const expired = await callProtect(`Bearer ${expiredToken}`);
  const validToken = tokenFor();
  revoked = true;
  const revokedResult = await callProtect(`Bearer ${validToken}`);

  assert.equal(expired.error.status, 401);
  assert.equal(revokedResult.error.status, 401);
});

test('rejects tokens whose lifetime exceeds the access-token policy', async () => {
  const token = tokenFor({}, { expiresIn: '16m' });
  const { error } = await callProtect(`Bearer ${token}`);

  assert.equal(error.status, 401);
});

test('rejects inactive accounts and tokens with stale roles', async () => {
  const token = tokenFor();
  account.active = false;
  const inactive = await callProtect(`Bearer ${token}`);

  account.active = true;
  account.approvalStatus = 'pending';
  const pendingApproval = await callProtect(`Bearer ${token}`);

  account.approvalStatus = 'approved';
  account.role = 'admin';
  const staleRole = await callProtect(`Bearer ${token}`);

  assert.equal(inactive.error.status, 401);
  assert.equal(pendingApproval.error.status, 401);
  assert.equal(staleRole.error.status, 401);
});

test('attaches the active account and verified claims to the request', async () => {
  const token = tokenFor();
  const { error, req } = await callProtect(`Bearer ${token}`);

  assert.equal(error, undefined);
  assert.equal(req.user, account);
  assert.equal(req.authToken, token);
  assert.equal(req.authClaims.jti, 'unique-token-id');
});

test('authorization guard allows only the configured role', async () => {
  const guard = authorize('admin');
  const denied = await new Promise((resolve) => guard({ user: { role: 'user' } }, {}, resolve));
  const allowed = await new Promise((resolve) => guard({ user: { role: 'admin' } }, {}, resolve));

  assert.equal(denied.status, 403);
  assert.equal(allowed, undefined);
});

