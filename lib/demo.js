// Fake raw API responses (same shape as HenrikDev v3) so the app can be tried without an API key.
import { tierName } from './ranks.js';

const MAPS = ['Ascent', 'Bind', 'Haven', 'Split', 'Lotus', 'Sunset', 'Icebox', 'Abyss'];
const AGENTS = [
  ['Jett', 'add6443a-41bd-e414-f6ad-e58d267f4e95'], ['Reyna', 'a3bfb853-43b2-7238-a4f1-ad90e9e46bcc'],
  ['Omen', '8e253930-4c05-31dd-1b6c-968525494517'], ['Sova', '320b2a48-4d9b-a075-30f1-1f93a9b638fa'],
  ['Killjoy', '1e58de9c-4950-5125-93e9-a0aee9f98746'], ['Sage', '569fdd95-4d10-43ab-ca70-79becc718b46'],
  ['Raze', 'f94c3b30-42be-e959-889c-5aa313dba261'], ['Cypher', '117ed9e3-49f3-6512-3ccf-0cada7e3823b'],
  ['Skye', '6f2a04ca-43e0-be17-7f36-b3908627744d'], ['Clove', '1dbf2edd-4729-0984-3115-daa5eed44993'],
];

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export function demoData(name, tag) {
  const r = rng([...(name + tag)].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const puuid = 'demo-puuid';
  const curTier = 14 + Math.floor(r() * 6); // Gold 3 .. Diamond 2
  const mmrBias = Math.round((r() - 0.3) * 3); // hidden MMR offset in tiers
  const curRR = Math.floor(r() * 100);
  const now = Math.floor(Date.now() / 1000);

  const history = [];
  const matches = [];
  let rr = curRR, tier = curTier;
  for (let i = 0; i < 10; i++) {
    const win = r() < 0.55;
    const change = win ? 18 + mmrBias * 3 + Math.floor(r() * 6) : -(17 - mmrBias * 3 + Math.floor(r() * 6));
    const start = now - i * 3600 * 5 - Math.floor(r() * 3000);
    const id = `demo-match-${i}`;
    const map = MAPS[Math.floor(r() * MAPS.length)];
    history.push({
      match_id: id, tier: { id: tier, name: tierName(tier) }, map: { name: map }, season: { short: 'e10a1' },
      ranking_in_tier: rr, last_mmr_change: change, elo: (tier - 3) * 100 + rr, date: new Date(start * 1000).toISOString(),
    });
    // walk backwards in time
    rr -= change;
    if (rr < 0) { tier--; rr += 100; } else if (rr >= 100) { tier++; rr -= 100; }

    const roundsWin = 13, roundsLose = 3 + Math.floor(r() * 10);
    const meTeam = r() < 0.5 ? 'Red' : 'Blue';
    const other = meTeam === 'Red' ? 'Blue' : 'Red';
    const lobbyCenter = curTier + mmrBias;
    const players = [];
    for (let p = 0; p < 10; p++) {
      const isMe = p === 0;
      const team = p < 5 ? meTeam : other;
      const [agent, agentId] = AGENTS[(p + i) % AGENTS.length];
      const rounds = roundsWin + roundsLose;
      const k = 8 + Math.floor(r() * 18);
      players.push({
        puuid: isMe ? puuid : `p${i}-${p}`,
        name: isMe ? name : p <= 2 ? `Friend${p}` : `Player${p}${i}`, tag: isMe ? tag : `${1000 + p}`,
        team, character: agent,
        party_id: p <= 1 ? 'my-party' : p === 5 || p === 6 ? `enemy-party-${i}` : `solo-${i}-${p}`,
        currenttier: isMe ? tier : Math.max(3, Math.min(27, lobbyCenter + Math.round((r() - 0.5) * 4))),
        assets: { agent: { small: `https://media.valorant-api.com/agents/${agentId}/displayicon.png` } },
        stats: { kills: k, deaths: 8 + Math.floor(r() * 12), assists: Math.floor(r() * 10), score: k * 200 + Math.floor(r() * 1500) * (rounds / 20),
          headshots: Math.floor(r() * 20), bodyshots: 30 + Math.floor(r() * 40), legshots: Math.floor(r() * 6) },
        damage_made: Math.round(rounds * (110 + r() * 80)),
      });
    }
    const meWon = win;
    matches.push({
      metadata: { matchid: id, map, game_start: start, rounds_played: roundsWin + roundsLose, mode: 'Competitive' },
      players: { all_players: players },
      teams: {
        [meTeam.toLowerCase()]: { has_won: meWon, rounds_won: meWon ? roundsWin : roundsLose },
        [other.toLowerCase()]: { has_won: !meWon, rounds_won: meWon ? roundsLose : roundsWin },
      },
    });
  }

  const seasonal = ['e8a1', 'e8a2', 'e8a3', 'e9a1', 'e9a2', 'e9a3', 'e10a1'].map((s, i) => {
    const t = Math.max(3, curTier - 4 + i + Math.round((r() - 0.5) * 2));
    return { season: { short: s }, wins: 20 + Math.floor(r() * 40), games: 50 + Math.floor(r() * 60), end_tier: { id: t, name: tierName(t) } };
  });

  return {
    account: { data: { puuid, region: 'eu', account_level: 120 + Math.floor(r() * 200), name, tag,
      card: { wide: 'https://media.valorant-api.com/playercards/9fb348bc-41a0-91ad-8a3e-818035c4e561/wideart.png',
        small: 'https://media.valorant-api.com/playercards/9fb348bc-41a0-91ad-8a3e-818035c4e561/smallart.png' } } },
    mmr: { data: {
      current: { tier: { id: curTier, name: tierName(curTier) }, rr: curRR, last_change: history[0].last_mmr_change, elo: (curTier - 3) * 100 + curRR },
      peak: { season: { short: 'e9a3' }, tier: { id: curTier + 1, name: tierName(curTier + 1) } },
      seasonal,
    } },
    history: { data: history },
    matches: { data: matches },
  };
}
