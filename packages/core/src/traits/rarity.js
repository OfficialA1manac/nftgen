// Rarity is computed from the collection that was actually minted, not from the
// design-time weights. Weights are intent; frequencies are truth.
//
// Score model is the standard "statistical rarity" sum:
//     score(token) = SUM over traits of  1 / (occurrences / totalTokens)
// A trait held by 1 of 1000 tokens contributes 1000; a universal trait
// contributes 1. Tier bands are then assigned by percentile.

export const TIER_BANDS = [
  { tier: 'Mythic', cut: 0.01 },
  { tier: 'Legendary', cut: 0.05 },
  { tier: 'Epic', cut: 0.13 },
  { tier: 'Rare', cut: 0.28 },
  { tier: 'Uncommon', cut: 0.55 },
  { tier: 'Common', cut: 1.0 },
];

/**
 * @param {Array} tokens tokens from rollCollection
 * @returns {{ counts: object, total: number }}
 */
export function traitFrequencies(tokens) {
  const counts = {};
  for (const t of tokens) {
    const entries = { character: { id: t.character.id, name: t.character.name }, ...t.traits };
    for (const [layerId, opt] of Object.entries(entries)) {
      counts[layerId] ??= {};
      const key = opt.id;
      counts[layerId][key] ??= { id: key, name: opt.name, count: 0 };
      counts[layerId][key].count++;
    }
  }
  return { counts, total: tokens.length };
}

/**
 * Annotate every token with rarityScore, rarityRank (1 = rarest) and rarityTier.
 * Mutates and returns the token array.
 */
export function scoreCollection(tokens) {
  const { counts, total } = traitFrequencies(tokens);

  for (const t of tokens) {
    const entries = { character: { id: t.character.id, name: t.character.name }, ...t.traits };
    let score = 0;
    const breakdown = {};
    for (const [layerId, opt] of Object.entries(entries)) {
      const n = counts[layerId][opt.id].count;
      const contribution = total / n;
      breakdown[layerId] = { option: opt.name, count: n, share: n / total, contribution };
      score += contribution;
    }
    t.rarityScore = Math.round(score * 100) / 100;
    t.rarityBreakdown = breakdown;
  }

  const ordered = [...tokens].sort((a, b) => b.rarityScore - a.rarityScore);
  ordered.forEach((t, i) => {
    t.rarityRank = i + 1;
    const pct = (i + 1) / ordered.length;
    t.rarityTier = TIER_BANDS.find((b) => pct <= b.cut)?.tier ?? 'Common';
  });

  return tokens;
}

/** Collection-wide trait table, sorted rarest-first inside each layer. */
export function rarityTable(tokens) {
  const { counts, total } = traitFrequencies(tokens);
  const out = {};
  for (const [layerId, opts] of Object.entries(counts)) {
    out[layerId] = Object.values(opts)
      .map((o) => ({ ...o, share: o.count / total, percent: Math.round((o.count / total) * 10000) / 100 }))
      .sort((a, b) => a.count - b.count);
  }
  return { total, layers: out };
}
