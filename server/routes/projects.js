const express = require('express');
const mongoose = require('mongoose');
const { Account } = require('../models/account');
const { Project, stages } = require('../models/project');
const { requireSession } = require('../middleware/session');
const { customerOnly, staffOnly, projectScope, validateProjectId } = require('../middleware/project-access');
const { submissionNotices } = require('../services/notifications');

const router = express.Router();
const maxPhotoSize = 5 * 1024 * 1024;
const summary = '_id customerName description stage camera.status createdAt updatedAt';
const clean = value => typeof value === 'string' ? value.trim() : '';

function parsePhoto(value) {
  const image = typeof value === 'string' && /^data:image\/(jpeg|png|webp);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(value);
  if (!image) return null;
  const [, format, encoded] = image;
  const photo = Buffer.from(encoded, 'base64');
  if (photo.length < 12 || photo.length > maxPhotoSize || photo.toString('base64') !== encoded) return null;
  const valid = {
    jpeg: photo.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
    png: photo.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    webp: photo.toString('ascii', 0, 4) === 'RIFF' && photo.toString('ascii', 8, 12) === 'WEBP',
  };
  if (valid[format]) return { photo, photoType: 'image/' + format };
  return null;
}

router.use(requireSession);
router.param('id', validateProjectId);

router.get('/', async (req, res) => {
  const cursor = req.query.before;
  if (cursor !== undefined && !mongoose.isObjectIdOrHexString(cursor)) {
    return res.status(400).json({ error: 'Invalid project page.' });
  }
  const filter = { ...projectScope(req), ...(cursor ? { _id: { $lt: cursor } } : {}) };
  const projects = await Project.find(filter).select(summary).sort({ _id: -1 }).limit(31).lean();
  const hasMore = projects.length > 30;
  if (hasMore) projects.pop();
  res.json({ projects, next: hasMore ? projects.at(-1)._id : null, stages });
});

router.post('/', customerOnly, express.json({ limit: '7mb' }), async (req, res) => {
  const description = clean(req.body?.description);
  const submissionId = clean(req.body?.submissionId);
  if (!description || description.length > 4000 || !/^[a-f0-9-]{36}$/.test(submissionId)) {
    return res.status(400).json({ error: 'Describe your request in 1–4,000 characters.' });
  }
  const image = parsePhoto(req.body?.photo);
  if (!image) return res.status(400).json({ error: 'Attach one JPEG, PNG, or WebP image of up to 5 MB.' });
  const account = await Account.findById(req.identity.customerId).select('email username').lean();
  if (!account) return res.status(401).json({ error: 'Sign in to continue.' });
  const key = { owner: account._id, submissionId };
  const id = new mongoose.Types.ObjectId();
  try {
    await Project.create({ _id: id, ...key, customerName: account.username, description, ...image,
      history: [{ event: 'Submitted' }], outbox: submissionNotices(id, account.email) });
    res.status(201).json({ id });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const existing = await Project.findOne(key).select('_id').lean();
    if (!existing) throw error;
    res.json({ id: existing._id });
  }
});

router.get('/:id', async (req, res) => {
  const project = await Project.findOne({ _id: req.params.id, ...projectScope(req) })
    .select(summary + ' history').lean();
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  res.json(project);
});

router.get('/:id/photo', async (req, res) => {
  const project = await Project.findOne({ _id: req.params.id, ...projectScope(req) }).select('photo photoType');
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  res.set('X-Content-Type-Options', 'nosniff').type(project.photoType).send(project.photo);
});

router.patch('/:id/stage', staffOnly, async (req, res) => {
  const { stage, previousStage } = req.body || {};
  const note = clean(req.body?.note);
  if (!stages.includes(stage) || !stages.includes(previousStage) || note.length > 4000 ||
      (stage === previousStage && !note)) {
    return res.status(400).json({ error: 'Select a different stage or add a progress note of up to 4,000 characters.' });
  }
  const project = await Project.findOneAndUpdate({ _id: req.params.id, stage: previousStage }, {
    $set: { stage },
    $push: { history: { event: stage, note } },
  }, { new: true }).select(summary + ' history').lean();
  if (!project) return res.status(409).json({ error: 'The project has changed. Refresh it and try again.' });
  res.json(project);
});

module.exports = router;
