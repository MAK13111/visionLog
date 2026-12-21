const { randomUUID } = require('node:crypto');
const { Project } = require('../models/project');
const { sendMail, staffEmails } = require('./mail');

function submissionNotices(id, customerEmail) {
  return [{
    to: customerEmail,
    subject: 'ARobiX received your project request',
    text: 'Your request ' + id + ' has been submitted. Sign in to the ARobiX portal to follow its progress.',
  }, ...staffEmails().map(to => ({
    to,
    subject: 'New ARobiX project request',
    text: 'Project ' + id + ' is ready for review in the ARobiX staff portal.',
  }))];
}

function closureNotices(id) {
  return staffEmails().map(to => ({
    to,
    subject: 'ARobiX camera access closed',
    text: 'The customer closed live camera access for project ' + id + '. Project history remains in the portal.',
  }));
}

async function deliverOne() {
  const lease = randomUUID();
  const eligibility = { nextAttemptAt: { $lte: new Date() } };
  const project = await Project.findOneAndUpdate({ outbox: { $elemMatch: eligibility } }, {
    $set: { 'outbox.$.lease': lease, 'outbox.$.nextAttemptAt': new Date(Date.now() + 60000) },
    $inc: { 'outbox.$.attempts': 1 },
  }, {
    new: true, projection: { _id: 1, outbox: { $elemMatch: { lease } } }, timestamps: false,
  }).lean();
  const message = project?.outbox?.[0];
  if (!message) return false;

  const match = { _id: project._id, outbox: { $elemMatch: { _id: message._id, lease } } };
  try {
    await sendMail(message.to, message.subject, message.text, 'project-notice/' + message._id);
  } catch {
    const wait = Math.min(3600000, 10000 * 2 ** Math.min(message.attempts, 9));
    await Project.updateOne(match, {
      $set: { 'outbox.$.nextAttemptAt': new Date(Date.now() + wait) },
      $unset: { 'outbox.$.lease': 1 },
    }, { timestamps: false });
    console.warn('Project email is queued for retry.');
    return true;
  }
  await Project.updateOne(match, {
    $set: { 'outbox.$.sentAt': new Date() },
    $unset: { 'outbox.$.lease': 1, 'outbox.$.nextAttemptAt': 1 },
  }, { timestamps: false });
  return true;
}

function startNotifications() {
  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM) return;
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      for (let sent = 0; sent < 10 && await deliverOne(); sent++) {
        // Drain a bounded batch before releasing the worker.
      }
    } catch {
      console.warn('Project email worker will retry.');
    } finally {
      running = false;
    }
  }, 5000);
  timer.unref();
}

module.exports = { submissionNotices, closureNotices, startNotifications, deliverOne };
