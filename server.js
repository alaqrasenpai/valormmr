// Local server: serves the site, forwards lookups to HenrikDev with your key (same routes as the
// Cloudflare Worker in worker/index.js), and powers the live match page from the game on this PC.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { henrikRoute } from './lib/routes.js';
import { getLiveState } from './lib/live.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');

// Minimal .env loader (no dependencies)
const envFile = path.join(ROOT, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const API_KEY = process.env.HENRIK_API_KEY || '';
const PORT = Number(process.env.PORT) || 3000;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
};

function send(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

/* ---------------- visitors ---------------- */
const forwarded = (req) => req.headers['x-forwarded-for'] || req.headers['cf-connecting-ip'] || req.headers.forwarded;
const isLoopback = (req) => /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress || '');

// The live page exposes the Riot account signed in on this machine, so it is only
// answered for a browser on this machine - never through a domain, proxy or tunnel.
const isLocalVisitor = (req) =>
  isLoopback(req) && !forwarded(req) && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host || '');

// If this server is ever exposed, every visitor shares one key (30 requests/min, 4 per lookup).
const LOOKUPS_PER_MIN = 6;
const visitors = new Map(); // ip -> { start, count }
setInterval(() => {
  for (const [ip, v] of visitors) if (Date.now() - v.start > 60_000) visitors.delete(ip);
}, 60_000).unref();

function overLimit(req) {
  if (isLocalVisitor(req)) return false;
  const ip = req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress;
  let v = visitors.get(ip);
  if (!v || Date.now() - v.start > 60_000) visitors.set(ip, (v = { start: Date.now(), count: 0 }));
  return ++v.count > LOOKUPS_PER_MIN;
}

/* ---------------- HenrikDev proxy (60 s cache) ---------------- */
const cache = new Map(); // url -> { t, status, body }

async function proxy(req, res, pathname) {
  const route = henrikRoute(pathname);
  if (!route) return send(res, 400, { error: 'bad_id' });
  if (!API_KEY) return send(res, 503, { error: 'no_key' });
  if (route.kind === 'account' && overLimit(req)) return send(res, 429, { error: 'rate_limit' });

  for (const [k, v] of cache) if (Date.now() - v.t > 60_000) cache.delete(k);
  let hit = cache.get(route.url);
  if (!hit) {
    const upstream = await fetch(route.url, { headers: { Authorization: API_KEY, Accept: 'application/json' } });
    hit = { t: Date.now(), status: upstream.status, body: Buffer.from(await upstream.arrayBuffer()) };
    if (upstream.ok) cache.set(route.url, hit);
    else console.error(`[${upstream.status}] ${route.kind} ${pathname}`);
  }
  res.writeHead(hit.status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(hit.body);
}

/* ---------------- routes ---------------- */
async function handle(req, res) {
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { return send(res, 400, { error: 'bad_request' }); }

  if (url.pathname === '/api/status') return send(res, 200, { hasKey: !!API_KEY });
  if (url.pathname.startsWith('/api/h/')) return proxy(req, res, url.pathname);
  if (url.pathname === '/api/live') {
    if (!isLocalVisitor(req)) return send(res, 200, { state: 'remote' });
    try {
      return send(res, 200, await getLiveState());
    } catch (e) {
      console.error('[live]', e.code || '', e.message);
      return send(res, 200, { state: 'error', message: e.message });
    }
  }
  if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'not_found' });

  // static files
  const rel = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
  const file = path.join(PUBLIC, path.normalize(rel));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    console.error('[request]', e.message);
    if (!res.headersSent) send(res, 502, { error: 'api_error' });
    else res.end();
  });
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use — the server may already be running. Open http://localhost:${PORT} or change PORT in .env`);
  else console.error(e);
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`ValorMMR running on http://localhost:${PORT}`);
  if (!API_KEY) console.log('No HENRIK_API_KEY in .env — player search shows sample data only.');
});
