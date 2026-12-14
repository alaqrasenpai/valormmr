// Builds the "live match" view: who is in your agent select / match, their ranks and parties.
import {
  getSession, getPregame, getCoregame, getNames, getPlayerMmr, getPresences, LocalError,
} from './riotLocal.js';
import { tierName, tierIcon } from './ranks.js';

/* ---------------- static content (agents, maps, seasons) ---------------- */
let agents = null, maps = null;
async function loadAssets() {
  if (agents && maps) return;
  const [a, m] = await Promise.all([
    fetch('https://valorant-api.com/v1/agents?isPlayableCharacter=true').then((r) => r.json()),
    fetch('https://valorant-api.com/v1/maps').then((r) => r.json()),
  ]);
  agents = Object.fromEntries(a.data.map((x) => [x.uuid.toLowerCase(), { name: x.displayName, icon: x.displayIcon }]));
  maps = Object.fromEntries(m.data.map((x) => [x.mapUrl, { name: x.displayName, image: x.listViewIcon || x.splash }]));
}

let seasons = null; // { current, byId: { id: { label, start } } }
async function loadSeasons() {
  if (seasons && Date.now() - seasons.t < 3600_000) return seasons;
  const r = await fetch('https://valorant-api.com/v1/seasons').then((x) => x.json());
  const list = r.data;
  const byUuid = Object.fromEntries(list.map((x) => [x.uuid, x]));
  const byId = {};
  for (const s of list.filter((x) => x.type === 'EAresSeasonType::Act')) {
    const ep = byUuid[s.parentUuid];
    const epName = ep?.displayName ?? '';
    // Old naming: "EPISODE 9" -> E9 ; new naming (2025+): "V25" -> V25
    const epLabel = /^V\d+/i.test(epName) ? epName.toUpperCase() : `E${epName.match(/\d+/)?.[0] ?? '?'}`;
    const actNum = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 }[s.displayName?.split(' ').pop()] ?? s.displayName?.match(/\d+/)?.[0] ?? '?';
    byId[s.uuid.toLowerCase()] = { label: `${epLabel}A${actNum}`, start: new Date(s.startTime).getTime(), end: new Date(s.endTime).getTime() };
  }
  const now = Date.now();
  const current = Object.entries(byId).find(([, v]) => v.start <= now && now < v.end)?.[0] ?? null;
  seasons = { current, byId, t: Date.now() };
  return seasons;
}

const EP5_START = Date.UTC(2022, 5, 22); // Ascendant added: older tier ids >= 21 shift by +3

/* ---------------- rank lookups (cached, rate-limited, non-blocking) ---------------- */
const rankCache = new Map(); // puuid -> { t, data }
const queue = [];
let running = 0;

function parseMmr(mmr) {
  const comp = mmr?.QueueSkills?.competitive?.SeasonalInfoBySeasonID ?? {};
  const cur = seasons.current ? comp[seasons.current] ?? comp[seasons.current.toUpperCase()] : null;
  let peak = { tier: 0, season: '' };
  let prev = null;
  const entries = Object.values(comp)
    .map((s) => ({ s, meta: seasons.byId[String(s.SeasonID).toLowerCase()] }))
    .filter((x) => x.meta)
    .sort((a, b) => b.meta.start - a.meta.start);

  for (const { s, meta } of entries) {
    for (const t of Object.keys(s.WinsByTier ?? {})) {
      let tier = Number(t);
      if (meta.start < EP5_START && tier >= 21) tier += 3;
      if (tier > peak.tier) peak = { tier, season: meta.label };
    }
    if (!prev && String(s.SeasonID).toLowerCase() !== seasons.current && s.NumberOfGames > 0) {
      let tier = s.CompetitiveTier;
      if (meta.start < EP5_START && tier >= 21) tier += 3;
      prev = { tier, season: meta.label };
    }
  }

  const games = cur?.NumberOfGames ?? 0;
  const wins = cur?.NumberOfWinsWithPlacements ?? cur?.NumberOfWins ?? 0;
  const last = mmr?.LatestCompetitiveUpdate;
  return {
    tier: cur?.CompetitiveTier ?? 0,
    rr: cur?.RankedRating ?? 0,
    games, wins, winRate: games ? Math.round((wins / games) * 100) : null,
    lastChange: last && last.QueueID === 'competitive' ? last.RankedRatingEarned : null,
    peak, prev,
  };
}

function pump(s) {
  while (running < 2 && queue.length) {
    const puuid = queue.shift();
    running++;
    getPlayerMmr(s, puuid)
      .then((m) => rankCache.set(puuid, { t: Date.now(), data: parseMmr(m) }))
      .catch((e) => { if (e.code !== 'rate_limit') rankCache.set(puuid, { t: Date.now(), data: null, error: true }); })
      .finally(() => { running--; setTimeout(() => pump(s), 350); });
  }
}

function requestRank(s, puuid) {
  const hit = rankCache.get(puuid);
  if (hit && Date.now() - hit.t < 10 * 60_000) return hit;
  if (!queue.includes(puuid)) queue.push(puuid);
  pump(s);
  return hit ?? null; // stale value (if any) until refreshed
}

/* ---------------- names / parties ---------------- */
const nameCache = new Map();
async function resolveNames(s, puuids) {
  const missing = puuids.filter((p) => !nameCache.has(p));
  if (missing.length) {
    const res = (await getNames(s, missing).catch(() => null)) ?? [];
    for (const n of res) nameCache.set(n.Subject, { name: n.GameName, tag: n.TagLine });
  }
}

/* ---------------- main ---------------- */
let lastMatchId = null;

export async function getLiveState() {
  let s;
  try {
    s = await getSession();
  } catch (e) {
    return { state: e.code || 'no_client', message: e.message };
  }
  await Promise.all([loadAssets(), loadSeasons()]);

  let phase = 'menus', match = null;
  try {
    match = await getCoregame(s);
    if (match) phase = 'ingame';
    else {
      match = await getPregame(s);
      if (match) phase = 'pregame';
    }
  } catch (e) {
    if (e instanceof LocalError && e.code === 'auth') return { state: 'loading', message: 'refreshing session' };
    throw e;
  }

  if (phase === 'menus') {
    const me = requestRank(s, s.puuid);
    await resolveNames(s, [s.puuid]);
    return { state: 'menus', region: s.region, me: { ...nameCache.get(s.puuid), rank: decorate(me?.data) } };
  }

  if (match.MatchID !== lastMatchId) { lastMatchId = match.MatchID; }

  // Normalize players
  let raw;
  if (phase === 'pregame') {
    raw = (match.AllyTeam?.Players ?? []).map((p) => ({
      puuid: p.Subject, team: 'ally', agentId: p.CharacterID,
      locked: p.CharacterSelectionState === 'locked', identity: p.PlayerIdentity,
    }));
  } else {
    const myTeam = match.Players.find((p) => p.Subject === s.puuid)?.TeamID;
    raw = match.Players.map((p) => ({
      puuid: p.Subject, team: p.TeamID === myTeam ? 'ally' : 'enemy', agentId: p.CharacterID,
      locked: true, identity: p.PlayerIdentity,
    }));
  }
  const puuids = raw.map((p) => p.puuid);
  const [presences] = await Promise.all([getPresences(s).catch(() => ({})), resolveNames(s, puuids)]);

  // parties: 0 = my party, 1..n = other premades
  const partyOf = (id) => presences[id]?.partyId ?? null;
  const sizes = {};
  for (const id of puuids) { const pid = partyOf(id); if (pid) sizes[pid] = (sizes[pid] || 0) + 1; }
  const idx = {};
  const myParty = partyOf(s.puuid);
  if (myParty && sizes[myParty] > 1) idx[myParty] = 0;
  let next = 1;
  for (const id of puuids) { const pid = partyOf(id); if (pid && sizes[pid] > 1 && idx[pid] == null) idx[pid] = next++; }

  let pending = 0;
  const players = raw.map((p) => {
    const party = partyOf(p.puuid) != null ? idx[partyOf(p.puuid)] ?? null : null;
    const isMe = p.puuid === s.puuid;
    // Respect Riot's "Hide my name" (incognito): only reveal for yourself and your own party, like the game does.
    const hidden = !!p.identity?.Incognito && !isMe && party !== 0;
    const nm = nameCache.get(p.puuid);
    const r = requestRank(s, p.puuid);
    if (!r) pending++;
    const agent = agents[String(p.agentId || '').toLowerCase()];
    return {
      isMe, team: p.team, party, hidden,
      name: hidden ? null : nm?.name ?? null, tag: hidden ? null : nm?.tag ?? null,
      level: p.identity?.HideAccountLevel && !isMe ? null : p.identity?.AccountLevel ?? null,
      agent: agent?.name ?? null, agentIcon: agent?.icon ?? null, locked: p.locked,
      rank: decorate(r?.data), rankError: !!r?.error,
    };
  });

  const teamAvg = (t) => {
    const tiers = players.filter((p) => p.team === t && p.rank?.tier >= 3).map((p) => p.rank.tier);
    if (!tiers.length) return null;
    const avg = tiers.reduce((a, b) => a + b, 0) / tiers.length;
    return { tier: Math.round(avg), value: Math.round(avg * 10) / 10, name: tierName(Math.round(avg)), icon: tierIcon(Math.round(avg)) };
  };

  const mapInfo = maps[match.MapID] ?? null;
  return {
    state: phase,
    region: s.region,
    matchId: match.MatchID,
    map: mapInfo?.name ?? match.MapID?.split('/').pop() ?? '',
    mapImage: mapInfo?.image ?? null,
    queue: match.QueueID || match.MatchmakingData?.QueueID || '',
    pending,
    players: players.sort((a, b) => (a.team === b.team ? (b.rank?.tier ?? 0) - (a.rank?.tier ?? 0) : a.team === 'ally' ? -1 : 1)),
    allyAvg: teamAvg('ally'),
    enemyAvg: teamAvg('enemy'),
  };
}

function decorate(r) {
  if (!r) return null;
  return {
    ...r,
    name: tierName(r.tier), icon: tierIcon(r.tier),
    peak: { ...r.peak, name: tierName(r.peak.tier), icon: tierIcon(r.peak.tier) },
    prev: r.prev ? { ...r.prev, name: tierName(r.prev.tier), icon: tierIcon(r.prev.tier) } : null,
  };
}

/* ---------------- demo ---------------- */
export function demoLiveState(phase = 'ingame') {
  const A = [
    ['Jett', 'add6443a-41bd-e414-f6ad-e58d267f4e95'], ['Omen', '8e253930-4c05-31dd-1b6c-968525494517'],
    ['Sova', '320b2a48-4d9b-a075-30f1-1f93a9b638fa'], ['Killjoy', '1e58de9c-4950-5125-93e9-a0aee9f98746'],
    ['Skye', '6f2a04ca-43e0-be17-7f36-b3908627744d'], ['Raze', 'f94c3b30-42be-e959-889c-5aa313dba261'],
    ['Cypher', '117ed9e3-49f3-6512-3ccf-0cada7e3823b'], ['Sage', '569fdd95-4d10-43ab-ca70-79becc718b46'],
    ['Reyna', 'a3bfb853-43b2-7238-a4f1-ad90e9e46bcc'], ['Clove', '1dbf2edd-4729-0984-3115-daa5eed44993'],
  ];
  const tiers = [16, 15, 17, 14, 16, 18, 15, 16, 14, 17];
  const parties = [0, 0, null, null, null, 1, 1, null, 2, 2];
  const players = A.map(([agent, id], i) => {
    const t = tiers[i];
    const team = i < 5 ? 'ally' : 'enemy';
    if (phase === 'pregame' && team === 'enemy') return null;
    const hidden = i === 7;
    const g = 30 + i * 7;
    return {
      isMe: i === 0, team, party: parties[i], hidden,
      name: hidden ? null : i === 0 ? 'You' : `Player${i}`, tag: hidden ? null : `${1000 + i}`,
      level: i === 4 ? null : 40 + i * 37,
      agent, agentIcon: `https://media.valorant-api.com/agents/${id}/displayicon.png`, locked: phase === 'ingame' || i % 2 === 0,
      rank: decorate({
        tier: t, rr: (i * 23) % 100, games: g, wins: Math.round(g * (0.42 + i * 0.02)), winRate: Math.round((0.42 + i * 0.02) * 100),
        lastChange: i % 3 === 0 ? -16 : 21, peak: { tier: t + 2, season: 'E9A2' }, prev: { tier: t - 1, season: 'E10A6' },
      }),
    };
  }).filter(Boolean);
  const avg = (team) => {
    const ts = players.filter((p) => p.team === team).map((p) => p.rank.tier);
    if (!ts.length) return null;
    const v = ts.reduce((a, b) => a + b, 0) / ts.length;
    return { tier: Math.round(v), value: Math.round(v * 10) / 10, name: tierName(Math.round(v)), icon: tierIcon(Math.round(v)) };
  };
  return {
    demo: true, state: phase, region: 'eu', matchId: 'demo', map: 'Ascent',
    mapImage: 'https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/listviewicon.png',
    queue: 'competitive', pending: 0, players, allyAvg: avg('ally'), enemyAvg: avg('enemy'),
  };
}
