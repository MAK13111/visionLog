const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const bcrypt = require('bcryptjs');
const { resetTestEnv } = require('./helpers/env');
const app = require('../app');
const { Account, Session } = require('../models/account');

test('direct registration signs customers in immediately and legacy local accounts stay dev-only', async t => {
  const prevArgvLen = process.argv.length;
  t.after(() => {
    process.argv.length = prevArgvLen;
    resetTestEnv();
  });
  process.argv.push('--local-registration');
  process.env.NODE_ENV = 'development';
  process.env.REQUIRE_EMAIL_VERIFICATION = 'false';

  let account;
  const sessions = new Map();
  t.mock.method(Account, 'findOne', async () => account);
  t.mock.method(Account, 'exists', async () => Boolean(account));
  t.mock.method(Account, 'create', async fields => (account = { ...fields, _id: '65a000000000000000000001' }));
  t.mock.method(Session, 'create', async record => sessions.set(record._id, record));
  t.mock.method(Session, 'findOne', async query => sessions.get(query._id));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const root = 'http://127.0.0.1:' + server.address().port + '/api/auth';
  const post = (path, body) => fetch(root + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });

  const password = 'a-local-password';
  const response = await post('/register', {
    email: 'direct@example.test', mobile: '+12025550123', username: 'direct', password,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { role: 'customer', username: 'direct' });
  assert.ok(account.emailVerifiedAt instanceof Date);
  const cookie = response.headers.get('set-cookie').split(';')[0];
  assert.equal((await fetch(root + '/session', { headers: { Cookie: cookie } })).status, 200);
  assert.equal((await post('/login', { username: 'direct', password })).status, 200);

  // Legacy unverified localRegistration account stays restricted to development without required verification.
  account = {
    _id: '65a000000000000000000002',
    username: 'legacy',
    passwordHash: await bcrypt.hash(password, 4),
    localRegistration: true,
  };
  assert.equal((await post('/login', { username: 'legacy', password })).status, 200);
  process.env.REQUIRE_EMAIL_VERIFICATION = 'true';
  assert.equal((await post('/login', { username: 'legacy', password })).status, 401);
  process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
  process.env.NODE_ENV = 'production';
  assert.equal((await post('/login', { username: 'legacy', password })).status, 401);
});
