// The only HenrikDev requests the browser may make through our server (Node or Cloudflare Worker).
// /api/h/<kind>/<parts...>  ->  HenrikDev URL. The API key is added by the server, never sent to the browser.
const BASE = 'https://api.henrikdev.xyz/valorant';
const REGIONS = new Set(['eu', 'na', 'ap', 'kr', 'latam', 'br']);
const enc = encodeURIComponent;

const ROUTES = {
  account: { args: ['name', 'tag'], url: (n, t) => `/v2/account/${enc(n)}/${enc(t)}` },
  mmr: { args: ['region', 'name', 'tag'], url: (r, n, t) => `/v3/mmr/${r}/pc/${enc(n)}/${enc(t)}` },
  history: { args: ['region', 'name', 'tag'], url: (r, n, t) => `/v1/stored-mmr-history/${r}/${enc(n)}/${enc(t)}` },
  matches: { args: ['region', 'name', 'tag'], url: (r, n, t) => `/v4/matches/${r}/pc/${enc(n)}/${enc(t)}?mode=competitive&size=10` },
};

// Returns { url, kind } or null when the path is not an allowed lookup.
export function henrikRoute(pathname) {
  let parts;
  try {
    parts = pathname.split('/').slice(3).map(decodeURIComponent); // ['', 'api', 'h', kind, ...]
  } catch {
    return null;
  }
  const [kind, ...args] = parts;
  const route = Object.hasOwn(ROUTES, kind) ? ROUTES[kind] : null;
  if (!route || args.length !== route.args.length) return null;
  for (const [i, name] of route.args.entries()) {
    const v = args[i];
    if (name === 'region' ? !REGIONS.has(v) : !v || v.length > (name === 'name' ? 32 : 16)) return null;
  }
  return { kind, url: BASE + route.url(...args) };
}
