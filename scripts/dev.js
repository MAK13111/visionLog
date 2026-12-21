const { spawn } = require('node:child_process');
const path = require('node:path');

const root = path.join(__dirname, '..');
const isWindows = process.platform === 'win32';

const services = [
  { name: 'server', cwd: path.join(root, 'server'), args: ['run', 'dev'] },
  { name: 'client', cwd: path.join(root, 'client'), args: ['start'] },
];

const children = [];
let shuttingDown = false;

function stopProcessTree(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  if (isWindows) {
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  } else {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) stopProcessTree(child);
  process.exitCode = exitCode;
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

for (const service of services) {
  const cmd = isWindows ? (process.env.ComSpec || 'cmd.exe') : 'npm';
  const args = isWindows ? ['/d', '/s', '/c', 'npm', ...service.args] : service.args;
  const child = spawn(cmd, args, {
    cwd: service.cwd,
    stdio: 'inherit',
    detached: !isWindows,
  });

  child.on('error', error => {
    console.error(`[${service.name}] Failed to start: ${error.message}`);
    shutdown(1);
  });

  child.on('exit', (code, signal) => {
    if (shuttingDown) return;
    if (code && code !== 0) {
      console.error(`[${service.name}] Exited with code ${code}. Stopping other services.`);
      shutdown(code);
    } else if (signal) {
      shutdown(0);
    }
  });

  children.push(child);
}
