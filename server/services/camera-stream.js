const { spawn } = require('node:child_process');

const sessions = new Map();
let activeProcesses = 0;
const boundary = 'arobixframe';

function startVideo(url, live) {
  if (activeProcesses >= 12) return null;
  const args = [
    '-hide_banner', '-nostdin', '-loglevel', 'error', '-protocol_whitelist', 'tcp,tls',
    '-rtsp_transport', 'tcp', '-allowed_media_types', 'video', '-timeout', '7000000',
    ...(url.startsWith('rtsps:') ? ['-tls_verify', '1'] : []),
    '-threads', '2', '-i', url, '-map', '0:v:0', '-an', '-sn', '-dn',
    '-vf', (live ? 'fps=3,' : '') + 'scale=960:540:force_original_aspect_ratio=decrease:force_divisible_by=2',
    '-threads', '2', '-c:v', 'mjpeg', '-q:v', '5',
    ...(live ? ['-f', 'mpjpeg', '-boundary_tag', boundary] : ['-frames:v', '1', '-f', 'image2pipe']),
    'pipe:1',
  ];
  const { PATH, SystemRoot, TEMP, TMP, SSL_CERT_FILE, SSL_CERT_DIR } = process.env;
  const child = spawn(process.env.FFMPEG_PATH || 'ffmpeg', args, {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
    env: { PATH, SystemRoot, TEMP, TMP, SSL_CERT_FILE, SSL_CERT_DIR },
  });
  activeProcesses++;
  child.once('close', () => activeProcesses--);
  return child;
}

function testVideo(url, signal) {
  const child = startVideo(url, false);
  if (!child) return Promise.resolve('busy');
  return new Promise(resolve => {
    let result = 'unreachable';
    const timeout = setTimeout(stop, 12000);
    function stop() { child.kill('SIGKILL'); }
    child.stdout.once('data', data => {
      if (data[0] === 0xff && data[1] === 0xd8) result = 'ready';
      stop();
    });
    child.once('error', () => { result = 'unavailable'; });
    child.once('close', () => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', stop);
      resolve(result);
    });
    signal.addEventListener('abort', stop, { once: true });
    if (signal.aborted) stop();
  });
}

function stopProjectStreams(id, revision) {
  for (const [finish, connection] of sessions.get(id) || []) {
    if (connection === revision) finish(true);
  }
}

function openVideo(id, revision, url, res, canView) {
  const viewers = sessions.get(id) || new Map();
  const child = viewers.size < 3 && startVideo(url, true);
  if (!child) return res.status(429).json({ error: 'Camera viewer is busy. Try again shortly.' });
  sessions.set(id, viewers);
  viewers.set(finish, revision);
  let ended = false;
  let checking = false;
  let idle = setTimeout(finish, 12000);
  const interval = setInterval(async () => {
    if (ended || checking) return;
    checking = true;
    try {
      if (!await canView()) finish(true);
    } catch {
      finish(true);
    } finally {
      checking = false;
    }
  }, 1000);
  const maxDuration = setTimeout(finish, 15 * 60 * 1000);

  function finish(revoked = false) {
    if (ended) return;
    ended = true;
    clearTimeout(idle);
    clearTimeout(maxDuration);
    clearInterval(interval);
    viewers.delete(finish);
    if (!viewers.size) sessions.delete(id);
    child.stdout.unpipe(res);
    child.kill('SIGKILL');
    if (res.destroyed || res.writableEnded) return;
    if (revoked) return res.destroy();
    if (res.headersSent) return res.end();
    res.status(502).json({ error: 'The camera feed could not be opened.' });
  }

  res.once('close', () => finish(true));
  child.once('error', () => finish());
  child.once('close', () => finish());
  child.stdout.on('data', () => {
    clearTimeout(idle);
    idle = setTimeout(finish, 12000);
  });
  child.stdout.once('data', chunk => {
    child.stdout.pause();
    // Recheck consent after startup in case access closed while FFmpeg connected.
    Promise.resolve(canView()).then(allowed => {
      if (ended) return;
      if (!allowed) return finish(true);
      res.set({
        'Content-Type': 'multipart/x-mixed-replace; boundary=' + boundary,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Accel-Buffering': 'no',
      });
      if (res.write(chunk)) child.stdout.pipe(res);
      else res.once('drain', () => { if (!ended) child.stdout.pipe(res); });
    }).catch(() => finish(true));
  });
}

module.exports = { testVideo, openVideo, stopProjectStreams };
