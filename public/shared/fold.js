// Fold case, accents, stylised letters and common Cyrillic/Greek look-alikes, so "cnc" finds "сnс".
const LOOKALIKE = { а: 'a', с: 'c', е: 'e', о: 'o', р: 'p', х: 'x', у: 'y', і: 'i', ѕ: 's', к: 'k', м: 'm', т: 't', в: 'b', н: 'h', ο: 'o', α: 'a', ı: 'i', ø: 'o', ł: 'l', đ: 'd', æ: 'ae', ß: 'ss' };

export function fold(s) {
  return String(s).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/./gu, (c) => LOOKALIKE[c] ?? c).replace(/\s+/g, ' ').trim();
}

// Index file holding every name with a word starting with `ch` (kind 'n') or a tag starting with it ('t').
export const shardFile = (kind, ch) => `idx/${kind}_${ch.codePointAt(0).toString(16)}.json`;
