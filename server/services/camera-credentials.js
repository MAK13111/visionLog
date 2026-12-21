const { createCipheriv, createDecipheriv, randomBytes } = require('node:crypto');

function key() {
  const value = process.env.CAMERA_ENCRYPTION_KEY || '';
  return /^[a-f0-9]{64}$/i.test(value) ? Buffer.from(value, 'hex') : null;
}

function cameraUrl(body) {
  const raw = body?.address;
  const username = body?.username;
  const password = body?.password;
  if (typeof raw !== 'string' || raw.length > 2048 || /[\x00-\x20\x7f\\]/.test(raw.trim()) ||
      typeof username !== 'string' || !username || username.length > 200 ||
      typeof password !== 'string' || !password || password.length > 400) {
    throw new Error('Enter a camera address, username, and password.');
  }

  let address;
  try { address = new URL(raw.trim()); } catch { throw new Error('Enter a valid RTSP or RTSPS address.'); }
  if (!['rtsp:', 'rtsps:'].includes(address.protocol) || !address.hostname ||
      address.username || address.password || address.hash || /\%/.test(address.hostname)) {
    throw new Error('Enter an RTSP or RTSPS address and use the separate credential fields.');
  }

  if (!address.port) address.port = address.protocol === 'rtsps:' ? '322' : '554';
  const authority = address.protocol + '//' + address.host.toLowerCase();
  const allowed = (process.env.CAMERA_ALLOWED_TARGETS || '').split(',').map(target => target.trim().toLowerCase());
  if (!allowed.includes(authority)) throw new Error('Ask ARobiX to approve this camera endpoint before testing it.');

  address.username = username;
  address.password = password;
  return address.href;
}

function seal(projectId, purpose, payload) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(purpose + ':' + projectId));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

function unseal(projectId, purpose, token) {
  const buffer = Buffer.from(token, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', key(), buffer.subarray(0, 12));
  decipher.setAAD(Buffer.from(purpose + ':' + projectId));
  decipher.setAuthTag(buffer.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(buffer.subarray(28)), decipher.final()]));
}

function approvedStream(url) {
  const address = new URL(url);
  // Recheck approval so removing an endpoint also prevents new viewers.
  const allowed = (process.env.CAMERA_ALLOWED_TARGETS || '').split(',').map(target => target.trim().toLowerCase());
  return allowed.includes(address.protocol + '//' + address.host.toLowerCase());
}

module.exports = { cameraUrl, configured: () => Boolean(key()), seal, unseal, approvedStream };
