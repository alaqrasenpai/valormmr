// Autocomplete without a server: names come from
//   1) idx/*.json  - every regional leaderboard (built by scripts/build-index.mjs, split by first letter)
//   2) players this browser has seen in looked-up matches (localStorage)
import { fold, shardFile } from './fold.js';
import { API_BASE } from './config.js';

const SEEN_KEY = 'valormmr.seen';
const SEEN_MAX = 3000;
const shards = new Map();

const prep = ([name, tag, tier]) => ({ name, tag, tier, fn: fold(name), ft: fold(tag) });

function loadShard(file) {
  if (!shards.has(file)) {
    shards.set(file, fetch(`${API_BASE}/${file}`).then((r) => (r.ok ? r.json() : [])).then((list) => list.map(prep)).catch(() => []));
  }
  return shards.get(file);
}

let seenCache = null;
function seen() {
  if (!seenCache) {
    try { seenCache = (JSON.parse(localStorage.getItem(SEEN_KEY)) || []).map(prep); } catch { seenCache = []; }
  }
  return seenCache;
}

export function rememberPlayers(players) {
  const map = new Map(seen().map((p) => [`${p.name}#${p.tag}`.toLowerCase(), p]));
  for (const p of players) if (p.name && p.tag) map.set(`${p.name}#${p.tag}`.toLowerCase(), prep([p.name, p.tag, p.tier ?? 0]));
  seenCache = [...map.values()].slice(-SEEN_MAX); // newest kept
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(seenCache.map((p) => [p.name, p.tag, p.tier]))); } catch { /* storage full */ }
}

// 0 = no match, higher = better
function score(p, name, tag) {
  let s = 0;
  if (!name) s = 1;
  else if (p.fn === name) s = 5;
  else if (p.fn.startsWith(name)) s = 4;
  else if (p.fn.includes(' ' + name)) s = 3;
  else if (p.fn.includes(name)) s = 2;
  if (tag != null) return s && p.ft.startsWith(tag) ? s + (p.ft === tag ? 0.5 : 0) : 0;
  return s || (p.ft.startsWith(name) ? 1 : 0);
}

export async function suggestNames(q, limit = 20) {
  const i = q.indexOf('#');
  const name = fold(i < 0 ? q : q.slice(0, i));
  const tag = i < 0 ? null : fold(q.slice(i + 1));
  if (!name && !tag) return [];

  // Any word of a name can match, so the name's shard is keyed by the first letter of each word.
  const first = name ? [...name.split(' ').pop()][0] : [...tag][0];
  const board = await loadShard(shardFile(name ? 'n' : 't', first));

  const hits = new Map();
  const add = (p, bonus) => {
    const s = score(p, name, tag);
    const key = `${p.name}#${p.tag}`.toLowerCase();
    if (s && !(hits.get(key)?.s > s * 10 + bonus)) hits.set(key, { p, s: s * 10 + bonus });
  };
  for (const p of seen()) add(p, 1);
  for (const p of board) add(p, 0);
  return [...hits.values()]
    .sort((a, b) => b.s - a.s || a.p.name.length - b.p.name.length)
    .slice(0, limit)
    .map(({ p }) => ({ name: p.name, tag: p.tag, tier: p.tier }));
}
