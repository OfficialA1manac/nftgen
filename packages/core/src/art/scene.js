// Scene composition.
//
// `renderSVG` draws one frame. A still image is just frame t=0; an animation is
// N frames of the same function. That is deliberate - there is no separate
// "animated" art path that could drift out of sync with the still art.

import { W, H, CX, FACE, n } from './geometry.js';
import { buildPalette } from './palette.js';
import { hairDefs, backHair, frontHair } from './hair.js';
import { faceDefs, head, eyes, nose, mouth, markings } from './face.js';
import { outfitDefs, body, headwear, eyewear } from './outfit.js';
import { backgroundDefs, background, auraBack, auraFront, companion, frame, grade, rimLight } from './effects.js';
import { css } from '../util/color.js';

const TAU = Math.PI * 2;

/**
 * Motion state for a given loop phase.
 * Each field rests at 0/1 when t is 0 so still frames are unaffected.
 */
export function motionState(motionId, t) {
  const s = {
    sway: 0, bob: 0, breathe: 0, blink: 1, gaze: 0, talk: 0,
    tilt: 0, rise: 0, glitch: 0, auraBoost: 0, scale: 1,
  };
  if (!motionId) { s.blink = 1; return s; }

  const wave = Math.sin(t * TAU);
  const wave2 = Math.sin(t * TAU * 2);

  // A blink is short and sharp: fully closed at `phase`, reopened within
  // `width` of the loop on either side.
  const blinkAt = (phase, width = 0.06) => {
    const d = Math.abs((((t - phase) % 1) + 1.5) % 1 - 0.5);
    return d >= width ? 1 : Math.max(0.05, d / width);
  };

  switch (motionId) {
    case 'idle-sway':
      s.sway = wave * 5; s.bob = wave2 * 2; s.blink = blinkAt(0.45); s.gaze = wave * 0.25;
      break;
    case 'breath':
      s.breathe = Math.sin(t * TAU) * 1; s.bob = wave * 3; s.blink = blinkAt(0.7);
      break;
    case 'hair-drift':
      s.sway = Math.sin(t * TAU) * 12 + Math.sin(t * TAU * 2 + 1) * 4;
      s.bob = wave2 * 2; s.blink = blinkAt(0.3);
      break;
    case 'aura-pulse':
      s.auraBoost = 0.5 + 0.5 * Math.sin(t * TAU * 2);
      s.sway = wave * 4; s.blink = blinkAt(0.55); s.breathe = wave * 0.6;
      break;
    case 'petal-fall':
      s.sway = wave * 6; s.blink = blinkAt(0.25); s.gaze = Math.sin(t * TAU * 0.5) * 0.4;
      break;
    case 'glitch-step': {
      const g = ((t * 8) % 1) < 0.16 ? 1 : 0;
      s.glitch = g; s.sway = wave * 5 + g * 10; s.blink = g ? 0.2 : blinkAt(0.62);
      break;
    }
    case 'element-surge':
      s.auraBoost = Math.pow(Math.max(0, Math.sin(t * TAU)), 2);
      s.sway = wave * 7; s.bob = -s.auraBoost * 8; s.blink = blinkAt(0.12);
      s.talk = s.auraBoost * 0.6;
      break;
    case 'ascension':
      s.rise = (0.5 + 0.5 * Math.sin(t * TAU - Math.PI / 2)) * 18;
      s.auraBoost = 0.6 + 0.4 * Math.sin(t * TAU);
      s.sway = wave * 9; s.scale = 1 + s.rise * 0.0006; s.blink = 1; s.gaze = 0;
      break;
    default:
      s.sway = wave * 4; s.blink = blinkAt(0.5);
  }
  return s;
}

function defs(p, uid, traits) {
  return `<defs>
    ${backgroundDefs(p, uid, traits)}
    ${hairDefs(p, uid)}
    ${faceDefs(p, uid, traits)}
    ${outfitDefs(p, uid)}
    <filter id="soft-${uid}" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="10"/>
    </filter>
    <filter id="bloom-${uid}" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="16" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>`;
}

/**
 * Render one frame.
 *
 * @param {object} token   { character, traits, dnaHash, animated }
 * @param {object} opts    { t, size, background }
 * @returns {string} standalone SVG document
 */
export function renderSVG(token, { t = 0, size = 1024 } = {}) {
  const { character, traits } = token;
  const seed = token.dnaHash >>> 0;
  const uid = (seed % 0xffffff).toString(36);

  const p = buildPalette(character, traits, seed);
  p.uid = uid;

  const m = motionState(token.animated ? traits.motion?.id : null, t);

  const build = character.build ?? 'average';
  const figureY = m.bob - m.rise;

  const glitchLayer = m.glitch > 0.5 ? glitch(p, seed) : '';

  const figure = `
    <g transform="translate(0 ${n(figureY)}) translate(${CX} 500) scale(${n(m.scale)}) translate(${-CX} -500)">
      ${backHair(p, traits.hairStyle?.id ?? character.hairStyle, build, m.sway)}
      ${head(p, build)}
      ${rimLight(p, build)}
      ${body(p, traits, build, { breathe: m.breathe })}
      ${eyes(p, traits, { open: m.blink, gaze: m.gaze })}
      ${nose(p)}
      ${mouth(p, traits, { talk: m.talk })}
      ${markings(p, traits)}
      ${frontHair(p, traits.hairStyle?.id ?? character.hairStyle, m.sway)}
      ${headwear(p, traits, m.sway)}
      ${eyewear(p, traits)}
    </g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${W} ${H}" shape-rendering="geometricPrecision">
${defs(p, uid, traits)}
${background(p, traits, t, seed)}
<g opacity="${n(0.55 + m.auraBoost * 0.45)}">${auraBack(p, traits, t)}</g>
${figure}
${glitchLayer}
${auraFront(p, traits, t, seed)}
${companion(p, traits, t, seed)}
${grade(p, uid)}
${frame(p, traits, t)}
</svg>`;
}

/** RGB-split slices used by the Glitch Step motion. */
function glitch(p, seed) {
  const bands = [];
  for (let i = 0; i < 5; i++) {
    const y = ((seed >> (i * 3)) % 900) + 40;
    const h = 8 + ((seed >> i) % 22);
    const dx = (i % 2 ? 1 : -1) * (6 + (seed % 14));
    const color = i % 2 ? 'rgba(255,26,102,0.5)' : 'rgba(51,214,255,0.5)';
    bands.push(`<rect x="${n(dx)}" y="${n(y)}" width="${W}" height="${n(h)}" fill="${color}"/>`);
  }
  return bands.join('');
}

/** Frame timings for an animated token. */
export function animationSpec(traits) {
  const m = traits.motion;
  return {
    frames: m?.frames ?? 24,
    fps: m?.fps ?? 12,
    durationMs: Math.round(((m?.frames ?? 24) / (m?.fps ?? 12)) * 1000),
    motion: m?.name ?? 'Idle Sway',
  };
}
