const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { resetTestEnv } = require('./helpers/env');
process.env.TRUST_PROXY_HOPS = '1';
const { connectMemoryDb, clearMemoryDb, disconnectMemoryDb } = require('./helpers/db');
const { Account, Session } = require('../models/account');
const app = require('../app');

let nextIpOctet = 1;
const postAs = (ip, path, body) => request(app).post(path).set('X-Forwarded-For', ip).send(body);

function extractCookie(res) {
  const header = res.headers['set-cookie']?.[0];
  return header ? header.split(';')[0] : '';
}

test('auth API routes cover direct register, reset username/password, login, staff, session, logout, and rate limits', async t => {
  await connectMemoryDb();
  t.after(async () => {
    await disconnectMemoryDb();
    resetTestEnv();
  });
  t.beforeEach(async () => {
    await clearMemoryDb();
    resetTestEnv();
  });

  await t.test('POST /api/auth/register validates inputs and rejects duplicates', async () => {
    assert.equal((await request(app).post('/api/auth/register').send({ email: 'not-an-email' })).status, 400);
    assert.equal((await request(app).post('/api/auth/register').send({
      email: 'v1@example.test', username: 'ab', mobile: '+12025550123', password: 'valid-password',
    })).status, 400);
    assert.equal((await request(app).post('/api/auth/register').send({
      email: 'v2@example.test', username: 'validuser', mobile: '123', password: 'valid-password',
    })).status, 400);
    assert.equal((await request(app).post('/api/auth/register').send({
      email: 'v3@example.test', username: 'validuser', mobile: '+12025550123', password: 'short',
    })).status, 400);
    assert.equal((await request(app).post('/api/auth/register').send({
      email: 'v4@example.test', username: 'validuser', mobile: '+12025550123', password: 'x'.repeat(73),
    })).status, 400);

    await Account.create({
      email: 'taken@example.test',
      username: 'takenuser',
      mobile: '+12025550100',
      passwordHash: await bcrypt.hash('existing-pass', 4),
      emailVerifiedAt: new Date(),
    });
    assert.equal((await request(app).post('/api/auth/register').send({
      email: 'taken@example.test', username: 'newname', mobile: '+12025550123', password: 'valid-password',
    })).status, 409);
    assert.equal((await request(app).post('/api/auth/register').send({
      email: 'fresh@example.test', username: 'takenuser', mobile: '+12025550123', password: 'valid-password',
    })).status, 409);
  });

  await t.test('POST /api/auth/register enforces per-email rate limit (429)', async () => {
    const body = {
      email: 'ratelimit@example.test', username: 'ratelim', mobile: '+12025550123', password: 'valid-password',
    };
    assert.equal((await request(app).post('/api/auth/register').send(body)).status, 200);
    for (let i = 0; i < 4; i++) {
      assert.equal((await request(app).post('/api/auth/register').send(body)).status, 409);
    }
    assert.equal((await request(app).post('/api/auth/register').send(body)).status, 429);
  });

  await t.test('register -> session -> login -> logout full flow without email verification', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      email: 'Alice@Example.test', username: 'Alice', mobile: '+12025550123', password: 'alice-password',
    });
    assert.equal(regRes.status, 200);
    assert.equal(regRes.headers['cache-control'], 'no-store');
    assert.deepEqual(regRes.body, { role: 'customer', username: 'alice' });
    const cookie = extractCookie(regRes);
    assert.ok(cookie.startsWith('arobix_session='));

    const stored = await Account.findOne({ email: 'alice@example.test' });
    assert.ok(stored.emailVerifiedAt instanceof Date);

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
    assert.equal(await Session.countDocuments({}), 1);
    assert.equal((await request(app).get('/api/auth/session').set('Cookie', extractCookie(loginRes))).status, 401);
  });

  await t.test('POST /api/auth/reset validates input, handles 404/409, revokes old sessions, and updates credentials', async () => {
    await Account.create({
      email: 'other@example.test',
      username: 'otheruser',
      passwordHash: await bcrypt.hash('other-password', 4),
      emailVerifiedAt: new Date(),
    });
    const regRes = await request(app).post('/api/auth/register').send({
      email: 'resetme@example.test', username: 'oldname', mobile: '+12025550123', password: 'old-password',
    });
    const oldCookie = extractCookie(regRes);

    // Validation errors
    assert.equal((await request(app).post('/api/auth/reset').send({
      email: 'bad', username: 'newname', password: 'new-password',
    })).status, 400);
    assert.equal((await request(app).post('/api/auth/reset').send({
      email: 'resetme@example.test', username: 'ab', password: 'new-password',
    })).status, 400);
    assert.equal((await request(app).post('/api/auth/reset').send({
      email: 'resetme@example.test', username: 'newname', password: 'short',
    })).status, 400);

    // Unknown email returns 404
    assert.equal((await request(app).post('/api/auth/reset').send({
      email: 'missing@example.test', username: 'newname', password: 'new-password',
    })).status, 404);

    // Username already used by another account returns 409
    assert.equal((await request(app).post('/api/auth/reset').send({
      email: 'resetme@example.test', username: 'otheruser', password: 'new-password',
    })).status, 409);

    // Valid reset updates username & password, clears old session, and signs into new session
    const resetRes = await request(app).post('/api/auth/reset').send({
      email: 'RESETME@example.test', username: 'NewName', password: 'new-strong-password',
    });
    assert.equal(resetRes.status, 200);
    assert.deepEqual(resetRes.body, { role: 'customer', username: 'newname' });
    const newCookie = extractCookie(resetRes);

    assert.equal((await request(app).get('/api/auth/session').set('Cookie', oldCookie)).status, 401);
    assert.equal((await request(app).get('/api/auth/session').set('Cookie', newCookie)).status, 200);
    assert.equal((await request(app).post('/api/auth/login').send({ username: 'oldname', password: 'old-password' })).status, 401);
    assert.equal((await request(app).post('/api/auth/login').send({ username: 'newname', password: 'new-strong-password' })).status, 200);
  });

  await t.test('POST /api/auth/reset enforces per-email rate limit (429)', async () => {
    const body = { email: 'resetlimit@example.test', username: 'validname', password: 'valid-password' };
    for (let i = 0; i < 5; i++) {
      assert.equal((await request(app).post('/api/auth/reset').send(body)).status, 404);
    }
    assert.equal((await request(app).post('/api/auth/reset').send(body)).status, 429);
  });

  await t.test('POST /api/auth/login enforces per-username rate limit (429)', async () => {
    const ip = `10.0.0.${nextIpOctet++}`;
    for (let i = 0; i < 10; i++) {
      assert.equal((await postAs(ip, '/api/auth/login', { username: 'bruteuser', password: 'wrong-password' })).status, 401);
    }
    assert.equal((await postAs(ip, '/api/auth/login', { username: 'bruteuser', password: 'wrong-password' })).status, 429);
  });

  await t.test('POST /api/auth/staff checks password and configuration', async () => {
    const ip = `10.0.0.${nextIpOctet++}`;
    process.env.ADMIN_PASSWORD = '';
    assert.equal((await postAs(ip, '/api/auth/staff', { password: 'anything' })).status, 503);

    process.env.ADMIN_PASSWORD = 'correct-staff-password';
    assert.equal((await postAs(ip, '/api/auth/staff', { password: 'wrong-password' })).status, 401);
    assert.equal((await postAs(ip, '/api/auth/staff', {})).status, 401);

    const res = await postAs(ip, '/api/auth/staff', { password: 'correct-staff-password' });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { role: 'staff', username: 'ARobiX staff' });
    const sessionRes = await request(app).get('/api/auth/session').set('Cookie', extractCookie(res));
    assert.equal(sessionRes.status, 200);
    assert.deepEqual(sessionRes.body, { role: 'staff', username: 'ARobiX staff' });
  });
});
