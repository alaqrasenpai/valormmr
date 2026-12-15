import { tierName, tierIcon, tierToElo, eloToTier, tierIdFromName } from './ranks.js';

const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const round1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

/* ---------------- MMR (current / peak / seasons) ---------------- */
export function normalizeMmr(raw) {
  const d = raw?.data ?? {};
  let current, peak, seasons = [];

  if (d.current) {
    // v3 shape
    const c = d.current;
    const tier = c.tier?.id ?? 0;
    current = { tier, rr: c.rr ?? 0, lastChange: c.last_change ?? 0, elo: c.elo ?? tierToElo(tier, c.rr) };
    peak = { tier: d.peak?.tier?.id ?? 0, season: d.peak?.season?.short ?? '' };
    seasons = (d.seasonal ?? []).map((s) => ({
      season: s.season?.short ?? '',
      tier: s.end_tier?.id ?? 0,
      wins: s.wins ?? 0,
      games: s.games ?? 0,
    }));
  } else {
    // v2 shape (fallback)
    const c = d.current_data ?? {};
    current = {
      tier: c.currenttier ?? 0, rr: c.ranking_in_tier ?? 0,
      lastChange: c.mmr_change_to_last_game ?? 0, elo: c.elo ?? null,
    };
    peak = { tier: d.highest_rank?.tier ?? 0, season: d.highest_rank?.season ?? '' };
    seasons = Object.entries(d.by_season ?? {})
      .filter(([, s]) => !s.error)
      .map(([k, s]) => ({
        season: k, tier: s.final_rank ?? tierIdFromName(s.final_rank_patched),
        wins: s.wins ?? 0, games: s.number_of_games ?? 0,
      }));
  }

  const dec = (o) => ({ ...o, name: tierName(o.tier), icon: tierIcon(o.tier) });
  seasons = seasons.filter((s) => s.games > 0 || s.tier > 2).map(dec).reverse();
  // newest first; season ids like e9a3 / s25a1 sort fine as strings mostly — keep API order reversed
  return { current: dec(current), peak: dec(peak), seasons };
}

/* ---------------- RR history ---------------- */
export function normalizeHistory(raw) {
  return (raw?.data ?? []).map((h) => ({
    matchId: h.match_id,
    date: h.date,
    map: h.map?.name ?? '',
    season: h.season?.short ?? '',
    tier: h.tier?.id ?? 0,
    tierName: tierName(h.tier?.id ?? 0),
    rr: h.ranking_in_tier ?? 0,
    change: h.last_mmr_change ?? 0,
    elo: h.elo ?? tierToElo(h.tier?.id, h.ranking_in_tier),
  }));
}

/* ---------------- Matches ---------------- */
function normalizeMatch(m, puuid) {
  const md = m.metadata ?? {};
  let players, teamsWon, myTeam, roundsPlayed, score;

  if (m.players?.all_players) {
    // v3 shape
    players = m.players.all_players.map((p) => ({
      puuid: p.puuid, name: p.name, tag: p.tag,
      team: String(p.team).toLowerCase(),
      tier: p.currenttier ?? 0, party: p.party_id ?? null,
      agent: p.character, agentIcon: p.assets?.agent?.small,
      k: p.stats?.kills ?? 0, d: p.stats?.deaths ?? 0, a: p.stats?.assists ?? 0,
      score: p.stats?.score ?? 0,
      hs: p.stats?.headshots ?? 0, bs: p.stats?.bodyshots ?? 0, ls: p.stats?.legshots ?? 0,
      dmg: p.damage_made ?? 0,
    }));
    roundsPlayed = md.rounds_played ?? 0;
    const t = m.teams ?? {};
    teamsWon = { red: t.red?.has_won, blue: t.blue?.has_won };
    score = { red: t.red?.rounds_won ?? 0, blue: t.blue?.rounds_won ?? 0 };
  } else {
    // v4 shape
    players = (m.players ?? []).map((p) => ({
      puuid: p.puuid, name: p.name, tag: p.tag,
      team: String(p.team_id).toLowerCase(),
      tier: p.tier?.id ?? 0, party: p.party_id ?? null,
      agent: p.agent?.name, agentIcon: p.agent?.id ? `https://media.valorant-api.com/agents/${p.agent.id}/displayicon.png` : null,
      k: p.stats?.kills ?? 0, d: p.stats?.deaths ?? 0, a: p.stats?.assists ?? 0,
      score: p.stats?.score ?? 0,
      hs: p.stats?.headshots ?? 0, bs: p.stats?.bodyshots ?? 0, ls: p.stats?.legshots ?? 0,
      dmg: p.stats?.damage?.dealt ?? 0,
    }));
    teamsWon = {}; score = {};
    for (const t of m.teams ?? []) {
      const id = String(t.team_id).toLowerCase();
      teamsWon[id] = t.won; score[id] = t.rounds?.won ?? 0;
    }
    roundsPlayed = Object.values(score).reduce((s, x) => s + x, 0);
  }

  const me = players.find((p) => p.puuid === puuid);
  if (!me) return null;
  myTeam = me.team;
  const enemyTeam = Object.keys(score).find((k) => k !== myTeam) ?? (myTeam === 'red' ? 'blue' : 'red');

  // Parties: number each premade group (size > 1) so the UI can colour them
  const partyCount = {};
  for (const p of players) if (p.party) partyCount[p.party] = (partyCount[p.party] || 0) + 1;
  const partyIdx = {};
  let nextIdx = 1;
  if (me.party && partyCount[me.party] > 1) partyIdx[me.party] = 0; // 0 = my party
  for (const p of players) {
    if (p.party && partyCount[p.party] > 1 && partyIdx[p.party] == null) partyIdx[p.party] = nextIdx++;
  }

  const ranked = (arr) => arr.filter((p) => p.tier >= 3).map((p) => p.tier);
  const others = players.filter((p) => p.puuid !== puuid);
  const lobbyAvg = avg(ranked(others));
  const teamAvg = avg(ranked(others.filter((p) => p.team === myTeam)));
  const enemyAvg = avg(ranked(players.filter((p) => p.team === enemyTeam)));

  const shots = me.hs + me.bs + me.ls;
  const won = teamsWon[myTeam] === true;
  const draw = !won && teamsWon[enemyTeam] !== true;

  return {
    id: md.matchid ?? md.match_id,
    map: typeof md.map === 'string' ? md.map : md.map?.name ?? '',
    date: md.game_start ? new Date(md.game_start * 1000).toISOString() : md.started_at ?? null,
    agent: me.agent, agentIcon: me.agentIcon,
    tier: me.tier, tierName: tierName(me.tier), tierIcon: tierIcon(me.tier),
    kills: me.k, deaths: me.d, assists: me.a,
    acs: roundsPlayed ? Math.round(me.score / roundsPlayed) : 0,
    hsPct: shots ? Math.round((me.hs / shots) * 100) : 0,
    adr: roundsPlayed ? Math.round(me.dmg / roundsPlayed) : 0,
    result: won ? 'win' : draw ? 'draw' : 'loss',
    partySize: me.party ? partyCount[me.party] || 1 : 1,
    score: `${score[myTeam] ?? 0} - ${score[enemyTeam] ?? 0}`,
    lobbyAvg: round1(lobbyAvg),
    lobbyAvgName: lobbyAvg ? tierName(Math.round(lobbyAvg)) : 'Unrated',
    lobbyAvgIcon: tierIcon(lobbyAvg ? Math.round(lobbyAvg) : 0),
    teamAvg: round1(teamAvg), enemyAvg: round1(enemyAvg),
    teamAvgName: teamAvg ? tierName(Math.round(teamAvg)) : '-',
    enemyAvgName: enemyAvg ? tierName(Math.round(enemyAvg)) : '-',
    players: players.map((p) => ({
      name: p.name, tag: p.tag, team: p.team === myTeam ? 'ally' : 'enemy',
      tier: p.tier, tierName: tierName(p.tier), tierIcon: tierIcon(p.tier),
      agent: p.agent, agentIcon: p.agentIcon, k: p.k, d: p.d, a: p.a,
      acs: roundsPlayed ? Math.round(p.score / roundsPlayed) : 0,
      isMe: p.puuid === puuid,
      puuid: p.puuid,
      party: p.party ? partyIdx[p.party] ?? null : null, // 0 = in my party, 1..n = other premade, null = solo
    })).sort((a, b) => (a.team === b.team ? b.acs - a.acs : a.team === 'ally' ? -1 : 1)),
  };
}

export function normalizeMatches(raw, puuid, history) {
  const byId = new Map(history.map((h) => [h.matchId, h]));
  return (raw?.data ?? [])
    .map((m) => normalizeMatch(m, puuid))
    .filter(Boolean)
    .map((m) => {
      const h = byId.get(m.id);
      return { ...m, rrChange: h ? h.change : null, rrAfter: h ? h.rr : null };
    });
}

/* ---------------- Frequent teammates ---------------- */
export function frequentTeammates(matches) {
  const map = new Map();
  for (const m of matches) {
    for (const p of m.players) {
      if (p.isMe || p.team !== 'ally') continue;
      const key = p.puuid || `${p.name}#${p.tag}`;
      const e = map.get(key) ?? { name: p.name, tag: p.tag, tier: p.tier, tierName: p.tierName, tierIcon: p.tierIcon,
        games: 0, wins: 0, party: 0, agents: {} };
      e.games++;
      if (m.result === 'win') e.wins++;
      if (p.party === 0) e.party++;
      if (p.agent) e.agents[p.agent] = (e.agents[p.agent] || 0) + 1;
      map.set(key, e);
    }
  }
  return [...map.values()]
    .filter((e) => e.games >= 2 || e.party > 0)
    .map(({ agents, ...e }) => ({ ...e, topAgent: Object.entries(agents).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }))
    .sort((a, b) => b.party - a.party || b.games - a.games)
    .slice(0, 12);
}

/* ---------------- Hidden MMR estimate ----------------
 * Riot never exposes hidden MMR. We estimate it from two signals:
 *  1) Lobby rank: matchmaking puts you with players near your MMR, so the
 *     average visible rank of the other 9 players approximates your MMR.
 *  2) RR gains vs losses: when MMR > rank you gain more than you lose
 *     (e.g. +25 / -12); when MMR < rank it's the opposite.
 */
export function estimateHiddenMmr(current, matches, history) {
  const notes = [];
  // Immortal+ RR is cumulative (can be 500+), so compare on the tier midpoint instead.
  const currentElo = current.tier >= 24
    ? tierToElo(current.tier, 50)
    : current.tier >= 3 ? current.elo ?? tierToElo(current.tier, current.rr) : null;

  // Signal 1: lobby average
  const lobbies = matches.map((m) => m.lobbyAvg).filter((x) => x != null);
  const lobbyTier = avg(lobbies);
  const lobbyElo = lobbyTier != null ? Math.round((lobbyTier - 3) * 100 + 50) : null;

  // Signal 2: RR gains/losses (use stored history: more games than the match list)
  const changes = history.slice(0, 20).map((h) => h.change).filter((c) => c != null && c !== 0);
  const wins = changes.filter((c) => c > 0);
  const losses = changes.filter((c) => c < 0).map((c) => -c);
  const avgWin = avg(wins);
  const avgLoss = avg(losses);

  let rrOffset = null;
  if (avgWin != null && avgLoss != null) {
    // A balanced player gains ~20 and loses ~20. Every point of imbalance ≈ 10 MMR points.
    rrOffset = Math.max(-300, Math.min(300, Math.round((avgWin - avgLoss) * 10)));
  } else if (avgWin != null) {
    rrOffset = Math.max(-300, Math.min(300, Math.round((avgWin - 20) * 15)));
  } else if (avgLoss != null) {
    rrOffset = Math.max(-300, Math.min(300, Math.round((20 - avgLoss) * 15)));
  }
  const rrElo = currentElo != null && rrOffset != null ? currentElo + rrOffset : null;

  // Combine
  let estimateElo = null;
  if (lobbyElo != null && rrElo != null) estimateElo = Math.round(lobbyElo * 0.6 + rrElo * 0.4);
  else estimateElo = lobbyElo ?? rrElo ?? currentElo;

  const diff = estimateElo != null && currentElo != null ? estimateElo - currentElo : null;
  let verdict = 'unknown';
  if (diff != null) {
    if (diff >= 75) verdict = 'higher';
    else if (diff <= -75) verdict = 'lower';
    else verdict = 'matched';
  }

  const samples = lobbies.length + changes.length;
  const confidence = samples >= 25 ? 'high' : samples >= 10 ? 'medium' : 'low';

  if (current.tier < 3) notes.push('unrated');
  if (lobbies.length < 5) notes.push('few_matches');
  if (current.tier >= 24) notes.push('immortal_plus');

  const est = eloToTier(estimateElo);
  const lobby = eloToTier(lobbyElo);
  return {
    estimateElo, estimateTier: est.tier, estimateName: est.name, estimateIcon: tierIcon(est.tier), estimateRR: est.rr,
    currentElo,
    lobbyElo, lobbyName: lobbyElo != null ? lobby.name : null, lobbyIcon: tierIcon(lobby.tier), lobbyMatches: lobbies.length,
    avgWinRR: round1(avgWin), avgLossRR: round1(avgLoss), rrGames: changes.length, rrOffset,
    diff, verdict, confidence, notes,
  };
}
