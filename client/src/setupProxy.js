const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { parseEnv } = require('node:util');
const { createProxyMiddleware } = require('http-proxy-middleware');

function devApiPort() {
  if (process.env.AROBIX_DEV_API_PORT) return process.env.AROBIX_DEV_API_PORT;
  if (process.env.NODE_ENV === 'test') return '5000';
  try {
    return parseEnv(readFileSync(resolve(__dirname, '../../server/.env'), 'utf8')).PORT || '5000';
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return '5000';
  }
}

module.exports = function setupProxy(app) {
  const port = Number(devApiPort());
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Set AROBIX_DEV_API_PORT or server/.env PORT to a valid port number.');
  }
  app.use('/api', (req, res, next) => {
    const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
    const localHost = ['localhost', '127.0.0.1', '[::1]'];
    if (!loopback.includes(req.socket.remoteAddress) || !localHost.includes(req.hostname)) {
      return res.status(403).json({ error: 'The development API is available through localhost.' });
    }
    next();
  });
  app.use(createProxyMiddleware(pathname => pathname === '/api' || pathname.startsWith('/api/'), {
    target: 'http://127.0.0.1:' + port,
    changeOrigin: false,
    logLevel: 'warn',
  }));
};
