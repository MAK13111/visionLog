const express = require('express');
const bcrypt = require('bcryptjs');
const { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } = require('node:crypto');
const { Account, Challenge } = require('../models/account');
const { sendMail } = require('../services/mail');
const { startSession, endSession, requireSession, localRegistrationEnabled } = require('../middleware/session');

const router = express.Router();
const CODE_DURATION = 10 * 60 * 1000;
const limits = new Map();
const clean = value => typeof value === 'string' ? value.trim() : '';
const passwordValid = value => typeof value === 'string' && value.length >= 8 && Buffer.byteLength(value) <= 72;
const codeDigest = (id, code) => createHmac('sha256', process.env.JWT_SECRET)
  .update(id + ':' + code).digest('hex');
const hash = value => createHash('sha256').update(value).digest();

function exceedsLimit(key, max, windowMs = CODE_DURATION) {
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

router.post('/code', async (req, res) => {
  const { mode, password } = req.body || {};
  const email = clean(req.body?.email).toLowerCase();
  const username = clean(req.body?.username).toLowerCase();
  const mobile = clean(req.body?.mobile);
  if (!['register', 'initial'].includes(mode) ||
      email.length > 254 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (mode === 'register' && (!/^[a-z0-9_.-]{3,40}$/.test(username) ||
      !/^\+?[\d ()-]{7,25}$/.test(mobile) || mobile.replace(/\D/g, '').length < 7 ||
      !passwordValid(password))) {
    return res.status(400).json({ error: 'Enter a mobile number, a 3–40 character username, and a password of at least 8 characters and up to 72 bytes.' });
  }
  if (exceedsLimit('email:' + email, 3)) {
    return res.status(429).json({ error: 'Too many code requests. Try again in a few minutes.' });
  }
  const existing = await Account.findOne({ email });
  if (mode === 'register' && (existing || await Account.exists({ username }))) {
    return res.status(409).json({ error: 'This email or username is already registered.' });
  }
  if (mode === 'register' && localRegistrationEnabled()) {
    let account;
    try {
      account = await Account.create({
        email, mobile, username, passwordHash: await bcrypt.hash(password, 12), localRegistration: true,
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      return res.status(409).json({ error: 'This email or username is already registered.' });
    }
    return signInCustomer(req, res, account);
  }
  const id = randomBytes(24).toString('hex');
  if (mode === 'initial' && (!existing || existing.passwordHash)) {
    return res.json({ challengeId: id });
  }
  const code = String(randomInt(100000, 1000000));
  await Challenge.create({
    _id: id, email, mode, digest: codeDigest(id, code), username, mobile,
    passwordHash: mode === 'register' ? await bcrypt.hash(password, 12) : undefined,
    expiresAt: new Date(Date.now() + CODE_DURATION),
  });
  try {
    await sendMail(email, 'ARobiX email verification', 'Your verification code is ' + code + '. It expires in 10 minutes.');
  } catch {
    await Challenge.deleteOne({ _id: id });
    return res.status(503).json({ error: 'The verification email could not be sent. Please try again.' });
  }
  res.json({ challengeId: id });
});

router.post('/verify', async (req, res) => {
  const { challengeId, code, password } = req.body || {};
  if (typeof challengeId !== 'string' || !/^[a-f0-9]{48}$/.test(challengeId) ||
      typeof code !== 'string' || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Enter the six-digit code from your email.' });
  }
  const active = { _id: challengeId, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } };
  const challenge = await Challenge.findOneAndUpdate(active, { $inc: { attempts: 1 } });
  const digest = codeDigest(challengeId, code);
  if (!challenge || !timingSafeEqual(Buffer.from(digest), Buffer.from(challenge.digest))) {
    return res.status(400).json({ error: 'That code is invalid or expired. Request a new code if needed.' });
  }
  if (challenge.mode === 'initial' && !passwordValid(password)) {
    return res.status(400).json({ error: 'Enter a password of at least 8 characters and up to 72 bytes.' });
  }
  if (!await Challenge.findOneAndDelete({ _id: challengeId, digest, expiresAt: { $gt: new Date() } })) {
    return res.status(409).json({ error: 'This code was already used. Sign in or request a new code.' });
  }
  let account;
  const emailVerifiedAt = new Date();
  if (challenge.mode === 'register') {
    try {
      account = await Account.create({ email: challenge.email, username: challenge.username,
        mobile: challenge.mobile, passwordHash: challenge.passwordHash, emailVerifiedAt });
    } catch (error) {
      if (error.code !== 11000) throw error;
      return res.status(409).json({ error: 'This email or username is already registered.' });
    }
  } else {
    account = await Account.findOneAndUpdate({
      email: challenge.email,
      $or: [{ passwordHash: null }, { passwordHash: '' }],
    }, { passwordHash: await bcrypt.hash(password, 12), emailVerifiedAt });
    if (!account) return res.status(409).json({ error: 'This account already has a password.' });
  }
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
