// Talks to the Riot Client running on THIS machine (same approach as VRY / tracker live apps).
// Read-only: it never touches game files or memory, it only calls the client's local API
// and Riot's game services with the user's own session tokens.
import https from 'node:https';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const LOCALAPPDATA = process.env.LOCALAPPDATA || '';
const LOCKFILE = path.join(LOCALAPPDATA, 'Riot Games', 'Riot Client', 'Config', 'lockfile');
const GAME_LOG = path.join(LOCALAPPDATA, 'VALORANT', 'Saved', 'Logs', 'ShooterGame.log');

// Constant used by the game client itself (base64 JSON describing a Windows PC)
const CLIENT_PLATFORM = 'ew0KCSJwbGF0Zm9ybVR5cGUiOiAiUEMiLA0KCSJwbGF0Zm9ybU9TIjogIldpbmRvd3MiLA0KCSJwbGF0Zm9ybU9TVmVyc2lvbiI6ICIxMC4wLjE5MDQyLjEuMjU2LjY0Yml0IiwNCgkicGxhdGZvcm1DaGlwc2V0IjogIlVua25vd24iDQp9';

export class LocalError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

// The local client uses a self-signed certificate; only this agent (127.0.0.1 only) skips verification.
const localAgent = new https.Agent({ rejectUnauthorized: false });

function localRequest(port, password, pathname) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      host: '127.0.0.1', port, path: pathname, method: 'GET', agent: localAgent,
      headers: { Authorization: 'Basic ' + Buffer.from(`riot:${password}`).toString('base64') },
      timeout: 4000,
    }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => {
        if (res.statusCode >= 400) return reject(new LocalError('local_http', `local ${pathname} -> ${res.statusCode}`));
        try { resolve(JSON.parse(body)); } catch { resolve(null); }
      });
    });
    req.on('timeout', () => req.destroy(new LocalError('no_client', 'local client timeout')));
    req.on('error', (e) => reject(e instanceof LocalError ? e : new LocalError('no_client', e.message)));
    req.end();
  });
}

/* ---------------- Session (lockfile, tokens, region, version) ---------------- */
let session = null; // { port, password, puuid, accessToken, entitlement, region, shard, version, t }

async function readLockfile() {
  try {
    const [, , port, password] = (await readFile(LOCKFILE, 'utf8')).split(':');
    return { port: Number(port), password };
  } catch {
    throw new LocalError('no_client', 'Riot Client is not running');
  }
}

async function detectRegion(port, password) {
  // 1) Game log contains the GLZ url the client uses
  try {
    const log = await readFile(GAME_LOG, 'utf8');
    const m = log.match(/https:\/\/glz-([a-z0-9]+)-1\.([a-z0-9]+)\.a\.pvp\.net/);
    if (m) return { region: m[1], shard: m[2] };
  } catch { /* no log yet */ }
  // 2) Launch arguments of the running VALORANT session
  try {
    const sessions = await localRequest(port, password, '/product-session/v1/external-sessions');
    for (const s of Object.values(sessions ?? {})) {
      const arg = (s.launchConfiguration?.arguments ?? []).find((a) => a.startsWith('-ares-deployment='));
      if (arg) {
        const region = arg.split('=')[1];
        const shard = region === 'latam' || region === 'br' ? 'na' : region;
        return { region, shard };
      }
    }
  } catch { /* ignore */ }
  throw new LocalError('no_region', 'Could not detect region — start VALORANT once');
}

async function detectVersion() {
  try {
    const log = await readFile(GAME_LOG, 'utf8');
    const m = log.match(/CI server version: (release-[\w.-]+)/);
    if (m) {
      // log: release-13.11-shipping-8-6022148  -> header: release-13.11-shipping-8-6022148
      return m[1];
    }
  } catch { /* ignore */ }
  const r = await fetch('https://valorant-api.com/v1/version');
  return (await r.json()).data.riotClientVersion;
}

export async function getSession() {
  const lock = await readLockfile();
  const fresh = session && session.port === lock.port && Date.now() - session.t < 4 * 60_000;
  if (fresh) return session;

  let ent;
  try {
    ent = await localRequest(lock.port, lock.password, '/entitlements/v1/token');
  } catch (e) {
    // Port answers but endpoint is missing => client runs in background without a signed-in session
    if (e.code === 'local_http') throw new LocalError('not_logged_in', 'Riot Client is running but not signed in');
    throw new LocalError('no_client', 'Riot Client is not running');
  }
  if (!ent?.accessToken) throw new LocalError('not_logged_in', 'Not logged in to the Riot Client');

  const keep = session && session.port === lock.port ? session : {};
  const { region, shard } = keep.region ? keep : await detectRegion(lock.port, lock.password);
  const version = keep.version || await detectVersion();

  session = {
    port: lock.port, password: lock.password,
    puuid: ent.subject, accessToken: ent.accessToken, entitlement: ent.token,
    region, shard, version, t: Date.now(),
  };
  return session;
}

export function localGet(s, pathname) {
  return localRequest(s.port, s.password, pathname);
}

/* ---------------- Riot remote services (glz / pd / shared) ---------------- */
function headers(s) {
  return {
    Authorization: `Bearer ${s.accessToken}`,
    'X-Riot-Entitlements-JWT': s.entitlement,
    'X-Riot-ClientPlatform': CLIENT_PLATFORM,
    'X-Riot-ClientVersion': s.version,
    'Content-Type': 'application/json',
  };
}

async function remote(s, url, init = {}) {
  const res = await fetch(url, { ...init, headers: { ...headers(s), ...(init.headers || {}) } });
  if (res.status === 404) return null;
  if (res.status === 429) throw new LocalError('rate_limit', 'Riot rate limit');
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    session = null; // token expired -> refresh next poll
    throw new LocalError('auth', `${url} -> ${res.status}`);
  }
  if (!res.ok) throw new LocalError('remote_http', `${url} -> ${res.status}`);
  return res.json();
}

const glz = (s, p) => remote(s, `https://glz-${s.region}-1.${s.shard}.a.pvp.net${p}`);
const pd = (s, p, init) => remote(s, `https://pd.${s.shard}.a.pvp.net${p}`, init);
const shared = (s, p) => remote(s, `https://shared.${s.shard}.a.pvp.net${p}`);

export async function getPregame(s) {
  const p = await glz(s, `/pregame/v1/players/${s.puuid}`);
  if (!p?.MatchID) return null;
  return glz(s, `/pregame/v1/matches/${p.MatchID}`);
}

export async function getCoregame(s) {
  const p = await glz(s, `/core-game/v1/players/${s.puuid}`);
  if (!p?.MatchID) return null;
  return glz(s, `/core-game/v1/matches/${p.MatchID}`);
}

export function getNames(s, puuids) {
  return pd(s, '/name-service/v2/players', { method: 'PUT', body: JSON.stringify(puuids) });
}

export function getPlayerMmr(s, puuid) {
  return pd(s, `/mmr/v1/players/${puuid}`);
}

let seasonCache = null;
export async function getCurrentSeason(s) {
  if (seasonCache && Date.now() - seasonCache.t < 3600_000) return seasonCache.id;
  const content = await shared(s, '/content-service/v3/content');
  const act = (content?.Seasons ?? []).find((x) => x.IsActive && x.Type === 'act');
  seasonCache = { id: act?.ID ?? null, t: Date.now() };
  return seasonCache.id;
}

// Presences of players visible to the chat service (everyone in your current game).
// Used only for party detection.
export async function getPresences(s) {
  const data = await localGet(s, '/chat/v4/presences');
  const out = {};
  for (const p of data?.presences ?? []) {
    if (p.product !== 'valorant' || !p.private) continue;
    try {
      const priv = JSON.parse(Buffer.from(p.private, 'base64').toString('utf8'));
      out[p.puuid] = {
        partyId: priv.partyId ?? priv.partyPresenceData?.partyId ?? null,
        state: priv.sessionLoopState ?? priv.matchPresenceData?.sessionLoopState ?? null,
      };
    } catch { /* not JSON */ }
  }
  return out;
}
