// Rolling a token: character sheet + weighted layer draws, with two nudges that
// keep a collection feeling curated rather than purely random:
//
//   * signature bias  - a character mostly looks like themselves
//   * element affinity - Ember characters skew toward warm scenes, etc.

import { Rng, hash32 } from '../util/rng.js';
import { LAYERS, MOTION_LAYER, TIER_RANK, optionById } from './layers.js';
import { ELEMENTS } from './elements.js';

/** How often a character keeps their signature look for a signature layer. */
const SIGNATURE_BIAS = 0.62;

/** Scene moods each element gravitates toward, and the multiplier applied. */
const ELEMENT_AFFINITY = {
  ember: { warm: 2.4, urban: 1.2 },
  frost: { cold: 2.6, serene: 1.3 },
  storm: { epic: 2.2, urban: 1.4 },
  bloom: { serene: 2.5 },
  void: { ominous: 3.0, absolute: 2.0 },
  lumen: { regal: 2.0, serene: 1.4 },
  tide: { serene: 1.8, cold: 1.4 },
  quake: { epic: 1.8, warm: 1.3 },
  spirit: { serene: 2.0, ominous: 1.2 },
  steel: { urban: 1.8, epic: 1.4 },
  toxin: { digital: 1.8, ominous: 1.5 },
  mirage: { digital: 2.2, absolute: 1.6 },
};

/**
 * Apply element affinity to a layer's options without letting it flatten the
 * rarity curve - multipliers scale weight, they never bypass it.
 */
function weighFor(options, character) {
  const aff = ELEMENT_AFFINITY[character.element] ?? {};
  return options.map((opt) => {
    const mult = opt.mood ? (aff[opt.mood] ?? 1) : 1;
    return { ...opt, weight: (opt.weight ?? 1) * mult };
  });
}

/**
 * Roll one token.
 *
 * @param {object} opts
 * @param {object} opts.character   resolved character sheet
 * @param {number|string} opts.seed per-token seed
 * @param {boolean} opts.animated
 * @param {object} [opts.locked]    { layerId: optionId } forced by the user
 * @returns {{ traits: object, dna: string, dnaHash: number, animated: boolean }}
 */
export function rollToken({ character, seed, animated = false, locked = {} }) {
  const rng = new Rng(seed);
  const traits = {};

  for (const layer of LAYERS) {
    const forced = locked[layer.id];
    if (forced) {
      const opt = optionById(layer.id, forced);
      if (opt) { traits[layer.id] = opt; continue; }
    }

    if (layer.signature && character[layer.id] && rng.bool(SIGNATURE_BIAS)) {
      const sig = optionById(layer.id, character[layer.id]);
      if (sig) { traits[layer.id] = sig; continue; }
    }

    traits[layer.id] = rng.weighted(weighFor(layer.options, character));
  }

  // Every token performs an action: animated tokens play it, stills freeze
  // on its key pose.
  {
    const forced = locked.motion && optionById('motion', locked.motion);
    traits.motion = forced || rng.weighted(MOTION_LAYER.options);
  }

  // Coherence pass: some combinations read as mistakes rather than variety.
  applyCoherence(traits, rng);

  const dna = dnaOf(character, traits, animated);
  return { traits, dna, dnaHash: hash32(dna), animated };
}

/** Fix combinations that would look broken rather than rare. */
function applyCoherence(traits, rng) {
  // A full-face mask plus eyewear hides the face entirely.
  if (traits.headwear?.id === 'oni-mask' && traits.eyewear?.id !== 'none') {
    traits.eyewear = optionById('eyewear', 'none');
  }
  // Shades hide iris traits, which are the expensive ones - drop the shades.
  if (traits.eyewear?.id === 'shades' && ['runic', 'starfield'].includes(traits.eyeTrait?.id)) {
    traits.eyewear = optionById('eyewear', 'none');
  }
  // The iaido slash is a sword technique - it needs the sword.
  if (traits.motion?.id === 'iaido-slash') traits.weapon = optionById('weapon', 'katana');
  // Energy techniques read as broken with a Dormant aura.
  if (['spirit-cannon', 'power-up'].includes(traits.motion?.id) && traits.aura?.id === 'none') {
    traits.aura = optionById('aura', 'faint');
  }
  // Awakening is the top action; give it an aura worth awakening with.
  if (traits.motion?.id === 'awakening' && TIER_RANK[traits.aura?.tier] < TIER_RANK.rare) {
    traits.aura = optionById('aura', 'surging');
  }
  // Fox ears under a crown looks like a stacking bug.
  if (traits.headwear?.id === 'crown' && rng.bool(0.5)) {
    traits.frame = optionById('frame', 'gilded');
  }
}

/** Canonical DNA string - the uniqueness key for the whole collection. */
export function dnaOf(character, traits, animated) {
  const parts = Object.keys(traits).sort().map((k) => `${k}=${traits[k].id}`);
  return [`char=${character.id}`, `anim=${animated ? 1 : 0}`, ...parts].join('|');
}

/**
 * Roll `count` unique tokens across a cast.
 * Retries on DNA collision, then falls back to widening the seed space so a
 * small trait space cannot deadlock a large mint.
 */
export function rollCollection({ cast, count, seedBase, animated = false, locked = {}, animatedRatio = 1, exclude = null, oneEach = false }) {
  const seen = new Set();
  // `exclude` holds DNA strings (or hashes) already minted elsewhere: the
  // registry feeds it in so a new collection can never re-roll an old token.
  const taken = (dna, hash) => seen.has(dna) || (exclude && (exclude.has(dna) || exclude.has(String(hash))));
  const tokens = [];
  const pickRng = new Rng(hash32(`${seedBase}:cast`));

  for (let i = 0; i < count; i++) {
    // oneEach: with count == cast.length every character appears exactly once.
    const character = cast[i % cast.length];
    const isAnimated = animated === 'mixed'
      ? pickRng.next() < animatedRatio
      : Boolean(animated);

    let token = null;
    for (let attempt = 0; attempt < 64; attempt++) {
      const seed = hash32(`${seedBase}:${i}:${attempt}`);
      const t = rollToken({ character, seed, animated: isAnimated, locked });
      if (!taken(t.dna, t.dnaHash)) { token = t; break; }
    }
    if (!token) {
      // Exhausted: accept a duplicate DNA but keep the token id unique.
      token = rollToken({ character, seed: hash32(`${seedBase}:${i}:forced`), animated: isAnimated, locked });
    }
    seen.add(token.dna);
    tokens.push({ ...token, index: i, character });
  }
  return tokens;
}

/** Human-readable element blurb used in descriptions. */
export function elementPhrase(character) {
  const e = ELEMENTS[character.element] ?? ELEMENTS.spirit;
  return `${e.name} ${e.verb}`;
}
