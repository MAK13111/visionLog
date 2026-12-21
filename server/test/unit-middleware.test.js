const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const mongoose = require('mongoose');
const { resetTestEnv } = require('./helpers/env');
const { connectMemoryDb, clearMemoryDb, disconnectMemoryDb } = require('./helpers/db');
const { Session } = require('../models/account');
const { startSession, endSession, requireSession, localRegistrationEnabled } = require('../middleware/session');
const { customerOnly, staffOnly, projectScope, validateProjectId } = require('../middleware/project-access');

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    cookies: {},
    clearedCookies: [],
    body: null,
    set(key, value) { this.headers[key] = value; return this; },
    cookie(name, value, options) { this.cookies[name] = { value, options }; return this; },
    clearCookie(name, options) { this.clearedCookies.push({ name, options }); return this; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

test('project-access middleware enforces roles, scoping, and ObjectId validation', () => {
  const customerId = new mongoose.Types.ObjectId();

  // customerOnly
  let nextCalled = false;
  let res = mockRes();
  customerOnly({ identity: { role: 'customer' } }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);

  nextCalled = false;
  res = mockRes();
  customerOnly({ identity: { role: 'staff' } }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.error, 'Customer access is required.');

  // staffOnly
  nextCalled = false;
  res = mockRes();
  staffOnly({ identity: { role: 'staff' } }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);

  nextCalled = false;
  res = mockRes();
  staffOnly({ identity: { role: 'customer' } }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.error, 'Staff access is required.');

  // projectScope
  assert.deepEqual(projectScope({ identity: { role: 'staff' } }), {});
  assert.deepEqual(projectScope({ identity: { role: 'customer', customerId } }), { owner: customerId });

  // validateProjectId
  const req = { params: {} };
  nextCalled = false;
  res = mockRes();
  validateProjectId(req, res, () => { nextCalled = true; }, '65A000000000000000000001');
  assert.equal(nextCalled, true);
  assert.equal(req.params.id, '65a000000000000000000001');

  nextCalled = false;
  res = mockRes();
  validateProjectId({ params: {} }, res, () => { nextCalled = true; }, 'not-an-id');
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.error, 'Project not found.');
});

test('localRegistrationEnabled requires non-production, unrequired verification, and CLI flag', t => {
  const prevLen = process.argv.length;
  t.after(() => {
    process.argv.length = prevLen;
    resetTestEnv();
  });

  process.env.NODE_ENV = 'development';
  process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
  assert.equal(localRegistrationEnabled(), false);

  process.argv.push('--local-registration');
  assert.equal(localRegistrationEnabled(), true);

  process.env.REQUIRE_EMAIL_VERIFICATION = 'true';
  assert.equal(localRegistrationEnabled(), false);

  process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
  process.env.NODE_ENV = 'production';
  assert.equal(localRegistrationEnabled(), false);
});

test('session lifecycle creates, rotates, validates, expires, and clears sessions in memory DB', async t => {
  await connectMemoryDb();
  t.after(async () => {
    await disconnectMemoryDb();
    resetTestEnv();
  });
  t.beforeEach(clearMemoryDb);

  // startSession creates a hashed session and sets cookie
  const res1 = mockRes();
  await startSession({ headers: {} }, res1, { role: 'staff', username: 'ARobiX staff' });
  const token1 = res1.cookies.arobix_session.value;
  assert.match(token1, /^[a-f0-9]{64}$/);
  assert.equal(res1.cookies.arobix_session.options.httpOnly, true);
  assert.equal(res1.cookies.arobix_session.options.sameSite, 'strict');
  const key1 = createHash('sha256').update(token1).digest('hex');
  assert.ok(await Session.findById(key1));

  // Starting a new session deletes the previous one
  const res2 = mockRes();
  await startSession({ headers: { cookie: `other=1; arobix_session=${token1}` } }, res2, { role: 'staff', username: 'ARobiX staff' });
  const token2 = res2.cookies.arobix_session.value;
  assert.notEqual(token2, token1);
  assert.equal(await Session.findById(key1), null);

  // requireSession succeeds with valid cookie and disables caching
  const reqValid = { headers: { cookie: `arobix_session=${token2}` } };
  const resValid = mockRes();
  let nextCalled = false;
  await requireSession(reqValid, resValid, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(reqValid.identity.role, 'staff');
  assert.equal(resValid.headers['Cache-Control'], 'no-store');

  // requireSession rejects malformed token, missing cookie, and expired session
  for (const cookie of ['', 'arobix_session=short', 'arobix_session=' + 'z'.repeat(64)]) {
    const r = mockRes();
    let called = false;
    await requireSession({ headers: { cookie } }, r, () => { called = true; });
    assert.equal(called, false);
    assert.equal(r.statusCode, 401);
  }

  const expiredToken = 'b'.repeat(64);
  await Session.create({
    _id: createHash('sha256').update(expiredToken).digest('hex'),
    role: 'staff',
    username: 'expired',
    expiresAt: new Date(Date.now() - 1000),
  });
  const resExpired = mockRes();
  let expiredCalled = false;
  await requireSession({ headers: { cookie: `arobix_session=${expiredToken}` } }, resExpired, () => { expiredCalled = true; });
  assert.equal(expiredCalled, false);
  assert.equal(resExpired.statusCode, 401);

  // endSession removes record and clears cookie
  const resLogout = mockRes();
  await endSession({ headers: { cookie: `arobix_session=${token2}` } }, resLogout);
  assert.equal(await Session.countDocuments({ _id: createHash('sha256').update(token2).digest('hex') }), 0);
  assert.equal(resLogout.clearedCookies[0].name, 'arobix_session');
});
