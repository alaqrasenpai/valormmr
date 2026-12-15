// Rank decoration and sample data for the live page (used in the browser and by the local server).
import { tierName, tierIcon } from './ranks.js';

export function decorate(r) {
  if (!r) return null;
  return {
    ...r,
    name: tierName(r.tier), icon: tierIcon(r.tier),
    peak: { ...r.peak, name: tierName(r.peak.tier), icon: tierIcon(r.peak.tier) },
    prev: r.prev ? { ...r.prev, name: tierName(r.prev.tier), icon: tierIcon(r.prev.tier) } : null,
  };
}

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
