const express = require('express');
const bcrypt = require('bcryptjs');
const { createHash, timingSafeEqual } = require('node:crypto');
const { Account, Session } = require('../models/account');
const { startSession, endSession, requireSession, localRegistrationEnabled } = require('../middleware/session');

const router = express.Router();
const LIMIT_WINDOW = 10 * 60 * 1000;
const limits = new Map();
const clean = value => typeof value === 'string' ? value.trim() : '';
const emailValid = value => value.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);
const usernameValid = value => /^[a-z0-9_.-]{3,40}$/.test(value);
const mobileValid = value => /^\+?[\d ()-]{7,25}$/.test(value) && value.replace(/\D/g, '').length >= 7;
const passwordValid = value => typeof value === 'string' && value.length >= 8 && Buffer.byteLength(value) <= 72;
const hash = value => createHash('sha256').update(value).digest();

function exceedsLimit(key, max, windowMs = LIMIT_WINDOW) {
  const now = Date.now();
  if (limits.size >= 10000) {
    for (const [entry, value] of limits) {
      if (value.expiresAt <= now) limits.delete(entry);
    }
    if (limits.size >= 10000 && !limits.has(key)) return true;
  }
  const limit = limits.get(key);
  if (!limit || limit.expiresAt <= now) {
    limits.set(key, { count: 1, expiresAt: now + windowMs });
    return false;
  }
  return ++limit.count > max;
}

async function signInCustomer(req, res, account) {
  await startSession(req, res, {
    role: 'customer', customerId: account._id, username: account.username,
    localRegistration: Boolean(account.localRegistration),
  });
  res.json({ role: 'customer', username: account.username });
}

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.method === 'POST' && req.path !== '/logout' && exceedsLimit(req.ip, 45)) {
    return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  }
  next();
});

router.post('/register', async (req, res) => {
  const { password } = req.body || {};
  const email = clean(req.body?.email).toLowerCase();
  const username = clean(req.body?.username).toLowerCase();
  const mobile = clean(req.body?.mobile);
  if (!emailValid(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (!usernameValid(username) || !mobileValid(mobile) || !passwordValid(password)) {
    return res.status(400).json({ error: 'Enter a mobile number, a 3–40 character username, and a password of at least 8 characters and up to 72 bytes.' });
  }
  if (exceedsLimit('register:' + email, 5)) {
    return res.status(429).json({ error: 'Too many registration attempts. Try again in a few minutes.' });
  }
  if (await Account.findOne({ email }) || await Account.exists({ username })) {
    return res.status(409).json({ error: 'This email or username is already registered.' });
  }
  let account;
  try {
    account = await Account.create({
      email,
      mobile,
      username,
      passwordHash: await bcrypt.hash(password, 12),
      emailVerifiedAt: new Date(),
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    return res.status(409).json({ error: 'This email or username is already registered.' });
  }
  return signInCustomer(req, res, account);
});

router.post('/reset', async (req, res) => {
  const { password } = req.body || {};
  const email = clean(req.body?.email).toLowerCase();
  const username = clean(req.body?.username).toLowerCase();
  if (!emailValid(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (!usernameValid(username) || !passwordValid(password)) {
    return res.status(400).json({ error: 'Enter a 3–40 character username and a password of at least 8 characters and up to 72 bytes.' });
  }
  if (exceedsLimit('reset:' + email, 5)) {
    return res.status(429).json({ error: 'Too many reset attempts. Try again in a few minutes.' });
  }
  const existing = await Account.findOne({ email });
  if (!existing) {
    return res.status(404).json({ error: 'No account was found for that email address.' });
  }
  if (await Account.exists({ username, _id: { $ne: existing._id } })) {
    return res.status(409).json({ error: 'This username is already taken.' });
  }
  let account;
  try {
    account = await Account.findOneAndUpdate(
      { _id: existing._id },
      {
        $set: {
          username,
          passwordHash: await bcrypt.hash(password, 12),
          emailVerifiedAt: existing.emailVerifiedAt || new Date(),
          localRegistration: false,
        },
      },
      { returnDocument: 'after' },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    return res.status(409).json({ error: 'This username is already taken.' });
  }
  await Session.deleteMany({ customerId: account._id });
  return signInCustomer(req, res, account);
});

router.post('/login', async (req, res) => {
  const { password } = req.body || {};
  const username = clean(req.body?.username).toLowerCase();
  if (exceedsLimit('login:' + username, 10)) {
    return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  }
  const account = username.length <= 40 && await Account.findOne({ username });
  const eligible = account?.emailVerifiedAt || (account?.localRegistration && localRegistrationEnabled());
  if (!passwordValid(password) || !eligible || !account.passwordHash ||
      !await bcrypt.compare(password, account.passwordHash)) {
    return res.status(401).json({ error: 'Username or password is incorrect.' });
  }
  return signInCustomer(req, res, account);
});

router.post('/staff', async (req, res) => {
  const supplied = req.body?.password;
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return res.status(503).json({ error: 'Staff access is unavailable.' });
  if (typeof supplied !== 'string' || !timingSafeEqual(hash(supplied), hash(expected))) {
    return res.status(401).json({ error: 'Staff password is incorrect.' });
  }
  await startSession(req, res, { role: 'staff', username: 'ARobiX staff' });
  res.json({ role: 'staff', username: 'ARobiX staff' });
});

router.get('/session', requireSession, (req, res) => {
  res.json({ role: req.identity.role, username: req.identity.username });
});

router.post('/logout', async (req, res) => {
  await endSession(req, res);
  res.status(204).end();
});

module.exports = router;
