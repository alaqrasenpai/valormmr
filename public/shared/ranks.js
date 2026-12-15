// Valorant competitive tiers (ids used by Riot / HenrikDev)
export const TIERS = {
  0: 'Unrated', 1: 'Unknown 1', 2: 'Unknown 2',
  3: 'Iron 1', 4: 'Iron 2', 5: 'Iron 3',
  6: 'Bronze 1', 7: 'Bronze 2', 8: 'Bronze 3',
  9: 'Silver 1', 10: 'Silver 2', 11: 'Silver 3',
  12: 'Gold 1', 13: 'Gold 2', 14: 'Gold 3',
  15: 'Platinum 1', 16: 'Platinum 2', 17: 'Platinum 3',
  18: 'Diamond 1', 19: 'Diamond 2', 20: 'Diamond 3',
  21: 'Ascendant 1', 22: 'Ascendant 2', 23: 'Ascendant 3',
  24: 'Immortal 1', 25: 'Immortal 2', 26: 'Immortal 3',
  27: 'Radiant',
};

const NAME_TO_ID = Object.fromEntries(
  Object.entries(TIERS).map(([id, name]) => [name.toLowerCase(), Number(id)])
);

export function tierName(id) {
  return TIERS[id] ?? 'Unrated';
}

export function tierIdFromName(name) {
  if (!name) return 0;
  return NAME_TO_ID[String(name).toLowerCase()] ?? 0;
}

export function tierIcon(id) {
  const t = Number(id) || 0;
  return `https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/${t}/smallicon.png`;
}

// "Elo" scale: each tier = 100 points, Iron 1 0RR = 0.
export function tierToElo(tier, rr = 50) {
  if (!tier || tier < 3) return null;
  return (tier - 3) * 100 + rr;
}

export function eloToTier(elo) {
  if (elo == null) return { tier: 0, name: 'Unrated', rr: 0 };
  const clamped = Math.max(0, Math.min(elo, 2499));
  const tier = Math.min(27, Math.floor(clamped / 100) + 3);
  const rr = Math.round(clamped - (tier - 3) * 100);
  return { tier, name: tierName(tier), rr };
}
