// Thin client for the unofficial HenrikDev Valorant API (https://docs.henrikdev.xyz)
const BASE = 'https://api.henrikdev.xyz/valorant';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const cache = new Map(); // url -> { t, data }
const TTL = 60_000;

async function get(path, key, cacheIt = true) {
  const url = BASE + path;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < TTL) return hit.data;

  const res = await fetch(url, { headers: { Authorization: key, Accept: 'application/json' } });
  let body = null;
  try { body = await res.json(); } catch { /* non-json */ }

  if (!res.ok) {
    const msg = body?.errors?.[0]?.message || body?.message || res.statusText;
    throw new ApiError(res.status, msg);
  }
  if (cacheIt) {
    for (const [k, v] of cache) if (Date.now() - v.t >= TTL) cache.delete(k);
    cache.set(url, { t: Date.now(), data: body });
  }
  return body;
}

const enc = encodeURIComponent;

export function getAccount(key, name, tag) {
  return get(`/v2/account/${enc(name)}/${enc(tag)}`, key);
}

export function getMmr(key, region, name, tag) {
  return get(`/v3/mmr/${enc(region)}/pc/${enc(name)}/${enc(tag)}`, key);
}

export function getMmrHistory(key, region, name, tag) {
  return get(`/v1/stored-mmr-history/${enc(region)}/${enc(name)}/${enc(tag)}`, key);
}

// One request returns the whole board (up to 15,000 players), so it is not kept in the request cache.
export function getLeaderboard(key, region) {
  return get(`/v3/leaderboard/${enc(region)}/pc?size=15000`, key, false);
}

export function getMatches(key, region, name, tag, size = 10) {
  return get(`/v3/matches/${enc(region)}/${enc(name)}/${enc(tag)}?mode=competitive&size=${size}`, key);
}
