const test = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { resetTestEnv } = require('./helpers/env');
const { connectMemoryDb, clearMemoryDb, disconnectMemoryDb } = require('./helpers/db');
const { Project } = require('../models/project');
const { cameraUrl, configured, seal, unseal, approvedStream } = require('../services/camera-credentials');
const { sendMail, staffEmails } = require('../services/mail');
const { submissionNotices, closureNotices, deliverOne, startNotifications } = require('../services/notifications');

function createFakeChild() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.killed = false;
  child.kill = () => {
    child.killed = true;
    process.nextTick(() => child.emit('close', null));
  };
  return child;
}

function loadCameraStreamWithSpawn(spawnImpl) {
  const streamPath = require.resolve('../services/camera-stream');
  const origSpawn = childProcess.spawn;
  childProcess.spawn = spawnImpl;
  delete require.cache[streamPath];
  const mod = require('../services/camera-stream');
  childProcess.spawn = origSpawn;
  return mod;
}

test('camera-credentials validates URLs, defaults ports, seals/unseals, and checks approval', t => {
  t.after(() => resetTestEnv());

  process.env.CAMERA_ENCRYPTION_KEY = 'not-a-hex-key';
  assert.equal(configured(), false);
  process.env.CAMERA_ENCRYPTION_KEY = 'ab'.repeat(32);
  assert.equal(configured(), true);

  process.env.CAMERA_ALLOWED_TARGETS = 'rtsps://camera.example:322, rtsp://cam2.example:554';

  // Default ports + credential encoding
  assert.equal(
    cameraUrl({ address: 'rtsps://camera.example/live', username: 'u ser', password: 'p@ss:word' }),
    'rtsps://u%20ser:p%40ss%3Aword@camera.example:322/live',
  );
  assert.equal(
    cameraUrl({ address: 'rtsp://cam2.example/stream', username: 'admin', password: 'secret' }),
    'rtsp://admin:secret@cam2.example:554/stream',
  );

  // Invalid inputs
  assert.throws(() => cameraUrl({ address: 'rtsp://cam2.example', username: '', password: 'pw' }), /camera address/);
  assert.throws(() => cameraUrl({ address: 'rtsp://cam2.example', username: 'u', password: '' }), /camera address/);
  assert.throws(() => cameraUrl({ address: 'rtsp://cam2.example\\evil', username: 'u', password: 'p' }), /camera address/);
  assert.throws(() => cameraUrl({ address: 'not a url', username: 'u', password: 'p' }), /camera address/);
  assert.throws(() => cameraUrl({ address: 'not-a-url', username: 'u', password: 'p' }), /valid RTSP/);
  assert.throws(() => cameraUrl({ address: 'https://cam2.example:554/live', username: 'u', password: 'p' }), /RTSP or RTSPS/);
  assert.throws(() => cameraUrl({ address: 'rtsp://user:pass@cam2.example:554/live', username: 'u', password: 'p' }), /separate credential/);
  assert.throws(() => cameraUrl({ address: 'rtsp://cam2.example:554/live#frag', username: 'u', password: 'p' }), /separate credential/);
  assert.throws(() => cameraUrl({ address: 'rtsp://evil.example:554/live', username: 'u', password: 'p' }), /approve/);

  // seal / unseal integrity
  const token = seal('proj1', 'test', { url: 'rtsps://camera.example:322/live' });
  assert.deepEqual(unseal('proj1', 'test', token), { url: 'rtsps://camera.example:322/live' });
  assert.throws(() => unseal('proj2', 'test', token));
  assert.throws(() => unseal('proj1', 'stream', token));
  assert.throws(() => unseal('proj1', 'test', token.slice(0, -2) + 'AA'));

  // approvedStream reflects dynamic allowlist changes
  assert.equal(approvedStream('rtsps://u:p@camera.example:322/live'), true);
  process.env.CAMERA_ALLOWED_TARGETS = 'rtsp://cam2.example:554';
  assert.equal(approvedStream('rtsps://u:p@camera.example:322/live'), false);
});

test('camera-stream testVideo handles ready, unreachable, unavailable, abort, and busy states', async () => {
  let nextChild;
  const cameraStream = loadCameraStreamWithSpawn(() => nextChild());

  // Ready when JPEG SOI bytes arrive
  nextChild = () => {
    const child = createFakeChild();
    process.nextTick(() => child.stdout.write(Buffer.from([0xff, 0xd8, 0xff, 0xe0])));
    return child;
  };
  assert.equal(await cameraStream.testVideo('rtsps://camera.example:322/live', new AbortController().signal), 'ready');

  // Unreachable when non-JPEG data arrives
  nextChild = () => {
    const child = createFakeChild();
    process.nextTick(() => child.stdout.write(Buffer.from('not jpeg')));
    return child;
  };
  assert.equal(await cameraStream.testVideo('rtsp://camera.example:554/live', new AbortController().signal), 'unreachable');

  // Unavailable when spawn emits error
  nextChild = () => {
    const child = createFakeChild();
    process.nextTick(() => {
      child.emit('error', new Error('ENOENT'));
      child.emit('close', null);
    });
    return child;
  };
  assert.equal(await cameraStream.testVideo('rtsp://camera.example:554/live', new AbortController().signal), 'unavailable');

  // Abort terminates running process
  nextChild = () => createFakeChild();
  const abortController = new AbortController();
  const abortedPromise = cameraStream.testVideo('rtsp://camera.example:554/live', abortController.signal);
  abortController.abort();
  assert.equal(await abortedPromise, 'unreachable');

  // Process cap returns busy when 12 are active
  const held = [];
  nextChild = () => {
    const c = createFakeChild();
    held.push(c);
    return c;
  };
  const pending = Array.from({ length: 12 }, () => cameraStream.testVideo('rtsp://camera.example:554/live', new AbortController().signal));
  assert.equal(await cameraStream.testVideo('rtsp://camera.example:554/live', new AbortController().signal), 'busy');
  held.forEach(c => c.kill());
  await Promise.all(pending);
});

test('camera-stream openVideo streams frames, handles revocation, and stops project streams', async () => {
  const children = [];
  const cameraStream = loadCameraStreamWithSpawn(() => {
    const child = createFakeChild();
    children.push(child);
    return child;
  });

  function fakeRes() {
    const res = new PassThrough();
    res.statusCode = 200;
    res.headers = {};
    res.headersSent = false;
    res.set = (obj) => { Object.assign(res.headers, obj); res.headersSent = true; return res; };
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (payload) => { res.body = payload; res.end(); return res; };
    return res;
  }

  // Successful stream and stopProjectStreams
  const res1 = fakeRes();
  const chunks = [];
  res1.on('data', chunk => chunks.push(chunk));
  cameraStream.openVideo('p1', 1, 'rtsps://camera.example:322/live', res1, async () => true);
  children[0].stdout.write(Buffer.from('frame-1'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(res1.headers['Content-Type'], 'multipart/x-mixed-replace; boundary=arobixframe');
  assert.equal(res1.headers['X-Content-Type-Options'], 'nosniff');
  assert.ok(Buffer.concat(chunks).toString().includes('frame-1'));
  cameraStream.stopProjectStreams('p1', 1);
  assert.equal(children[0].killed, true);

  // Revoked before first chunk reaches client
  const res2 = fakeRes();
  cameraStream.openVideo('p2', 1, 'rtsp://camera.example:554/live', res2, async () => false);
  children[1].stdout.write(Buffer.from('secret-frame'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(children[1].killed, true);
  assert.equal(res2.destroyed, true);

  // FFmpeg error before headers sends 502
  const res3 = fakeRes();
  cameraStream.openVideo('p3', 1, 'rtsp://camera.example:554/live', res3, async () => true);
  children[2].emit('error', new Error('failed'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(res3.statusCode, 502);
  assert.equal(res3.body.error, 'The camera feed could not be opened.');

  // Viewer cap (3 per project) returns 429 on 4th
  const held = [fakeRes(), fakeRes(), fakeRes()];
  held.forEach(r => cameraStream.openVideo('p4', 2, 'rtsp://camera.example:554/live', r, async () => true));
  const res4 = fakeRes();
  cameraStream.openVideo('p4', 2, 'rtsp://camera.example:554/live', res4, async () => true);
  assert.equal(res4.statusCode, 429);
  cameraStream.stopProjectStreams('p4', 2);
});

test('mail service validates config, sends with idempotency key, handles rejection, and dedupes staffEmails', async t => {
  t.after(() => resetTestEnv());

  process.env.STAFF_EMAILS = ' One@Example.test, two@example.test , one@example.test , ';
  assert.deepEqual(staffEmails(), ['one@example.test', 'two@example.test']);

  process.env.RESEND_API_KEY = '';
  process.env.MAIL_FROM = '';
  await assert.rejects(() => sendMail('to@example.test', 'Subj', 'Body'), /RESEND_API_KEY/);

  process.env.RESEND_API_KEY = 'dummy-key';
  process.env.MAIL_FROM = 'noreply@example.test';
  let captured;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    captured = { url, init };
    return { ok: true, status: 200, body: { cancel: async () => {} } };
  });
  await sendMail('to@example.test', 'Hello', 'World', 'idem-1');
  assert.equal(captured.url, 'https://api.resend.com/emails');
  assert.equal(captured.init.headers.Authorization, 'Bearer dummy-key');
  assert.equal(captured.init.headers['Idempotency-Key'], 'idem-1');
  assert.deepEqual(JSON.parse(captured.init.body), {
    from: 'noreply@example.test', to: ['to@example.test'], subject: 'Hello', text: 'World',
  });

  t.mock.method(globalThis, 'fetch', async () => ({
    ok: false, status: 422, body: { cancel: async () => {} },
  }));
  await assert.rejects(() => sendMail('to@example.test', 'Hello', 'World'), /rejected the message \(422\)/);
});

test('notifications queues notices and delivers or retries via outbox in memory DB', async t => {
  await connectMemoryDb();
  t.after(async () => {
    await disconnectMemoryDb();
    resetTestEnv();
  });
  t.beforeEach(clearMemoryDb);

  process.env.STAFF_EMAILS = 'staff@example.test, STAFF@example.test';
  assert.deepEqual(
    submissionNotices('id1', 'cust@example.test').map(n => n.to),
    ['cust@example.test', 'staff@example.test'],
  );
  assert.deepEqual(closureNotices('id1').map(n => n.to), ['staff@example.test']);

  // Empty queue returns false
  assert.equal(await deliverOne(), false);

  // startNotifications is a no-op without mail config
  process.env.RESEND_API_KEY = '';
  process.env.MAIL_FROM = '';
  assert.equal(startNotifications(), undefined);

  // Seed project with one due outbox notice
  const project = await Project.create({
    owner: new (require('mongoose').Types.ObjectId)(),
    customerName: 'cust',
    submissionId: '11111111-1111-4111-8111-111111111111',
    description: 'Monitor gate',
    photo: Buffer.from('0123456789abcdef'),
    photoType: 'image/jpeg',
    outbox: [{ to: 'cust@example.test', subject: 'Hi', text: 'Body' }],
  });

  // Failure triggers backoff and releases lease
  process.env.RESEND_API_KEY = 'dummy-key';
  process.env.MAIL_FROM = 'noreply@example.test';
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: false, status: 500, body: { cancel: async () => {} },
  }));
  const warnMock = t.mock.method(console, 'warn', () => {});
  assert.equal(await deliverOne(), true);
  assert.equal(warnMock.mock.callCount(), 1);
  let stored = await Project.findById(project._id).select('+outbox').lean();
  assert.equal(stored.outbox[0].attempts, 1);
  assert.equal(stored.outbox[0].lease, undefined);
  assert.ok(stored.outbox[0].nextAttemptAt.getTime() > Date.now());

  // Make eligible again and succeed
  await Project.updateOne({ _id: project._id }, { $set: { 'outbox.0.nextAttemptAt': new Date(Date.now() - 1000) } });
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, status: 200, body: { cancel: async () => {} },
  }));
  assert.equal(await deliverOne(), true);
  stored = await Project.findById(project._id).select('+outbox').lean();
  assert.ok(stored.outbox[0].sentAt instanceof Date);
  assert.equal(stored.outbox[0].lease, undefined);
  assert.equal(stored.outbox[0].nextAttemptAt, undefined);
});
