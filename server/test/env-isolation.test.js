const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { parseEnv } = require('node:util');
const mongoose = require('mongoose');
require('./helpers/env');

test('does not load values from server/.env when NODE_ENV=test', () => {
  const envPath = path.join(__dirname, '..', '.env');
  const envKeys = fs.existsSync(envPath)
    ? Object.keys(parseEnv(fs.readFileSync(envPath, 'utf8'))).filter(Boolean)
    : ['MONGO_URI', 'JWT_SECRET', 'ADMIN_PASSWORD', 'RESEND_API_KEY'];

  // Spawn a clean child process with none of the .env keys preset and NODE_ENV=test.
  const childEnv = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, NODE_ENV: 'test' };
  const script = `
    const keys = ${JSON.stringify(envKeys)};
    const dotenv = require('dotenv');
    const origConfig = dotenv.config;
    let called = false;
    dotenv.config = (...args) => { called = true; return origConfig(...args); };
    require('./app');
    const populated = keys.filter(k => Object.prototype.hasOwnProperty.call(process.env, k));
    process.stdout.write(JSON.stringify({ called, populated }));
  `;
  const result = spawnSync(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '..'),
    env: childEnv,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  const parsed = JSON.parse(result.stdout);
  assert.equal(parsed.called, false, 'dotenv.config() must not be called when NODE_ENV=test');
  assert.deepEqual(parsed.populated, [], 'No keys from server/.env should be loaded into process.env');
});

test('client setupProxy does not read server/.env when NODE_ENV=test', () => {
  const origRead = fs.readFileSync;
  let readEnv = false;
  fs.readFileSync = (filePath, ...rest) => {
    if (String(filePath).includes('.env')) readEnv = true;
    return origRead.call(fs, filePath, ...rest);
  };
  try {
    const setupProxyPath = path.join(__dirname, '..', '..', 'client', 'src', 'setupProxy.js');
    const code = fs.readFileSync(setupProxyPath, 'utf8');
    // Confirm the guard runs before reading server/.env
    const testGuardIndex = code.indexOf("process.env.NODE_ENV === 'test'");
    const readEnvIndex = code.indexOf("server/.env");
    assert.ok(testGuardIndex !== -1 && testGuardIndex < readEnvIndex);
    assert.equal(readEnv, false);
  } finally {
    fs.readFileSync = origRead;
  }
});

test('fails immediately on non-local database connection attempts', () => {
  assert.throws(
    () => mongoose.connect('mongodb+srv://user:pass@cluster0.example.mongodb.net/prod'),
    /Blocked non-local database connection/,
  );
  assert.throws(
    () => mongoose.connect('mongodb://db.example.com:27017/prod'),
    /Blocked non-local database connection/,
  );
  assert.throws(
    () => mongoose.connect('mongodb://127.0.0.1:27017,remote.example.com:27017/prod'),
    /Blocked non-local database connection/,
  );
  assert.throws(
    () => mongoose.createConnection('mongodb://10.0.0.5:27017/prod'),
    /Blocked non-local database connection/,
  );
});

test('fails immediately on unmocked external network requests', () => {
  assert.throws(
    () => globalThis.fetch('https://api.resend.com/emails', { method: 'POST' }),
    /Blocked unmocked fetch request/,
  );
  assert.throws(
    () => http.get('http://example.com/test'),
    /Blocked unmocked http\.get request/,
  );
  assert.throws(
    () => https.request('https://example.com/test'),
    /Blocked unmocked https\.request request/,
  );
  assert.throws(
    () => https.get({ hostname: 'api.resend.com', path: '/emails' }),
    /Blocked unmocked https\.get request/,
  );
});
