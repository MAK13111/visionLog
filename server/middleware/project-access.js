const mongoose = require('mongoose');

function customerOnly(req, res, next) {
  if (req.identity.role !== 'customer') return res.status(403).json({ error: 'Customer access is required.' });
  next();
}

function staffOnly(req, res, next) {
  if (req.identity.role !== 'staff') return res.status(403).json({ error: 'Staff access is required.' });
  next();
}

function projectScope(req) {
  return req.identity.role === 'staff' ? {} : { owner: req.identity.customerId };
}

function validateProjectId(req, res, next, id) {
  if (!mongoose.isObjectIdOrHexString(id)) return res.status(404).json({ error: 'Project not found.' });
  req.params.id = id.toLowerCase();
  next();
}

module.exports = { customerOnly, staffOnly, projectScope, validateProjectId };
