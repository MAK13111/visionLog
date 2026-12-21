const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createHash } = require('node:crypto');
require('./helpers/env');
const app = require('../app');
const { Session } = require('../models/account');
const { Project } = require('../models/project');
const { cameraUrl, seal, unseal } = require('../services/camera-credentials');
const { submissionNotices } = require('../services/notifications');

const id = '65a000000000000000000001';
const owner = '65a000000000000000000002';

test('customer closure revokes access and queues only staff notices', async t => {
  process.env.STAFF_EMAILS = 'staff@example.test, STAFF@example.test';
  const token = 'a'.repeat(64);
  const digest = createHash('sha256').update(token).digest('hex');
  t.mock.method(Session, 'findOne', async match => match._id === digest ? { role: 'customer', customerId: owner } : null);
  let status = 'active';
  t.mock.method(Project, 'findOne', filter => {
    assert.equal(filter.owner, owner);
    return { select: () => ({ lean: async () => ({ _id: id, camera: { status, revision: 1 } }) }) };
  });
  const update = t.mock.method(Project, 'updateOne', async (filter, change) => {
    assert.equal(filter['camera.revision'], 1);
    assert.equal(change.$unset['camera.credentials'], 1);
    assert.equal(change.$push.history.event, 'Camera access closed');
    assert.deepEqual(change.$push.outbox.$each.map(notice => notice.to), ['staff@example.test']);
    status = change.$set['camera.status'];
    return { modifiedCount: 1 };
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/projects/' + id;
  const headers = { Cookie: 'arobix_session=' + token };
  assert.equal((await fetch(base + '/camera/view', { headers })).status, 403);
  assert.equal((await fetch(base + '/stage', { method: 'PATCH', headers })).status, 403);
  assert.equal((await fetch(base + '/camera/close', { method: 'POST', headers })).status, 204);
  assert.equal((await fetch(base + '/camera/close', { method: 'POST', headers })).status, 204);
  assert.equal(update.mock.callCount(), 1);
  assert.deepEqual(submissionNotices(id, 'customer@example.test').map(notice => notice.to),
    ['customer@example.test', 'staff@example.test']);
});

test('camera credentials require an approved endpoint and a project-bound ticket', () => {
  process.env.CAMERA_ENCRYPTION_KEY = 'ab'.repeat(32);
  process.env.CAMERA_ALLOWED_TARGETS = 'rtsps://camera.example:322';
  const fields = { username: 'monitor', password: 'p@ss' };
  assert.throws(() => cameraUrl({ ...fields, address: 'rtsp://camera.example/live' }), /approve/);
  const url = cameraUrl({ ...fields, address: 'rtsps://camera.example/live' });
  assert.equal(url, 'rtsps://monitor:p%40ss@camera.example:322/live');
  const ticket = seal(id, 'test', { url });
  assert.deepEqual(unseal(id, 'test', ticket), { url });
  assert.throws(() => unseal(owner, 'test', ticket));
  assert.throws(() => unseal(id, 'stream', ticket));
});
