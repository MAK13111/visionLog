if (process.env.NODE_ENV !== 'test') {
  require('dotenv').config();
}

const path = require('node:path');
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const auth = require('./routes/auth');
const projects = require('./routes/projects');
const cameras = require('./routes/cameras');
const { Project } = require('./models/project');
const { startNotifications } = require('./services/notifications');
const { Account, Challenge, Session } = require('./models/account');
const { localRegistrationEnabled } = require('./middleware/session');

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY_HOPS) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS));
const origins = new Set((process.env.CLIENT_ORIGINS || 'http://localhost:3000,http://localhost:5000')
  .split(',').map(origin => origin.trim()).filter(Boolean));

function originAllowed(req, origin) {
  return Boolean(origin) && (origins.has(origin) || origin === req.protocol + '://' + req.host);
}

app.use('/api', cors((req, callback) => {
  callback(null, { origin: originAllowed(req, req.get('Origin')), credentials: true });
}));
app.use('/api', (req, res, next) => {
  const origin = req.get('Origin');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin && !originAllowed(req, origin)) {
    return res.status(403).json({ error: 'This origin is not allowed.' });
  }
  next();
});
const readJson = express.json({ limit: '40kb' });
app.use('/api', (req, res, next) => {
  if (req.method === 'POST' && req.path.replace(/\/$/, '') === '/projects') return next();
  return readJson(req, res, next);
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend server is running', timestamp: new Date().toISOString() });
});
app.use('/api/auth', auth);
app.use('/api/projects', cameras, projects);

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found.' }));
const clientBuild = path.join(__dirname, '..', 'client', 'build');
app.get('/admin', (req, res, next) => {
  res.sendFile('index.html', { root: clientBuild }, error => {
    if (error && error.code === 'ENOENT') return next();
    if (error) next(error);
  });
});
app.use(express.static(clientBuild));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'The request is too large.' });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request data.' });
  console.error('API request failed', error.name, error.code || '');
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

async function startServer() {
  if ((process.env.JWT_SECRET || '').length < 32) {
    throw new Error('Set JWT_SECRET to at least 32 characters.');
  }
  await connectDB();
  await Promise.all([Account.init(), Challenge.init(), Session.init(), Project.init()]);
  startNotifications();
  const port = process.env.PORT || 5000;
  const host = localRegistrationEnabled() ? '127.0.0.1' : undefined;
  app.listen(port, host, () => console.log('Server running on port ' + port));
}

if (require.main === module) {
  startServer().catch(error => {
    console.error('Server startup failed:', error.message);
    process.exitCode = 1;
    require('mongoose').disconnect();
  });
}

module.exports = app;
