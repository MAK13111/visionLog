const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
require('./helpers/env');
const app = require('../app');

test('GET /api/health returns server status without x-powered-by', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.headers['x-powered-by'], undefined);
  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.message, 'Backend server is running');
  assert.ok(Date.parse(res.body.timestamp));
});

test('unknown /api endpoint returns 404 JSON', async () => {
  const res = await request(app).get('/api/does-not-exist');
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'Endpoint not found.' });
});

test('disallowed origin on state-changing request returns 403', async () => {
  const res = await request(app)
    .post('/api/auth/logout')
    .set('Origin', 'https://evil.example.test');
  assert.equal(res.status, 403);
  assert.deepEqual(res.body, { error: 'This origin is not allowed.' });
});

test('malformed JSON returns 400 and oversized JSON returns 413', async () => {
  const malformed = await request(app)
    .post('/api/auth/login')
    .set('Content-Type', 'application/json')
    .send('{bad-json');
  assert.equal(malformed.status, 400);
  assert.deepEqual(malformed.body, { error: 'Invalid request data.' });

  const huge = await request(app)
    .post('/api/auth/login')
    .send({ username: 'a', password: 'x'.repeat(50 * 1024) });
  assert.equal(huge.status, 413);
  assert.deepEqual(huge.body, { error: 'The request is too large.' });
});
