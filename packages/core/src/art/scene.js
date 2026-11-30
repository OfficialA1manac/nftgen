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
import { skeleton, solvePose, drawFigure, bodyDefs, GROUND, BASE_X } from './rig.js';

/** Figure + effects scale about the ground point - sized for wallet thumbnails. */
const FIG_SCALE = 1.16;
import { actionOf, poseAt, faceAt } from './actions.js';
import { renderFx, fxDefs } from './fx.js';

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
    ${bodyDefs(p, uid)}
    ${fxDefs(p, uid)}
    <linearGradient id="floor-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#000" stop-opacity="0"/>
      <stop offset=".35" stop-color="#000" stop-opacity=".28"/>
      <stop offset="1" stop-color="#000" stop-opacity=".55"/>
    </linearGradient>
    <filter id="soft-${uid}" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="10"/>
    </filter>
    <filter id="bloom-${uid}" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="16" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>`;
}

/** Loop phase used for still images: the action's key pose. */
export function stillPhase(token) {
  return actionOf(token.traits?.motion?.id).still ?? 0;
}

/**
 * Render one frame.
 *
 * Animated tokens play their action at loop phase `t`. Static tokens always
 * render the action's key pose, so `t` only drives ambient background motion.
 *
 * @param {object} token   { character, traits, dnaHash, animated }
 * @param {object} opts    { t, size }
 * @returns {string} standalone SVG document
 */
export function renderSVG(token, { t = 0, size = 1024 } = {}) {
  const { character, traits } = token;
  const seed = token.dnaHash >>> 0;
  const uid = (seed % 0xffffff).toString(36);

  const p = buildPalette(character, traits, seed);
  p.uid = uid;

  const action = actionOf(traits.motion?.id);
  const phase = token.animated ? ((t % 1) + 1) % 1 : (action.still ?? 0);
  const sk = skeleton(character.build ?? 'average');

  // Joint sampler (memoised per phase) for trails and effect anchors.
  const cache = new Map();
  const solveAt = (tt) => {
    const key = Math.round((((tt % 1) + 1) % 1) * 10000);
    if (!cache.has(key)) {
      const pose = poseAt(action, tt);
      cache.set(key, { pose, J: solvePose(pose, sk) });
    }
    return cache.get(key);
  };
  const jointAt = (name, tt) => {
    const { pose, J } = solveAt(tt);
    if (name === 'hands') return { x: (J.handF.x + J.handB.x) / 2, y: (J.handF.y + J.handB.y) / 2 };
    if (name === 'chest') return { x: J.neck.x * 0.6 + J.pelvis.x * 0.4, y: J.neck.y * 0.6 + J.pelvis.y * 0.4 };
    if (name === 'tip') {
      const r = ((pose.katana ?? 0) * Math.PI) / 180;
      const h = { x: (J.handF.x + J.handB.x) / 2, y: (J.handF.y + J.handB.y) / 2 };
      return { x: h.x + Math.cos(r) * 240, y: h.y + Math.sin(r) * 240 };
    }
    return J[name] ?? J.pelvis;
  };

  const { pose, J } = solveAt(phase);
  const prev = solveAt(phase - 0.03).J;
  const vel = { x: (J.pelvis.x - prev.pelvis.x) * 6 + (J.neck.x - prev.neck.x) * 2, y: (J.pelvis.y - prev.pelvis.y) * 4 };
  if (!token.animated) { vel.x *= 0.5; vel.y *= 0.5; }

  const face = faceAt(action, phase);
  // Natural blink unless the action is controlling the eyes.
  if (face.open == null) {
    const d = Math.abs((((phase - 0.83) % 1) + 1.5) % 1 - 0.5);
    face.open = token.animated && d < 0.035 ? Math.max(0.08, d / 0.035) : 1;
  }

  const fx = renderFx({ p, action, t: phase, seed, J, jointAt });
  const opts = {
    handF: pose.handF, handB: pose.handB, armBehind: pose.armBehind ?? '',
    katana: action.weapon === 'katana' ? pose.katana : null,
    katanaGlow: fx.auraBoost,
    gauntlets: traits.weapon?.id === 'spirit-gauntlets',
  };

  const draw = (st, poseJ, faceS) => drawFigure({ p, traits, character, seed, uid, sk, J: poseJ, vel, t: st, face: faceS, opts });

  // Afterimages: earlier poses, fading, tinted toward the element colour.
  const ghosts = [];
  for (const ev of action.fx ?? []) {
    if (ev.type !== 'afterimage' || !token.animated) continue;
    if (phase < ev.from || phase > ev.to) continue;
    for (let i = 3; i >= 1; i--) {
      const gt = phase - i * 0.035;
      if (gt < ev.from - 0.05) continue;
      ghosts.push(`<g opacity="${n(0.34 - i * 0.08)}">${draw(gt, solveAt(gt).J, face)}</g>`);
    }
  }

  const height = GROUND - Math.max(J.ankleF.y, J.ankleB.y);
  const shadowR = Math.max(50, 120 - height * 0.25);
  const shadow = `<ellipse cx="${n(J.pelvis.x)}" cy="${GROUND + 6}" rx="${n(shadowR)}" ry="${n(shadowR * 0.18)}" fill="#000" opacity="${n(Math.max(0.12, 0.34 - height * 0.001))}"/>`;

  // The portrait-era aura/companion art is centred on the old bust; re-centre on the body.
  const cx = J.pelvis.x, cy = (J.neck.y + J.pelvis.y) / 2;
  const auraT = `translate(${n(cx - CX)} ${n(cy - 470)})`;
  const auraBoost = Math.max(fx.auraBoost, 0);

  const shake = token.animated ? fx.shake : { x: 0, y: 0 };

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${W} ${H}" shape-rendering="geometricPrecision">
${defs(p, uid, traits)}
<g transform="translate(${n(shake.x)} ${n(shake.y)})">
${background(p, traits, t, seed)}
${floor(p, uid)}
<g transform="${auraT}" opacity="${n(0.55 + auraBoost * 0.45)}">${auraBack(p, traits, t)}</g>
<g transform="translate(${BASE_X} ${GROUND}) scale(${FIG_SCALE}) translate(${-BASE_X} ${-GROUND})">
${fx.back}
${shadow}
${ghosts.join('')}
${draw(phase, J, face)}
<g transform="${auraT}">${auraFront(p, traits, t, seed)}</g>
${fx.front}
</g>
<g transform="translate(-640 -20)">${companion(p, traits, t, seed)}</g>
${grade(p, uid)}
</g>
${fx.top}
${frame(p, traits, t)}
</svg>`;
}

/** Ground plane so the figure stands on something in every scene. */
function floor(p, uid) {
  return `<rect x="-40" y="${GROUND - 40}" width="1080" height="${H - GROUND + 80}" fill="url(#floor-${uid})"/>
    <path d="M-40 ${GROUND - 2}H1040" stroke="#fff" stroke-opacity=".18" stroke-width="2"/>`;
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
  const a = actionOf(traits.motion?.id);
  const frames = a.frames ?? traits.motion?.frames ?? 24;
  const fps = a.fps ?? traits.motion?.fps ?? 12;
  return {
    frames,
    fps,
    durationMs: Math.round((frames / fps) * 1000),
    motion: a.name,
    still: a.still ?? 0,
  };
}
