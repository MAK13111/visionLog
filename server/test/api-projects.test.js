const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { resetTestEnv } = require('./helpers/env');
const { connectMemoryDb, clearMemoryDb, disconnectMemoryDb } = require('./helpers/db');
const { JPEG_DATA_URL, JPEG_BUFFER, PNG_DATA_URL, WEBP_DATA_URL } = require('./helpers/media');
const { Account } = require('../models/account');
const { Project } = require('../models/project');
const app = require('../app');

function cookieOf(res) {
  return res.headers['set-cookie'][0].split(';')[0];
}

async function loginCustomer(username, email, password = 'customer-password') {
  const account = await Account.create({
    email,
    username,
    mobile: '+12025550123',
    passwordHash: await bcrypt.hash(password, 4),
    emailVerifiedAt: new Date(),
  });
  const res = await request(app).post('/api/auth/login').send({ username, password });
  assert.equal(res.status, 200);
  return { account, cookie: cookieOf(res) };
}

async function loginStaff() {
  const res = await request(app).post('/api/auth/staff').send({ password: process.env.ADMIN_PASSWORD });
  assert.equal(res.status, 200);
  return cookieOf(res);
}

test('projects API routes cover CRUD, scoping, pagination, photo validation, idempotency, and stage updates', async t => {
  await connectMemoryDb();
  t.after(async () => {
    await disconnectMemoryDb();
    resetTestEnv();
  });
  t.beforeEach(async () => {
    await clearMemoryDb();
    resetTestEnv({ STAFF_EMAILS: 'staff@example.test' });
  });

  await t.test('unauthenticated requests return 401', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    assert.equal((await request(app).get('/api/projects')).status, 401);
    assert.equal((await request(app).post('/api/projects').send({})).status, 401);
    assert.equal((await request(app).get(`/api/projects/${fakeId}`)).status, 401);
    assert.equal((await request(app).get(`/api/projects/${fakeId}/photo`)).status, 401);
    assert.equal((await request(app).patch(`/api/projects/${fakeId}/stage`).send({})).status, 401);
  });

  await t.test('POST /api/projects validates payload, photo format/magic bytes, and role', async () => {
    const { cookie } = await loginCustomer('submitter', 'submitter@example.test');
    const staffCookie = await loginStaff();

    // Staff forbidden
    assert.equal((await request(app).post('/api/projects').set('Cookie', staffCookie).send({
      submissionId: randomUUID(), description: 'Gate', photo: JPEG_DATA_URL,
    })).status, 403);

    // Invalid description or submissionId
    assert.equal((await request(app).post('/api/projects').set('Cookie', cookie).send({
      submissionId: 'bad-id', description: 'Gate', photo: JPEG_DATA_URL,
    })).status, 400);
    assert.equal((await request(app).post('/api/projects').set('Cookie', cookie).send({
      submissionId: randomUUID(), description: '   ', photo: JPEG_DATA_URL,
    })).status, 400);
    assert.equal((await request(app).post('/api/projects').set('Cookie', cookie).send({
      submissionId: randomUUID(), description: 'a'.repeat(4001), photo: JPEG_DATA_URL,
    })).status, 400);

    // Invalid photo formats / spoofed magic bytes
    assert.equal((await request(app).post('/api/projects').set('Cookie', cookie).send({
      submissionId: randomUUID(), description: 'Gate', photo: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
    })).status, 400);
    const fakeJpeg = `data:image/jpeg;base64,${Buffer.from('not-actually-jpeg-bytes').toString('base64')}`;
    assert.equal((await request(app).post('/api/projects').set('Cookie', cookie).send({
      submissionId: randomUUID(), description: 'Gate', photo: fakeJpeg,
    })).status, 400);

    // Valid JPEG, PNG, WebP succeed
    for (const photo of [JPEG_DATA_URL, PNG_DATA_URL, WEBP_DATA_URL]) {
      const res = await request(app).post('/api/projects').set('Cookie', cookie).send({
        submissionId: randomUUID(), description: 'Valid camera request', photo,
      });
      assert.equal(res.status, 201);
      assert.ok(mongoose.isObjectIdOrHexString(res.body.id));
    }

    // Idempotent duplicate submissionId returns 200 with same id
    const submissionId = randomUUID();
    const first = await request(app).post('/api/projects').set('Cookie', cookie).send({
      submissionId, description: 'Idempotent request', photo: JPEG_DATA_URL,
    });
    const second = await request(app).post('/api/projects').set('Cookie', cookie).send({
      submissionId, description: 'Idempotent request', photo: JPEG_DATA_URL,
    });
    assert.equal(first.status, 201);
    assert.equal(second.status, 200);
    assert.equal(second.body.id, first.body.id);

    // Outbox queued customer + staff notices
    const created = await Project.findById(first.body.id).select('+outbox').lean();
    assert.deepEqual(created.outbox.map(n => n.to), ['submitter@example.test', 'staff@example.test']);
  });

  await t.test('POST /api/projects returns 401 when customer account no longer exists', async () => {
    const { account, cookie } = await loginCustomer('deleted', 'deleted@example.test');
    await Account.deleteOne({ _id: account._id });
    const res = await request(app).post('/api/projects').set('Cookie', cookie).send({
      submissionId: randomUUID(), description: 'Gate', photo: JPEG_DATA_URL,
    });
    assert.equal(res.status, 401);
  });

  await t.test('GET /api/projects, GET /:id, and GET /:id/photo enforce ownership and pagination', async () => {
    const alice = await loginCustomer('alicep', 'alicep@example.test');
    const bob = await loginCustomer('bobp', 'bobp@example.test');
    const staffCookie = await loginStaff();

    const created = await request(app).post('/api/projects').set('Cookie', alice.cookie).send({
      submissionId: randomUUID(), description: 'Alice gate camera', photo: JPEG_DATA_URL,
    });
    const projectId = created.body.id;

    // Customer scoping
    assert.equal((await request(app).get('/api/projects').set('Cookie', alice.cookie)).body.projects.length, 1);
    assert.equal((await request(app).get('/api/projects').set('Cookie', bob.cookie)).body.projects.length, 0);
    assert.equal((await request(app).get('/api/projects').set('Cookie', staffCookie)).body.projects.length, 1);

    // Invalid pagination cursor returns 400
    assert.equal((await request(app).get('/api/projects?before=invalid').set('Cookie', alice.cookie)).status, 400);

    // Pagination beyond 30 items
    const docs = Array.from({ length: 32 }, (_, i) => ({
      owner: bob.account._id,
      customerName: 'bobp',
      submissionId: randomUUID(),
      description: `Bob project ${i}`,
      photo: JPEG_BUFFER,
      photoType: 'image/jpeg',
    }));
    await Project.insertMany(docs);
    const page1 = await request(app).get('/api/projects').set('Cookie', bob.cookie);
    assert.equal(page1.status, 200);
    assert.equal(page1.body.projects.length, 30);
    assert.ok(page1.body.next);
    const page2 = await request(app).get(`/api/projects?before=${page1.body.next}`).set('Cookie', bob.cookie);
    assert.equal(page2.status, 200);
    assert.equal(page2.body.projects.length, 2);
    assert.equal(page2.body.next, null);

    // GET /:id
    assert.equal((await request(app).get(`/api/projects/${projectId}`).set('Cookie', alice.cookie)).status, 200);
    assert.equal((await request(app).get(`/api/projects/${projectId}`).set('Cookie', staffCookie)).status, 200);
    assert.equal((await request(app).get(`/api/projects/${projectId}`).set('Cookie', bob.cookie)).status, 404);
    assert.equal((await request(app).get('/api/projects/not-an-objectid').set('Cookie', alice.cookie)).status, 404);
    assert.equal((await request(app).get(`/api/projects/${new mongoose.Types.ObjectId()}`).set('Cookie', staffCookie)).status, 404);

    // GET /:id/photo
    const photoRes = await request(app).get(`/api/projects/${projectId}/photo`).set('Cookie', alice.cookie);
    assert.equal(photoRes.status, 200);
    assert.equal(photoRes.headers['x-content-type-options'], 'nosniff');
    assert.match(photoRes.headers['content-type'], /^image\/jpeg/);
    assert.deepEqual(photoRes.body, JPEG_BUFFER);
    assert.equal((await request(app).get(`/api/projects/${projectId}/photo`).set('Cookie', bob.cookie)).status, 404);
    assert.equal((await request(app).get(`/api/projects/${projectId}/photo`).set('Cookie', staffCookie)).status, 200);
  });

  await t.test('PATCH /api/projects/:id/stage enforces staff role, validation, and optimistic concurrency', async () => {
    const alice = await loginCustomer('alices', 'alices@example.test');
    const staffCookie = await loginStaff();

    const created = await request(app).post('/api/projects').set('Cookie', alice.cookie).send({
      submissionId: randomUUID(), description: 'Stage test camera', photo: JPEG_DATA_URL,
    });
    const id = created.body.id;

    // Customer forbidden
    assert.equal((await request(app).patch(`/api/projects/${id}/stage`).set('Cookie', alice.cookie).send({
      previousStage: 'Submitted', stage: 'Camera review', note: 'hi',
    })).status, 403);

    // Invalid inputs
    assert.equal((await request(app).patch(`/api/projects/${id}/stage`).set('Cookie', staffCookie).send({
      previousStage: 'Submitted', stage: 'Invalid stage', note: 'hi',
    })).status, 400);
    assert.equal((await request(app).patch(`/api/projects/${id}/stage`).set('Cookie', staffCookie).send({
      previousStage: 'Submitted', stage: 'Submitted', note: '   ',
    })).status, 400);
    assert.equal((await request(app).patch(`/api/projects/${id}/stage`).set('Cookie', staffCookie).send({
      previousStage: 'Submitted', stage: 'Camera review', note: 'x'.repeat(4001),
    })).status, 400);

    // Valid stage transition
    const updated = await request(app).patch(`/api/projects/${id}/stage`).set('Cookie', staffCookie).send({
      previousStage: 'Submitted', stage: 'Camera review', note: 'Checking lighting.',
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.stage, 'Camera review');
    assert.equal(updated.body.history.length, 2);
    assert.equal(updated.body.history[1].note, 'Checking lighting.');

    // Same stage with note succeeds
    const noted = await request(app).patch(`/api/projects/${id}/stage`).set('Cookie', staffCookie).send({
      previousStage: 'Camera review', stage: 'Camera review', note: 'Asked for closer shot.',
    });
    assert.equal(noted.status, 200);
    assert.equal(noted.body.history.length, 3);

    // Stale previousStage returns 409
    assert.equal((await request(app).patch(`/api/projects/${id}/stage`).set('Cookie', staffCookie).send({
      previousStage: 'Submitted', stage: 'Meeting', note: 'Stale.',
    })).status, 409);

    // Current behavior documented in inspection findings (not fixed): nonexistent valid ObjectId returns 409
    const missingId = new mongoose.Types.ObjectId().toString();
    assert.equal((await request(app).patch(`/api/projects/${missingId}/stage`).set('Cookie', staffCookie).send({
      previousStage: 'Submitted', stage: 'Camera review', note: 'Missing.',
    })).status, 409);
  });
});
