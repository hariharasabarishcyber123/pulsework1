const assert = require('node:assert/strict');
const test = require('node:test');
const protectCookieCsrf = require('../src/middleware/cookieCsrfProtection');

const request = ({ method = 'POST', origin, cookie = 'pw_token=token', authorization } = {}) => ({
  method,
  headers: authorization ? { authorization } : {},
  cookies: cookie ? { pw_token: cookie.split('=')[1] } : {},
  get: (name) => name === 'origin' ? origin : undefined,
});

const run = (req) => new Promise((resolve) => {
  protectCookieCsrf(req, {}, (error) => resolve(error));
});

test('cookie-authenticated mutation requests require an allowed browser origin', async () => {
  const missing = await run(request());
  const allowed = await run(request({ origin: 'http://localhost:5173' }));
  const blocked = await run(request({ origin: 'https://attacker.example' }));

  assert.equal(missing.status, 403);
  assert.equal(allowed, undefined);
  assert.equal(blocked.status, 403);
});

test('safe requests and bearer-authenticated requests do not rely on ambient cookies', async () => {
  const safe = await run(request({ method: 'GET' }));
  const bearer = await run(request({ authorization: 'Bearer supplied-token' }));

  assert.equal(safe, undefined);
  assert.equal(bearer, undefined);
});
