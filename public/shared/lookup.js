// Fetches a player through our proxy (/api/h/...) and builds the page data in the browser.
import { normalizeMmr, normalizeHistory, normalizeMatches, estimateHiddenMmr, frequentTeammates } from './analyze.js';
import { demoData } from './demo.js';
import { API_BASE } from './config.js';

export class LookupError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

const STATUS_CODES = { 404: 'not_found', 429: 'rate_limit', 401: 'bad_key', 403: 'bad_key', 503: 'no_key', 400: 'bad_id' };

async function api(kind, ...parts) {
  let res;
  try {
    res = await fetch(`${API_BASE}/api/h/${kind}/${parts.map(encodeURIComponent).join('/')}`);
  } catch {
    throw new LookupError('no_server');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new LookupError(body?.error || STATUS_CODES[res.status] || 'api_error', body?.errors?.[0]?.message);
  if (!body) throw new LookupError('no_server');
  return body;
}

export async function lookupPlayer(name, tag, region, demo) {
  let account, mmr, history, matches;
  if (demo) {
    ({ account, mmr, history, matches } = demoData(name, tag));
  } else {
    account = await api('account', name, tag);
    region = region || account.data?.region || 'eu';
    [mmr, history, matches] = await Promise.all([
      api('mmr', region, name, tag),
      api('history', region, name, tag).catch(() => ({ data: [] })),
      api('matches', region, name, tag).catch(() => ({ data: [] })),
    ]);
  }
  const a = account.data;
  // Newer API versions return the player card as an id instead of image links.
  const card = typeof a.card === 'string'
    ? { wide: `https://media.valorant-api.com/playercards/${a.card}/wideart.png`, small: `https://media.valorant-api.com/playercards/${a.card}/smallart.png` }
    : a.card ?? {};
  const rank = normalizeMmr(mmr);
  const hist = normalizeHistory(history);
  const games = normalizeMatches(matches, a.puuid, hist);
  return {
    demo: !!demo,
    account: { name: a.name, tag: a.tag, region: region || a.region, level: a.account_level, card: card.wide ?? card.small ?? null, cardSmall: card.small ?? null },
    ...rank,
    history: hist,
    matches: games,
    teammates: frequentTeammates(games),
    hiddenMmr: estimateHiddenMmr(rank.current, games, hist),
  };
}
