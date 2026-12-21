const test = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { resetTestEnv } = require('./helpers/env');
const { connectMemoryDb, clearMemoryDb, disconnectMemoryDb } = require('./helpers/db');
const { JPEG_BUFFER } = require('./helpers/media');
const { Account } = require('../models/account');
const { Project } = require('../models/project');
const { seal } = require('../services/camera-credentials');

let spawnHandler = () => {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.kill = () => process.nextTick(() => child.emit('close', null));
  process.nextTick(() => child.stdout.write(Buffer.from([0xff, 0xd8, 0xff, 0xe0])));
  return child;
};

// Patch spawn before camera-stream.js destructures it on load.
const origSpawn = childProcess.spawn;
childProcess.spawn = (...args) => spawnHandler(...args);
require('./helpers/env');
const app = require('../app');
childProcess.spawn = origSpawn;

function cookieOf(res) {
  return res.headers['set-cookie'][0].split(';')[0];
}

async function setupCustomerAndProject(username = 'camuser', email = 'camuser@example.test', status = 'unshared') {
  const password = 'camera-user-password';
  const account = await Account.create({
    email, username, mobile: '+12025550123',
    passwordHash: await bcrypt.hash(password, 4),
    emailVerifiedAt: new Date(),
  });
  const loginRes = await request(app).post('/api/auth/login').send({ username, password });
  const project = await Project.create({
    owner: account._id,
    customerName: username,
    submissionId: randomUUID(),
    description: 'Camera test project',
    photo: JPEG_BUFFER,
    photoType: 'image/jpeg',
    camera: { status, revision: 0 },
  });
  return { account, cookie: cookieOf(loginRes), project };
}

async function loginStaff() {
  const res = await request(app).post('/api/auth/staff').send({ password: process.env.ADMIN_PASSWORD });
  return cookieOf(res);
}

test('camera API routes cover test, share, close, and staff view with authorization and error cases', async t => {
  await connectMemoryDb();
  t.after(async () => {
    await disconnectMemoryDb();
    resetTestEnv();
  });
  t.beforeEach(async () => {
    await clearMemoryDb();
    resetTestEnv({
      CAMERA_ENCRYPTION_KEY: 'ab'.repeat(32),
      CAMERA_ALLOWED_TARGETS: 'rtsps://camera.example:322',
      STAFF_EMAILS: 'staff@example.test',
    });
    spawnHandler = () => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.kill = () => process.nextTick(() => child.emit('close', null));
      process.nextTick(() => child.stdout.write(Buffer.from([0xff, 0xd8, 0xff, 0xe0])));
      return child;
    };
  });

  await t.test('unauthenticated and wrong-role requests are rejected', async () => {
    const { cookie, project } = await setupCustomerAndProject();
    const staffCookie = await loginStaff();
    const base = `/api/projects/${project._id}/camera`;

    assert.equal((await request(app).post(`${base}/test`).send({})).status, 401);
    assert.equal((await request(app).post(`${base}/share`).send({})).status, 401);
    assert.equal((await request(app).post(`${base}/close`).send({})).status, 401);
    assert.equal((await request(app).get(`${base}/view`)).status, 401);

    assert.equal((await request(app).post(`${base}/test`).set('Cookie', staffCookie).send({})).status, 403);
    assert.equal((await request(app).post(`${base}/share`).set('Cookie', staffCookie).send({})).status, 403);
    assert.equal((await request(app).post(`${base}/close`).set('Cookie', staffCookie).send({})).status, 403);
    assert.equal((await request(app).get(`${base}/view`).set('Cookie', cookie)).status, 403);
  });

  await t.test('POST /test handles unconfigured (503), missing (404), active (409), invalid URL (400), unavailable (503), unreachable (422)', async () => {
    const { cookie, project } = await setupCustomerAndProject();
    const other = await setupCustomerAndProject('othercam', 'othercam@example.test');
    const base = `/api/projects/${project._id}/camera`;
    const validBody = { address: 'rtsps://camera.example/live', username: 'cam', password: 'secret' };

    // Unconfigured key
    process.env.CAMERA_ENCRYPTION_KEY = '';
    assert.equal((await request(app).post(`${base}/test`).set('Cookie', cookie).send(validBody)).status, 503);
    process.env.CAMERA_ENCRYPTION_KEY = 'ab'.repeat(32);

    // Other customer cannot test
    assert.equal((await request(app).post(`${base}/test`).set('Cookie', other.cookie).send(validBody)).status, 404);
    assert.equal((await request(app).post(`/api/projects/${new mongoose.Types.ObjectId()}/camera/test`).set('Cookie', cookie).send(validBody)).status, 404);

    // Unapproved endpoint
    assert.equal((await request(app).post(`${base}/test`).set('Cookie', cookie).send({
      ...validBody, address: 'rtsp://evil.example/live',
    })).status, 400);

    // FFmpeg unavailable
    spawnHandler = () => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.kill = () => {};
      process.nextTick(() => {
        child.emit('error', new Error('ENOENT'));
        child.emit('close', null);
      });
      return child;
    };
    assert.equal((await request(app).post(`${base}/test`).set('Cookie', cookie).send(validBody)).status, 503);

    // Camera returns no valid JPEG frame
    spawnHandler = () => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.kill = () => process.nextTick(() => child.emit('close', null));
      process.nextTick(() => child.stdout.write(Buffer.from('bad')));
      return child;
    };
    assert.equal((await request(app).post(`${base}/test`).set('Cookie', cookie).send(validBody)).status, 422);

    // Already active project returns 409
    await Project.updateOne({ _id: project._id }, { $set: { 'camera.status': 'active' } });
    assert.equal((await request(app).post(`${base}/test`).set('Cookie', cookie).send(validBody)).status, 409);
  });

  await t.test('POST /test -> POST /share -> GET /view -> POST /close full lifecycle', async () => {
    const { account, cookie, project } = await setupCustomerAndProject();
    const staffCookie = await loginStaff();
    const base = `/api/projects/${project._id}/camera`;
    const creds = { address: 'rtsps://camera.example/live', username: 'cam', password: 'secret' };

    // Test succeeds and returns sealed ticket
    const testRes = await request(app).post(`${base}/test`).set('Cookie', cookie).send(creds);
    assert.equal(testRes.status, 200);
    const { ticket } = testRes.body;
    assert.ok(ticket);

    // Share validation errors
    assert.equal((await request(app).post(`${base}/share`).set('Cookie', cookie).send({ consent: false, ticket })).status, 400);
    assert.equal((await request(app).post(`${base}/share`).set('Cookie', cookie).send({ consent: true, ticket: 'tampered' })).status, 400);
    const wrongOwnerTicket = seal(String(project._id), 'test', {
      url: 'rtsps://cam:secret@camera.example:322/live',
      revision: 0,
      owner: String(new mongoose.Types.ObjectId()),
      expires: Date.now() + 60000,
    });
    assert.equal((await request(app).post(`${base}/share`).set('Cookie', cookie).send({ consent: true, ticket: wrongOwnerTicket })).status, 400);
    const expiredTicket = seal(String(project._id), 'test', {
      url: 'rtsps://cam:secret@camera.example:322/live',
      revision: 0,
      owner: String(account._id),
      expires: Date.now() - 1000,
    });
    assert.equal((await request(app).post(`${base}/share`).set('Cookie', cookie).send({ consent: true, ticket: expiredTicket })).status, 400);

    // Unshared camera view returns 404
    assert.equal((await request(app).get(`${base}/view`).set('Cookie', staffCookie)).status, 404);

    // Share succeeds (204) and persists encrypted credentials
    const shareRes = await request(app).post(`${base}/share`).set('Cookie', cookie).send({ consent: true, ticket });
    assert.equal(shareRes.status, 204);
    const shared = await Project.findById(project._id).select('+camera.credentials').lean();
    assert.equal(shared.camera.status, 'active');
    assert.equal(shared.camera.revision, 1);
    assert.ok(shared.camera.credentials);

    // Reusing ticket conflicts (409)
    assert.equal((await request(app).post(`${base}/share`).set('Cookie', cookie).send({ consent: true, ticket })).status, 409);

    // Staff can view live MJPEG stream
    spawnHandler = () => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.kill = () => process.nextTick(() => child.emit('close', null));
      process.nextTick(() => {
        child.stdout.write(Buffer.from('--arobixframe\r\nContent-Type: image/jpeg\r\n\r\njpegdata\r\n--arobixframe--\r\n'));
        child.stdout.end();
      });
      return child;
    };
    const viewRes = await request(app)
      .get(`${base}/view`)
      .set('Cookie', staffCookie)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    assert.equal(viewRes.status, 200);
    assert.match(viewRes.headers['content-type'], /^multipart\/x-mixed-replace; boundary=arobixframe/);
    assert.equal(viewRes.headers['cache-control'], 'no-store');
    assert.equal(viewRes.headers['x-content-type-options'], 'nosniff');

    // Close revokes access, clears credentials, queues staff-only email, and is idempotent
    assert.equal((await request(app).post(`${base}/close`).set('Cookie', cookie)).status, 204);
    const closed = await Project.findById(project._id).select('+camera.credentials +outbox').lean();
    assert.equal(closed.camera.status, 'closed');
    assert.equal(closed.camera.credentials, undefined);
    assert.deepEqual(closed.outbox.map(n => n.to), ['staff@example.test']);
    assert.equal((await request(app).post(`${base}/close`).set('Cookie', cookie)).status, 204);

    // Staff view now returns 404
    assert.equal((await request(app).get(`${base}/view`).set('Cookie', staffCookie)).status, 404);
  });

  await t.test('GET /view returns 503 when key unconfigured or endpoint no longer approved', async () => {
    const { project } = await setupCustomerAndProject();
    const staffCookie = await loginStaff();
    const base = `/api/projects/${project._id}/camera`;
    await Project.updateOne({ _id: project._id }, {
      $set: {
        'camera.status': 'active',
        'camera.revision': 1,
        'camera.credentials': seal(String(project._id), 'stream', { url: 'rtsps://u:p@camera.example:322/live' }),
      },
    });

    process.env.CAMERA_ENCRYPTION_KEY = '';
    assert.equal((await request(app).get(`${base}/view`).set('Cookie', staffCookie)).status, 503);
    process.env.CAMERA_ENCRYPTION_KEY = 'ab'.repeat(32);

    process.env.CAMERA_ALLOWED_TARGETS = 'rtsp://other.example:554';
    assert.equal((await request(app).get(`${base}/view`).set('Cookie', staffCookie)).status, 503);
  });
});
