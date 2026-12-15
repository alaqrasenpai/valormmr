// Builds the autocomplete index (public/idx/) from every region's leaderboard.
// Run before deploying (npm run deploy does it): node scripts/build-index.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fold, shardFile } from '../public/shared/fold.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'idx');
const REGIONS = ['eu', 'na', 'ap', 'kr', 'latam', 'br'];

let key = process.env.HENRIK_API_KEY;
if (!key && existsSync(path.join(ROOT, '.env'))) {
  key = readFileSync(path.join(ROOT, '.env'), 'utf8').match(/^\s*HENRIK_API_KEY\s*=\s*["']?([^"'\r\n]+)/m)?.[1];
}
if (!key) {
  console.warn('[index] No HENRIK_API_KEY: keeping the existing index.');
  process.exit(0);
}

const players = new Map();
for (const region of REGIONS) {
  const res = await fetch(`https://api.henrikdev.xyz/valorant/v3/leaderboard/${region}/pc?size=15000`, { headers: { Authorization: key } });
  if (!res.ok) { console.warn(`[index] ${region}: HTTP ${res.status}, skipped`); continue; }
  const list = (await res.json()).data?.players ?? [];
  let n = 0;
  for (const p of list) {
    if (!p.name || !p.tag || p.is_anonymized) continue; // anonymous players stay hidden
    const k = `${p.name}#${p.tag}`.toLowerCase();
    if (!players.has(k) || players.get(k)[2] < p.tier) players.set(k, [p.name, p.tag, p.tier ?? 0]);
    n++;
  }
  console.log(`[index] ${region}: ${n} players`);
}
if (!players.size) {
  console.warn('[index] Nothing fetched: keeping the existing index.');
  process.exit(0);
}

const files = new Map();
const put = (file, entry) => (files.get(file) ?? files.set(file, []).get(file)).push(entry);
for (const entry of players.values()) {
  const fn = fold(entry[0]) || entry[0].toLowerCase();
  for (const ch of new Set(fn.split(' ').filter(Boolean).map((w) => [...w][0]))) put(shardFile('n', ch), entry);
  const ft = fold(entry[1]) || entry[1].toLowerCase();
  if (ft) put(shardFile('t', [...ft][0]), entry);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const [file, list] of files) writeFileSync(path.join(ROOT, 'public', file), JSON.stringify(list));
writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({ built: new Date().toISOString(), players: players.size }));
console.log(`[index] ${players.size} players in ${files.size} files`);
