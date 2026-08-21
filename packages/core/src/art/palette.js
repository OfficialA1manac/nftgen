// Every colour in a piece descends from the character sheet plus the rolled
// traits, so a token is colour-coherent by construction rather than by luck.

import { hsl, shade, tint, rotate, sat, light, lineOf, css, luminance, clamp } from '../util/color.js';
import { elementAura, ELEMENTS } from '../traits/elements.js';
import { Rng } from '../util/rng.js';

/** Lighting presets: ambient wash, key light, and rim light. */
const LIGHTING = {
  noon:     { ambient: hsl(50, 30, 96), ambientA: 0.05, key: 1.00, rim: hsl(48, 70, 90), rimA: 0.25, shadow: 0.85 },
  dawn:     { ambient: hsl(24, 80, 76), ambientA: 0.10, key: 0.92, rim: hsl(34, 92, 82), rimA: 0.42, shadow: 0.95 },
  dusk:     { ambient: hsl(348, 66, 52), ambientA: 0.13, key: 0.82, rim: hsl(18, 94, 66), rimA: 0.52, shadow: 1.15 },
  night:    { ambient: hsl(232, 60, 34), ambientA: 0.18, key: 0.70, rim: hsl(206, 90, 74), rimA: 0.55, shadow: 1.30 },
  backlit:  { ambient: hsl(258, 46, 30), ambientA: 0.20, key: 0.58, rim: hsl(52, 96, 78), rimA: 0.85, shadow: 1.45 },
  eclipse:  { ambient: hsl(282, 70, 22), ambientA: 0.24, key: 0.52, rim: hsl(316, 96, 66), rimA: 0.90, shadow: 1.60 },
};

/** Hair finish recolouring strategies. */
function hairColors(base, finish, rng, aura) {
  const root = base;
  switch (finish) {
    case 'gradient-tips':
      return { root, tip: rotate(sat(base, clamp(base.s + 12, 0, 100)), rng.pick([-42, 38, 52])), inner: shade(root, 0.7) };
    case 'inner-color':
      return { root, tip: root, inner: rotate(sat(base, 88), 150) };
    case 'ashen':
      return { root: sat(light(base, clamp(base.l + 16, 0, 92)), 12), tip: sat(base, 8), inner: shade(sat(base, 10), 0.8) };
    case 'solar':
      return { root: hsl(44, 92, 74), tip: hsl(26, 96, 60), inner: hsl(38, 88, 52) };
    case 'prismatic':
      return { root, tip: rotate(base, 120), inner: rotate(base, 240), prismatic: true };
    default:
      return { root, tip: root, inner: shade(root, 0.7) };
  }
}

/**
 * @param {object} character resolved character sheet
 * @param {object} traits    rolled traits (layerId -> option)
 * @param {number|string} seed
 */
export function buildPalette(character, traits, seed) {
  const rng = new Rng(seed);
  const lit = LIGHTING[traits.lighting?.id] ?? LIGHTING.noon;
  const aura = elementAura(character.element);
  const el = ELEMENTS[character.element] ?? ELEMENTS.spirit;

  const skin = character.skin;
  const hair = hairColors(character.hair, traits.hairFinish?.id ?? 'natural', rng, aura);
  const eyes = character.eyes;

  // Heterochromia recolours only the right eye, keeping the left canonical.
  const eyeRight = traits.eyeTrait?.id === 'heterochromia'
    ? rotate(eyes, rng.pick([120, 150, 180, 210]))
    : eyes;

  const outfit = character.outfit;
  const accent = character.accent;

  return {
    lighting: lit,
    element: el,
    aura,

    skin,
    skinShade: shade(skin, lit.shadow),
    skinDeep: shade(skin, lit.shadow * 1.8),
    skinLine: lineOf(skin),
    blush: hsl(348, 84, 74),

    hair: hair.root,
    hairTip: hair.tip,
    hairInner: hair.inner,
    hairShade: shade(hair.root, lit.shadow * 1.1),
    hairDeep: shade(hair.root, lit.shadow * 2.0),
    hairLight: tint(hair.root, 1.25),
    hairLine: lineOf(hair.root),
    prismatic: Boolean(hair.prismatic),

    eyeL: eyes,
    eyeR: eyeRight,
    eyeDeep: shade(eyes, 1.7),
    eyeGlow: tint(eyes, 1.4),
    lash: lineOf(hair.root),

    outfit,
    outfitShade: shade(outfit, lit.shadow),
    outfitDeep: shade(outfit, lit.shadow * 1.9),
    outfitLight: tint(outfit, 1.1),
    outfitLine: lineOf(outfit),

    accent,
    accentShade: shade(accent, lit.shadow),
    accentLight: tint(accent, 1.2),

    rim: lit.rim,
    rimA: lit.rimA,
    ambient: lit.ambient,
    ambientA: lit.ambientA,

    /** Readable ink colour for small details on a given base. */
    inkOn(c) { return luminance(c) > 0.42 ? lineOf(c) : hsl(c.h, 30, 94); },
  };
}

export { css };
