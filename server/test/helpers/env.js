const http = require('node:http');
const https = require('node:https');
const mongoose = require('mongoose');

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

const DEFAULT_TEST_ENV = {
  NODE_ENV: 'test',
  JWT_SECRET: 'test-jwt-secret-that-is-at-least-32-chars-long-0000',
  ADMIN_PASSWORD: 'test-admin-password-0000',
  REQUIRE_EMAIL_VERIFICATION: 'true',
  RESEND_API_KEY: '',
  MAIL_FROM: '',
  STAFF_EMAILS: 'staff@example.test',
  CLIENT_ORIGINS: 'https://portal.example.test',
  TRUST_PROXY_HOPS: '',
  CAMERA_ALLOWED_TARGETS: 'rtsps://camera.example:322,rtsp://camera.example:554',
  CAMERA_ENCRYPTION_KEY: 'ab'.repeat(32),
  FFMPEG_PATH: '',
  MONGO_URI: '',
};

let guardsInstalled = false;
let allowedMongoHosts = LOOPBACK_HOSTS;
const originalFetch = globalThis.fetch;
const originalConnect = mongoose.connect.bind(mongoose);
const originalCreateConnection = mongoose.createConnection.bind(mongoose);
const originalHttpRequest = http.request;
const originalHttpGet = http.get;
const originalHttpsRequest = https.request;
const originalHttpsGet = https.get;

function isLoopbackHost(host) {
  if (!host) return false;
  const normalized = String(host).trim().toLowerCase();
  if (LOOPBACK_HOSTS.has(normalized)) return true;
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(normalized)) return true;
  return false;
}

function assertLocalMongoUri(uri) {
  if (typeof uri !== 'string' || !uri.startsWith('mongodb://')) {
    throw new Error('Blocked non-local database connection in tests (expected mongodb:// on loopback).');
  }
  const withoutScheme = uri.slice('mongodb://'.length);
  const authorityAndRest = withoutScheme.split('/')[0].split('?')[0];
  const hostList = authorityAndRest.includes('@')
    ? authorityAndRest.slice(authorityAndRest.lastIndexOf('@') + 1)
    : authorityAndRest;
  const hosts = hostList.split(',').map(entry => entry.trim()).filter(Boolean);
  if (!hosts.length) {
    throw new Error('Blocked database connection without a host in tests.');
  }
  for (const entry of hosts) {
    const hostname = entry.startsWith('[')
      ? entry.slice(0, entry.indexOf(']') + 1)
      : entry.split(':')[0];
    if (!allowedMongoHosts.has(hostname.toLowerCase()) && !isLoopbackHost(hostname)) {
      throw new Error(`Blocked non-local database connection in tests: ${hostname}`);
    }
  }
}

function extractUrlString(input) {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  if (input && typeof input.url === 'string') return input.url;
  return '';
}

function extractNodeRequestHostname(args) {
  const first = args[0];
  if (typeof first === 'string') {
    return new URL(first).hostname;
  }
  if (first instanceof URL) {
    return first.hostname;
  }
  if (first && typeof first === 'object') {
    if (first.hostname) return String(first.hostname);
    if (first.host) {
      const host = String(first.host);
      return host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0];
    }
    if (first.href) return new URL(first.href).hostname;
    // Default for node:http / node:https when host/hostname omitted is localhost.
    return 'localhost';
  }
  return '';
}

function assertLoopbackRequest(urlOrHost, kind) {
  let hostname = urlOrHost;
  try {
    if (urlOrHost.includes('://')) {
      hostname = new URL(urlOrHost).hostname;
    }
  } catch {
    throw new Error(`Blocked unmocked ${kind} request in tests: invalid URL.`);
  }
  if (!isLoopbackHost(hostname)) {
    throw new Error(`Blocked unmocked ${kind} request in tests to ${hostname || 'unknown host'}.`);
  }
}

function resetTestEnv(overrides = {}) {
  for (const [key, value] of Object.entries(DEFAULT_TEST_ENV)) {
    process.env[key] = value;
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function installGuards() {
  if (guardsInstalled) return;
  guardsInstalled = true;

  mongoose.connect = function guardedConnect(uri, options) {
    assertLocalMongoUri(uri);
    return originalConnect(uri, options);
  };

  mongoose.createConnection = function guardedCreateConnection(uri, options) {
    if (uri !== undefined) assertLocalMongoUri(uri);
    return originalCreateConnection(uri, options);
  };

  globalThis.fetch = function guardedFetch(input, init) {
    const urlStr = extractUrlString(input);
    assertLoopbackRequest(urlStr, 'fetch');
    return originalFetch(input, init);
  };

  http.request = function guardedHttpRequest(...args) {
    assertLoopbackRequest(extractNodeRequestHostname(args), 'http.request');
    return originalHttpRequest.apply(this, args);
  };
  http.get = function guardedHttpGet(...args) {
    assertLoopbackRequest(extractNodeRequestHostname(args), 'http.get');
    return originalHttpGet.apply(this, args);
  };
  https.request = function guardedHttpsRequest(...args) {
    assertLoopbackRequest(extractNodeRequestHostname(args), 'https.request');
    return originalHttpsRequest.apply(this, args);
  };
  https.get = function guardedHttpsGet(...args) {
    assertLoopbackRequest(extractNodeRequestHostname(args), 'https.get');
    return originalHttpsGet.apply(this, args);
  };
}

resetTestEnv();
installGuards();

module.exports = {
  DEFAULT_TEST_ENV,
  resetTestEnv,
  installGuards,
  assertLocalMongoUri,
  assertLoopbackRequest,
  isLoopbackHost,
};
