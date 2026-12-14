// Name index behind the search autocomplete. HenrikDev has no "search by partial name"
// endpoint, so names come from two places:
//   1) seen players  - everyone searched for, plus everyone in their matches (players.json)
//   2) leaderboards  - every named Immortal+ player in all regions, refreshed daily (leaderboard.json)
import { readFileSync, writeFile, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { getLeaderboard } from './henrik.js';

const REGIONS = ['eu', 'na', 'ap', 'kr', 'latam', 'br'];
const DAY = 24 * 3600_000;

let dir = null;
const seen = new Map();   // "name#tag" lowercase -> { name, tag, tier, seen, searched, fn, ft }
let boards = {};          // region -> { t, players: [[name, tag, tier], ...] }
let boardIndex = new Map(); // same keys as `seen`
let saveTimer = null;

const keyOf = (name, tag) => `${name}#${tag}`.toLowerCase();

// Fold case, accents, stylised letters and common Cyrillic/Greek look-alikes, so "cnc" finds "сnс".
const LOOKALIKE = { а: 'a', с: 'c', е: 'e', о: 'o', р: 'p', х: 'x', у: 'y', і: 'i', ѕ: 's', к: 'k', м: 'm', т: 't', в: 'b', н: 'h', ο: 'o', α: 'a', ı: 'i', ø: 'o', ł: 'l', đ: 'd', æ: 'ae', ß: 'ss' };
export function fold(s) {
  return String(s).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/./gu, (c) => LOOKALIKE[c] ?? c).replace(/\s+/g, ' ').trim();
}
const withFold = (p) => ({ ...p, fn: fold(p.name), ft: fold(p.tag) });

function readJson(name, fallback) {
  const f = path.join(dir, name);
  if (!existsSync(f)) return fallback;
  try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return fallback; }
}
function save(name, data) {
  writeFile(path.join(dir, name), JSON.stringify(data), (e) => { if (e) console.error('[index] save failed:', e.message); });
}

function rebuildBoardIndex() {
  const next = new Map();
  for (const b of Object.values(boards)) {
    for (const [name, tag, tier] of b.players) next.set(keyOf(name, tag), withFold({ name, tag, tier, searched: 0 }));
  }
  boardIndex = next;
}

export function initPlayers(dataDir, apiKey) {
  dir = dataDir;
  mkdirSync(dir, { recursive: true });
  for (const p of readJson('players.json', [])) seen.set(keyOf(p.name, p.tag), withFold(p));
  boards = readJson('leaderboard.json', {});
  rebuildBoardIndex();
  if (apiKey) {
    refreshLeaderboards(apiKey);
    setInterval(() => refreshLeaderboards(apiKey), 3600_000).unref(); // only fetches what is older than a day
  }
}

async function refreshLeaderboards(apiKey) {
  let changed = false;
  for (const region of REGIONS) {
    if (boards[region] && Date.now() - boards[region].t < DAY) continue;
    try {
      const list = (await getLeaderboard(apiKey, region)).data?.players ?? [];
      // Players who chose to be anonymous have no name here and are skipped.
      const players = list.filter((p) => p.name && p.tag && !p.is_anonymized).map((p) => [p.name, p.tag, p.tier ?? 0]);
      boards[region] = { t: Date.now(), players };
      changed = true;
    } catch (e) {
      console.error(`[index] leaderboard ${region}:`, e.message); // retried on the next hourly run
    }
  }
  if (changed) {
    rebuildBoardIndex();
    save('leaderboard.json', boards);
    console.log(`[index] ${seen.size + boardIndex.size} players available for autocomplete`);
  }
}

export function rememberPlayer({ name, tag, tier }, searched = false) {
  if (!name || !tag) return;
  const key = keyOf(name, tag);
  const old = seen.get(key);
  seen.set(key, withFold({ name, tag, tier: tier ?? old?.tier ?? 0, seen: Date.now(), searched: (old?.searched ?? 0) + (searched ? 1 : 0) }));
  saveTimer ??= setTimeout(() => {
    saveTimer = null;
    save('players.json', [...seen.values()].map(({ fn, ft, ...p }) => p));
  }, 1000);
}

// 0 = no match, higher = better
function matchScore(p, name, tag) {
  let s = 0;
  if (!name) s = 1;
  else if (p.fn === name) s = 5;
  else if (p.fn.startsWith(name)) s = 4;
  else if (p.fn.includes(' ' + name)) s = 3;
  else if (p.fn.includes(name)) s = 2;
  if (tag != null) return s && p.ft.startsWith(tag) ? s + (p.ft === tag ? 0.5 : 0) : 0;
  return s || (p.ft.startsWith(name) ? 1 : 0);
}

export function suggest(q, limit = 20) {
  const i = q.indexOf('#');
  const name = fold(i < 0 ? q : q.slice(0, i));
  const tag = i < 0 ? null : fold(q.slice(i + 1));
  if (!name && !tag) return [];

  const hits = [];
  const scan = (p, isSeen) => {
    const s = matchScore(p, name, tag);
    if (s) hits.push({ p, s: s * 1000 + Math.min(p.searched, 20) * 10 + (isSeen ? 5 : 0) });
  };
  for (const p of seen.values()) scan(p, true);
  for (const [key, p] of boardIndex) if (!seen.has(key)) scan(p, false);
  return hits
    .sort((a, b) => b.s - a.s || a.p.name.length - b.p.name.length)
    .slice(0, limit)
    .map(({ p }) => ({ name: p.name, tag: p.tag, tier: p.tier }));
}
