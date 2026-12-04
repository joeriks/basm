import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { buildManifest } from './build_manifest.mjs';

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_DIR = path.resolve('public');
const EXAMPLES_SRC_DIR = path.resolve('examples');
const EXAMPLES_PUB_DIR = path.resolve('public/examples');
const GAMES_PUB_DIR = path.resolve('public/games');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.bas': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const sseClients = new Set();
let suppressPublicWatchUntil = 0;

function broadcastEvent(payload) {
  const frame = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

function watchBasDir(dir, { library, rebuildManifest = false }) {
  if (!fs.existsSync(dir)) return;
  let timer = null;
  fs.watch(dir, (_event, filename) => {
    if (!filename || !filename.toLowerCase().endsWith('.bas')) return;
    if (!rebuildManifest && Date.now() < suppressPublicWatchUntil) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        if (rebuildManifest) {
          suppressPublicWatchUntil = Date.now() + 400;
          buildManifest({ quiet: true });
        }
        const id = filename.replace(/\.bas$/i, '').toLowerCase();
        broadcastEvent({ type: 'bas-changed', library, id, filename });
      } catch (err) {
        console.error('[hot-reload] manifest rebuild failed:', err.message);
      }
    }, 60);
  });
}

function setupHotReloadWatchers() {
  watchBasDir(EXAMPLES_SRC_DIR, { library: 'examples', rebuildManifest: true });
  watchBasDir(EXAMPLES_PUB_DIR, { library: 'examples' });
  watchBasDir(GAMES_PUB_DIR, { library: 'classic' });
}

setupHotReloadWatchers();

const keepAliveTimer = setInterval(() => {
  for (const res of sseClients) {
    try {
      res.write(': keepalive\n\n');
    } catch {
      sseClients.delete(res);
    }
  }
}, 25000);
keepAliveTimer.unref();

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/__dev/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    res.write('retry: 1000\n\n');
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  let relPath = decodeURIComponent(urlPath);
  if (relPath === '/') relPath = '/index.html';

  const resolved = path.resolve(PUBLIC_DIR, '.' + relPath);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(resolved, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const cacheHeader = ext === '.bas' || ext === '.json' ? 'no-store' : 'no-cache';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': cacheHeader,
    });
    fs.createReadStream(resolved).pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`WebAssembly BASIC terminal listening at http://${HOST}:${PORT}/`);
});
