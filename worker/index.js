// Cloudflare Worker: serves the site (public/) and forwards allowed lookups to HenrikDev with the
// secret API key. Responses are streamed through untouched: parsing an 8 MB match list would
// exceed the free plan's 10 ms CPU limit, so all analysis happens in the visitor's browser.
import { henrikRoute } from '../lib/routes.js';

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

async function proxy(request, env, ctx, url) {
  const route = henrikRoute(url.pathname);
  if (!route) return json({ error: 'bad_id' }, 400);
  if (!env.HENRIK_API_KEY) return json({ error: 'no_key' }, 503);

  // Every visitor shares one key (30 requests/min, 4 per lookup): limit each visitor's lookups.
  if (route.kind === 'account' && env.LOOKUPS) {
    const { success } = await env.LOOKUPS.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' });
    if (!success) return json({ error: 'rate_limit' }, 429);
  }

  const cache = caches.default;
  const cacheKey = new Request(url.origin + url.pathname);
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  const upstream = await fetch(route.url, { headers: { Authorization: env.HENRIK_API_KEY, Accept: 'application/json' } });
  const res = new Response(upstream.body, {
    status: upstream.status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': upstream.ok ? 'public, max-age=60' : 'no-store' },
  });
  if (upstream.ok) ctx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}

// The site on GitHub Pages (another origin) may read these responses.
function withCors(res, request, env) {
  const origin = request.headers.get('Origin');
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return res;
  const out = new Response(res.body, res);
  out.headers.set('Access-Control-Allow-Origin', origin);
  out.headers.append('Vary', 'Origin');
  return out;
}

export default {
  async fetch(request, env, ctx) {
    return withCors(await route(request, env, ctx), request, env);
  },
};

async function route(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname === '/api/status') return json({ hasKey: !!env.HENRIK_API_KEY });
  // The live page reads the game on the player's own PC; a hosted site never can.
  if (url.pathname === '/api/live') return json({ state: 'remote' });
  if (url.pathname.startsWith('/api/h/')) return proxy(request, env, ctx, url);
  if (url.pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404);
  return env.ASSETS.fetch(request);
}
