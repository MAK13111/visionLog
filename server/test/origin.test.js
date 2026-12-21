const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
require('./helpers/env');

process.env.CLIENT_ORIGINS = 'https://portal.example.test';
process.env.TRUST_PROXY_HOPS = '';
const app = require('../app');

test('sign-in requests use the same origin or an explicitly allowed origin', async t => {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));

  const site = 'http://127.0.0.1:' + server.address().port;
  const url = site + '/api/auth/login';
  const login = origin => fetch(url, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'local', password: '' }),
  });

  // Logout reaches auth without requiring a database or a valid account.
  for (const origin of [site, 'https://portal.example.test']) {
    const result = await fetch(site + '/api/auth/logout', { method: 'POST', headers: { Origin: origin } });
    assert.equal(result.status, 204);
    assert.equal(result.headers.get('access-control-allow-origin'), origin);
    assert.equal(result.headers.get('access-control-allow-credentials'), 'true');
  }
  const result = await login('https://unapproved.example.test');
  assert.equal(result.status, 403);
  assert.equal(result.headers.get('access-control-allow-origin'), null);
  assert.equal((await result.json()).error, 'This origin is not allowed.');
});
