import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAccount, getMmr, getMmrHistory, getMatches, ApiError } from './lib/henrik.js';
import { normalizeMmr, normalizeHistory, normalizeMatches, estimateHiddenMmr, frequentTeammates } from './lib/analyze.js';
import { initPlayers, rememberPlayer, suggest } from './lib/players.js';
import { getLiveState, demoLiveState } from './lib/live.js';
import { demoData } from './lib/demo.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

// Minimal .env loader (no dependencies)
const envFile = path.join(ROOT, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const API_KEY = process.env.HENRIK_API_KEY || '';
initPlayers(process.env.DATA_DIR || path.join(ROOT, 'data'), API_KEY);
const PORT = Number(process.env.PORT) || 3000;

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' };

function send(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

async function lookup(name, tag, region, demo) {
  let account, mmr, history, matches;
  if (demo) {
    ({ account, mmr, history, matches } = demoData(name, tag));
  } else {
    account = await getAccount(API_KEY, name, tag);
    region = region || account.data?.region || 'eu';
    [mmr, history, matches] = await Promise.all([
      getMmr(API_KEY, region, name, tag),
      getMmrHistory(API_KEY, region, name, tag).catch(() => ({ data: [] })),
      getMatches(API_KEY, region, name, tag).catch(() => ({ data: [] })),
    ]);
  }
  const a = account.data;
  const rank = normalizeMmr(mmr);
  const hist = normalizeHistory(history);
  const games = normalizeMatches(matches, a.puuid, hist);
  if (!demo) {
    rememberPlayer({ name: a.name, tag: a.tag, tier: rank.current.tier }, true);
    for (const m of games) for (const p of m.players) if (!p.isMe) rememberPlayer(p);
  }
  return {
    demo: !!demo,
    account: { name: a.name, tag: a.tag, region: region || a.region, level: a.account_level, card: a.card?.wide ?? a.card?.small ?? null, cardSmall: a.card?.small ?? null },
    ...rank,
    history: hist,
    matches: games,
    teammates: frequentTeammates(games),
    hiddenMmr: estimateHiddenMmr(rank.current, games, hist),
  };
}

// Other sites (GitHub Pages, your domain) allowed to call this API from the browser.
const ALLOWED_ORIGINS = new Set((process.env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean));

const REGIONS = new Set(['', 'eu', 'na', 'ap', 'kr', 'latam', 'br']);

// Every visitor shares one HenrikDev key (30 requests/min, up to 4 per lookup), so cap each visitor.
const LOOKUPS_PER_MIN = 6;
const visitors = new Map(); // ip -> { start, count }
setInterval(() => {
  for (const [ip, v] of visitors) if (Date.now() - v.start > 60_000) visitors.delete(ip);
}, 60_000).unref();

const forwarded = (req) => req.headers['x-forwarded-for'] || req.headers['cf-connecting-ip'] || req.headers.forwarded;
const isLoopback = (req) => /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress || '');

// The live page exposes the Riot account signed in on this machine, so it is only
// answered for a browser on this machine - never through a domain, proxy or tunnel.
const isLocalVisitor = (req) =>
  isLoopback(req) && !forwarded(req) && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host || '');

function overLimit(req) {
  if (isLocalVisitor(req)) return false;
  // Cloudflare (also in front of Render) sets cf-connecting-ip; other proxies append the client address last.
  const ip = req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress;
  let v = visitors.get(ip);
  if (!v || Date.now() - v.start > 60_000) visitors.set(ip, (v = { start: Date.now(), count: 0 }));
  return ++v.count > LOOKUPS_PER_MIN;
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    console.error('[request]', e.message);
    if (!res.headersSent) send(res, 500, { error: 'api_error' });
    else res.end();
  });
});

async function handle(req, res) {
  if (ALLOWED_ORIGINS.size) {
    res.setHeader('Vary', 'Origin');
    if (ALLOWED_ORIGINS.has(req.headers.origin)) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
  }
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { return send(res, 400, { error: 'bad_request' }); }

  if (url.pathname === '/api/player') {
    const riotId = (url.searchParams.get('id') || '').trim();
    const region = (url.searchParams.get('region') || '').trim().toLowerCase();
    const [name, tag] = riotId.split('#').map((s) => s?.trim());
    if (!name || !tag || name.length > 32 || tag.length > 16 || !REGIONS.has(region)) return send(res, 400, { error: 'bad_id' });
    if (overLimit(req)) return send(res, 429, { error: 'rate_limit' });
    const demo = url.searchParams.get('demo') === '1' || !API_KEY;
    try {
      return send(res, 200, await lookup(name, tag, region, demo));
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 500;
      console.error(`[${status}]`, e.message);
      return send(res, status, { error: status === 404 ? 'not_found' : status === 429 ? 'rate_limit' : status === 401 || status === 403 ? 'bad_key' : 'api_error', message: e.message });
    }
  }

  if (url.pathname === '/api/suggest') {
    return send(res, 200, suggest((url.searchParams.get('q') || '').slice(0, 50)));
  }

  if (url.pathname === '/api/live') {
    const demo = url.searchParams.get('demo');
    if (demo) return send(res, 200, demoLiveState(demo === 'pregame' ? 'pregame' : 'ingame'));
    if (!isLocalVisitor(req)) return send(res, 200, { state: 'remote' });
    try {
      return send(res, 200, await getLiveState());
    } catch (e) {
      console.error('[live]', e.code || '', e.message);
      return send(res, 200, { state: 'error', message: e.message });
    }
  }

  if (url.pathname === '/api/status') return send(res, 200, { hasKey: !!API_KEY });

  // static files
  const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const file = path.join(ROOT, 'public', path.normalize(rel));
  if (!file.startsWith(path.join(ROOT, 'public') + path.sep)) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
}

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use — the server may already be running. Open http://localhost:${PORT} or change PORT in .env`);
  else console.error(e);
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`ValorMMR running on http://localhost:${PORT}`);
  if (!API_KEY) console.log('No HENRIK_API_KEY in .env — running in DEMO mode (fake data).');
});
