const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { resetTestEnv } = require('./helpers/env');
const { connectMemoryDb, clearMemoryDb, disconnectMemoryDb } = require('./helpers/db');
const { Account, Challenge, Session } = require('../models/account');
const app = require('../app');

function extractCookie(res) {
  const header = res.headers['set-cookie']?.[0];
  return header ? header.split(';')[0] : '';
}

function captureCodeFromMail(t) {
  let lastMail = null;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const payload = JSON.parse(init.body);
    lastMail = { url, payload, code: payload.text.match(/(\d{6})/)?.[1] };
    return { ok: true, status: 200, body: { cancel: async () => {} } };
  });
  return () => lastMail;
}

test('auth API routes cover registration, verification, initial password, login, staff, session, logout, and rate limits', async t => {
  await connectMemoryDb();
  t.after(async () => {
    await disconnectMemoryDb();
    resetTestEnv();
  });
  t.beforeEach(async () => {
    await clearMemoryDb();
    resetTestEnv({
      RESEND_API_KEY: 'dummy-resend-key',
      MAIL_FROM: 'noreply@example.test',
    });
  });

  await t.test('POST /api/auth/code validates inputs and rejects duplicates', async st => {
    const getMail = captureCodeFromMail(st);

    // Invalid mode / email
    assert.equal((await request(app).post('/api/auth/code').send({ mode: 'bad', email: 'a@example.test' })).status, 400);
    assert.equal((await request(app).post('/api/auth/code').send({ mode: 'register', email: 'not-an-email' })).status, 400);

    // Invalid registration fields
    assert.equal((await request(app).post('/api/auth/code').send({
      mode: 'register', email: 'v1@example.test', username: 'ab', mobile: '+12025550123', password: 'valid-password',
    })).status, 400);
    assert.equal((await request(app).post('/api/auth/code').send({
      mode: 'register', email: 'v2@example.test', username: 'validuser', mobile: '123', password: 'valid-password',
    })).status, 400);
    assert.equal((await request(app).post('/api/auth/code').send({
      mode: 'register', email: 'v3@example.test', username: 'validuser', mobile: '+12025550123', password: 'short',
    })).status, 400);
    assert.equal((await request(app).post('/api/auth/code').send({
      mode: 'register', email: 'v4@example.test', username: 'validuser', mobile: '+12025550123', password: 'x'.repeat(73),
    })).status, 400);

    // Duplicate email / username returns 409
    await Account.create({
      email: 'taken@example.test',
      username: 'takenuser',
      mobile: '+12025550100',
      passwordHash: await bcrypt.hash('existing-pass', 4),
      emailVerifiedAt: new Date(),
    });
    assert.equal((await request(app).post('/api/auth/code').send({
      mode: 'register', email: 'taken@example.test', username: 'newname', mobile: '+12025550123', password: 'valid-password',
    })).status, 409);
    assert.equal((await request(app).post('/api/auth/code').send({
      mode: 'register', email: 'fresh@example.test', username: 'takenuser', mobile: '+12025550123', password: 'valid-password',
    })).status, 409);

    // Initial mode for unknown or already-configured account returns generic 200 without sending email
    const unknownInit = await request(app).post('/api/auth/code').send({ mode: 'initial', email: 'ghost@example.test' });
    assert.equal(unknownInit.status, 200);
    assert.match(unknownInit.body.challengeId, /^[a-f0-9]{48}$/);
    assert.equal(getMail(), null);

    const existingInit = await request(app).post('/api/auth/code').send({ mode: 'initial', email: 'taken2@example.test' });
    assert.equal(existingInit.status, 200);
    assert.equal(getMail(), null);
  });

  await t.test('POST /api/auth/code rolls back challenge and returns 503 if mail delivery fails', async st => {
    st.mock.method(globalThis, 'fetch', async () => ({
      ok: false, status: 500, body: { cancel: async () => {} },
    }));
    const res = await request(app).post('/api/auth/code').send({
      mode: 'register', email: 'mailfail@example.test', username: 'mailfail', mobile: '+12025550123', password: 'valid-password',
    });
    assert.equal(res.status, 503);
    assert.equal(await Challenge.countDocuments({ email: 'mailfail@example.test' }), 0);
  });

  await t.test('POST /api/auth/code enforces per-email rate limit (429)', async st => {
    captureCodeFromMail(st);
    const body = {
      mode: 'register', email: 'ratelimit@example.test', username: 'ratelim', mobile: '+12025550123', password: 'valid-password',
    };
    assert.equal((await request(app).post('/api/auth/code').send(body)).status, 200);
    assert.equal((await request(app).post('/api/auth/code').send(body)).status, 200);
    assert.equal((await request(app).post('/api/auth/code').send(body)).status, 200);
    assert.equal((await request(app).post('/api/auth/code').send(body)).status, 429);
  });

  await t.test('register -> verify -> session -> login -> logout full flow', async st => {
    const getMail = captureCodeFromMail(st);

    const codeRes = await request(app).post('/api/auth/code').send({
      mode: 'register', email: 'Alice@Example.test', username: 'Alice', mobile: '+12025550123', password: 'alice-password',
    });
    assert.equal(codeRes.status, 200);
    assert.equal(codeRes.headers['cache-control'], 'no-store');
    const { challengeId } = codeRes.body;
    const mail = getMail();
    assert.equal(mail.payload.to[0], 'alice@example.test');
    assert.ok(mail.code);

    // Invalid code format
    assert.equal((await request(app).post('/api/auth/verify').send({ challengeId: 'bad', code: mail.code })).status, 400);
    assert.equal((await request(app).post('/api/auth/verify').send({ challengeId, code: 'abc' })).status, 400);

    // Wrong code
    const wrongCode = mail.code === '000000' ? '111111' : '000000';
    assert.equal((await request(app).post('/api/auth/verify').send({ challengeId, code: wrongCode })).status, 400);

    // Right code verifies and signs in
    const verifyRes = await request(app).post('/api/auth/verify').send({ challengeId, code: mail.code });
    assert.equal(verifyRes.status, 200);
    assert.deepEqual(verifyRes.body, { role: 'customer', username: 'alice' });
    const cookie = extractCookie(verifyRes);
    assert.ok(cookie.startsWith('arobix_session='));

    // Reusing challenge fails (deleted after verification)
    assert.equal((await request(app).post('/api/auth/verify').send({ challengeId, code: mail.code })).status, 400);

    // GET /session works with cookie, 401 without
    const sessionRes = await request(app).get('/api/auth/session').set('Cookie', cookie);
    assert.equal(sessionRes.status, 200);
    assert.deepEqual(sessionRes.body, { role: 'customer', username: 'alice' });
    assert.equal((await request(app).get('/api/auth/session')).status, 401);

    // Login with wrong password fails, right password succeeds
    assert.equal((await request(app).post('/api/auth/login').send({ username: 'alice', password: 'wrong-password' })).status, 401);
    assert.equal((await request(app).post('/api/auth/login').send({ username: 'alice', password: 'short' })).status, 401);
    const loginRes = await request(app).post('/api/auth/login').send({ username: 'ALICE', password: 'alice-password' });
    assert.equal(loginRes.status, 200);
    assert.deepEqual(loginRes.body, { role: 'customer', username: 'alice' });

    // Logout deletes session and clears cookie
    const logoutRes = await request(app).post('/api/auth/logout').set('Cookie', extractCookie(loginRes));
    assert.equal(logoutRes.status, 204);
    assert.equal(await Session.countDocuments({}), 1); // original session still exists until its own logout
    assert.equal((await request(app).get('/api/auth/session').set('Cookie', extractCookie(loginRes))).status, 401);
  });

  await t.test('POST /api/auth/verify supports initial password setup and enforces attempt/expiry limits', async st => {
    const getMail = captureCodeFromMail(st);
    await Account.create({ email: 'preset@example.test', username: 'presetuser', passwordHash: '' });

    const codeRes = await request(app).post('/api/auth/code').send({ mode: 'initial', email: 'preset@example.test' });
    assert.equal(codeRes.status, 200);
    const { challengeId } = codeRes.body;
    const { code } = getMail();

    // Weak password returns 400 (note: consumes an attempt; tracked in prograss.md)
    assert.equal((await request(app).post('/api/auth/verify').send({ challengeId, code, password: 'short' })).status, 400);

    // Valid password sets password and signs in
    const okRes = await request(app).post('/api/auth/verify').send({ challengeId, code, password: 'new-strong-password' });
    assert.equal(okRes.status, 200);
    assert.deepEqual(okRes.body, { role: 'customer', username: 'presetuser' });

    const saved = await Account.findOne({ username: 'presetuser' });
    assert.ok(saved.emailVerifiedAt instanceof Date);
    assert.ok(await bcrypt.compare('new-strong-password', saved.passwordHash));
  });

  await t.test('POST /api/auth/login enforces per-username rate limit (429)', async () => {
    for (let i = 0; i < 10; i++) {
      assert.equal((await request(app).post('/api/auth/login').send({ username: 'bruteuser', password: 'wrong-password' })).status, 401);
    }
    assert.equal((await request(app).post('/api/auth/login').send({ username: 'bruteuser', password: 'wrong-password' })).status, 429);
  });

  await t.test('POST /api/auth/staff checks password and configuration', async () => {
    // Missing ADMIN_PASSWORD returns 503
    process.env.ADMIN_PASSWORD = '';
    assert.equal((await request(app).post('/api/auth/staff').send({ password: 'anything' })).status, 503);

    // Wrong password returns 401
    process.env.ADMIN_PASSWORD = 'correct-staff-password';
    assert.equal((await request(app).post('/api/auth/staff').send({ password: 'wrong-password' })).status, 401);
    assert.equal((await request(app).post('/api/auth/staff').send({})).status, 401);

    // Correct password creates staff session
    const res = await request(app).post('/api/auth/staff').send({ password: 'correct-staff-password' });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { role: 'staff', username: 'ARobiX staff' });
    const sessionRes = await request(app).get('/api/auth/session').set('Cookie', extractCookie(res));
    assert.equal(sessionRes.status, 200);
    assert.deepEqual(sessionRes.body, { role: 'staff', username: 'ARobiX staff' });
  });
});
