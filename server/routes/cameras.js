const express = require('express');
const { Project } = require('../models/project');
const { Session } = require('../models/account');
const { requireSession } = require('../middleware/session');
const { customerOnly, staffOnly, validateProjectId } = require('../middleware/project-access');
const { cameraUrl, configured, seal, unseal, approvedStream } = require('../services/camera-credentials');
const { testVideo, openVideo, stopProjectStreams } = require('../services/camera-stream');
const { closureNotices } = require('../services/notifications');

const router = express.Router();
const testing = new Set();
const owner = req => ({ _id: req.params.id, owner: req.identity.customerId });
const unavailable = res => res.status(503).json({ error: 'Camera setup is currently unavailable. Contact ARobiX.' });
const noProject = res => res.status(404).json({ error: 'Project not found.' });
const active = res => res.status(409).json({ error: 'Close the current camera connection before setting up a new one.' });

router.use('/:id/camera', requireSession);
router.param('id', validateProjectId);

router.post('/:id/camera/test', customerOnly, async (req, res) => {
  if (!configured()) return unavailable(res);
  const project = await Project.findOne(owner(req)).select('camera.status camera.revision').lean();
  if (!project) return noProject(res);
  if (project.camera?.status === 'active') return active(res);
  let url;
  try {
    url = cameraUrl(req.body);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
  const account = String(req.identity.customerId);
  if (testing.has(account)) return res.status(429).json({ error: 'A connection test is already running.' });
  testing.add(account);
  const controller = new AbortController();
  res.once('close', () => controller.abort());
  try {
    const result = await testVideo(url, controller.signal);
    if (controller.signal.aborted) return;
    if (result === 'unavailable') return unavailable(res);
    if (result === 'busy') return res.status(429).json({ error: 'Connection testing is busy. Try again shortly.' });
    if (result !== 'ready') return res.status(422).json({ error: 'The camera did not return a video frame. Check the address, credentials, and network access.' });
    res.json({ ticket: seal(req.params.id, 'test', {
      url, revision: project.camera?.revision ?? 0,
      owner: account, expires: Date.now() + 5 * 60 * 1000,
    }) });
  } finally {
    testing.delete(account);
  }
});

router.post('/:id/camera/share', customerOnly, async (req, res) => {
  if (!configured()) return unavailable(res);
  const { consent, ticket } = req.body || {};
  if (consent !== true || typeof ticket !== 'string' || ticket.length > 8000) {
    return res.status(400).json({ error: 'Test the connection and grant consent to share.' });
  }
  let tested;
  try {
    tested = unseal(req.params.id, 'test', ticket);
  } catch {
    return res.status(400).json({ error: 'Test the connection again before sharing.' });
  }
  if (tested.expires <= Date.now() || tested.owner !== String(req.identity.customerId) || !approvedStream(tested.url)) {
    return res.status(400).json({ error: 'Test the connection again before sharing.' });
  }
  const revision = tested.revision === 0
    ? { $in: [0, null] } : tested.revision;
  const result = await Project.updateOne({ ...owner(req), 'camera.status': { $ne: 'active' }, 'camera.revision': revision }, {
    $set: { 'camera.status': 'active', 'camera.credentials': seal(req.params.id, 'stream', { url: tested.url }) },
    $inc: { 'camera.revision': 1 },
    $push: { history: { event: 'Camera access granted', at: new Date() } },
  });
  if (!result.modifiedCount) {
    return res.status(409).json({ error: 'Camera access has changed. Refresh the project and test again.' });
  }
  res.status(204).end();
});

router.post('/:id/camera/close', customerOnly, async (req, res) => {
  const current = await Project.findOne(owner(req)).select('camera.status camera.revision').lean();
  if (!current) return noProject(res);
  if (current.camera?.status !== 'active') return res.status(204).end();
  const result = await Project.updateOne({
    ...owner(req), 'camera.status': 'active', 'camera.revision': current.camera.revision,
  }, {
    $set: { 'camera.status': 'closed' },
    $unset: { 'camera.credentials': 1 },
    $inc: { 'camera.revision': 1 },
    $push: {
      history: { event: 'Camera access closed', at: new Date() },
      outbox: { $each: closureNotices(req.params.id) },
    },
  });
  if (result.modifiedCount) stopProjectStreams(String(current._id), current.camera.revision);
  else return res.status(409).json({ error: 'Camera access has changed. Refresh the project and try again.' });
  res.status(204).end();
});

router.get('/:id/camera/view', staffOnly, async (req, res) => {
  if (!configured()) return unavailable(res);
  const project = await Project.findOne({ _id: req.params.id, 'camera.status': 'active' })
    .select('camera.status camera.revision +camera.credentials').lean();
  if (!project?.camera?.credentials) return noProject(res);
  const id = String(project._id);
  const { url } = unseal(id, 'stream', project.camera.credentials);
  if (!approvedStream(url)) return unavailable(res);
  const filter = { _id: id, 'camera.status': 'active', 'camera.revision': project.camera.revision };
  async function canView() {
    const [sharing, session] = await Promise.all([
      Project.exists(filter),
      Session.exists({ _id: req.identity._id, role: 'staff', expiresAt: { $gt: new Date() } }),
    ]);
    return Boolean(sharing && session);
  }
  openVideo(id, project.camera.revision, url, res, canView);
});

module.exports = router;
