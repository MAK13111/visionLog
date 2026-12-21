const { createHash, randomBytes } = require('node:crypto');
const { Session } = require('../models/account');

const SESSION_DURATION = 8 * 60 * 60 * 1000;
const COOKIE = 'arobix_session';
const options = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

function localRegistrationEnabled() {
  return process.env.NODE_ENV !== 'production' && process.env.REQUIRE_EMAIL_VERIFICATION !== 'true' &&
    process.argv.includes('--local-registration');
}

function sessionKey(req) {
  const cookie = (req.headers.cookie || '').split(';')
    .map(value => value.trim()).find(value => value.startsWith(COOKIE + '='));
  const token = cookie?.slice(COOKIE.length + 1);
  if (/^[a-f0-9]{64}$/.test(token || '')) return digest(token);
}

function digest(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function startSession(req, res, identity) {
  const oldKey = sessionKey(req);
  if (oldKey) await Session.deleteOne({ _id: oldKey });
  const token = randomBytes(32).toString('hex');
  await Session.create({ _id: digest(token), ...identity,
    expiresAt: new Date(Date.now() + SESSION_DURATION) });
  res.cookie(COOKIE, token, { ...options, maxAge: SESSION_DURATION });
}

async function endSession(req, res) {
  const key = sessionKey(req);
  if (key) await Session.deleteOne({ _id: key });
  res.clearCookie(COOKIE, options);
}

async function requireSession(req, res, next) {
  const key = sessionKey(req);
  if (key) req.identity = await Session.findOne({ _id: key, expiresAt: { $gt: new Date() } });
  if (!req.identity || (req.identity.localRegistration && !localRegistrationEnabled())) {
    return res.status(401).json({ error: 'Sign in to continue.' });
  }
  res.set('Cache-Control', 'no-store');
  next();
}

module.exports = { startSession, endSession, requireSession, localRegistrationEnabled };
