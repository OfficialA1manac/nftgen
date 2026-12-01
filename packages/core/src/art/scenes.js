// NaaNime - FlareResolve: 11 original fight scenes, 2 variants each.
//
// All characters and techniques here are original. Each scene is authored in
// a 1000x1000 world (ground at y=912); actor keys are IK targets in the actor's
// own space (facing +x), so a fighter facing left is the same keys mirrored.
// Every scene ends on a flash or a return to its opening pose so loops are clean.

import { hsl } from '../util/color.js';

// Fighting stance: weight centred, legs nearly straight, feet under the hips.
const S = Object.freeze({
  root: [0, 8], lean: 6, head: -3,
  fF: [50, 0], fB: [-58, 0],
  hF: [86, -8], hB: [118, 14],
  handF: 'fist', handB: 'fist',
  face: {}, glow: 0, xray: 0, style: {},
});
const K = (t, o = {}, ease = 'io') => ({ ...S, ...o, t, ease });

// Reusable body shapes (actor space).
const HIT = { root: [-70, 18], lean: -30, head: -22, hF: [-60, -140], hB: [-150, -60], fF: [20, 26], fB: [-110, 0], handF: 'open', handB: 'open', face: { open: 0.25 } };
const FLY = { root: [-260, -90], lean: -62, head: -30, hF: [-120, -150], hB: [-200, -40], fF: [-60, 150], fB: [-170, 120], handF: 'open', handB: 'open', face: { open: 0.2 } };
const DOWN = { root: [-240, 270], lean: -84, head: -10, hF: [-40, 40], hB: [-150, 20], fF: [-30, 0], fB: [-60, 0], kneeF: [0, -1], kneeB: [0, -1], handF: 'open', handB: 'open', face: { open: 0 } };
const KNEEL = { root: [0, 120], lean: 20, head: 14, fF: [70, 0], fB: [-110, 0], hF: [40, 140], hB: [-30, 150], kneeB: [0, 1], handF: 'open', handB: 'open', face: { open: 0.4 } };

const C = (h, s, l) => hsl(h, s, l);
const cam = (t, x, y, z, r = 0) => ({ t, x, y, z, r });

// Each scene: one fighter, centre stage, activating a signature power.
// (Tide & Gale is the one duet - two fighters performing forms apart.)
const HERO = { x: 500, dir: 1, z: 3 };

export const SCENES = {
  'monster-hunt': {
    title: 'Monster\'s Hunt', frames: 96, fps: 24, still: 0.5, arena: 'highlands',
    lore: 'Every style he has ever fought lives in his hands now. He flows through all of them at once.',
    actors: [{ ...HERO, name: 'Kurogane Rai', style: { color: C(0, 0, 12), eyes: 'angry', eyeColor: C(0, 90, 55), glowEyes: 0.7, auraHue: 0, bandages: C(40, 20, 90), scarf: C(0, 70, 34) },
      keys: [
        K(0),
        K(0.14, { root: [-20, 70], lean: 24, head: 8, hF: [70, 60], hB: [30, 90], handF: 'open', handB: 'open', fF: [80, 0], fB: [-90, 0] }),
        K(0.26, { root: [50, 30], lean: 18, hF: [210, -60], hB: [-60, 60], handF: 'open', handB: 'open', fF: [140, 0], fB: [-70, 0], face: { shout: 0.6 } }, 'out'),
        K(0.38, { root: [10, 50], lean: -10, hF: [40, -150], hB: [150, 40], handF: 'open', handB: 'open', fF: [90, 0], fB: [-80, 0] }),
        K(0.5, { root: [10, 6], lean: -22, head: -6, fF: [250, 250], fB: [-40, 0], hF: [30, -70], hB: [-90, 40], kneeF: [0.3, -1], face: { shout: 0.8 } }, 'out'),
        K(0.62, { root: [0, 80], lean: 26, hF: [-40, 40], hB: [-80, 60], handF: 'open', handB: 'open', fF: [100, 0], fB: [-90, 0] }),
        K(0.72, { root: [70, 40], lean: 24, head: -6, hF: [220, -10], hB: [200, 40], handF: 'open', handB: 'open', fF: [170, 0], fB: [-70, 0], face: { shout: 1 } }, 'out'),
        K(0.88, { root: [20, 16], lean: 6, hF: [90, 20], hB: [110, 50], handF: 'open', handB: 'open' }),
        K(1),
      ] }],
    fx: [
      { type: 'aura', from: 0.08, to: 0.96, peak: 0.6, size: 1.1, hue: 0 },
      { type: 'glow', from: 0.08, to: 0.96 },
      { type: 'afterimage', from: 0.2, to: 0.8 },
      { type: 'ribbon', joint: 'handF', from: 0.14, to: 0.44, span: 0.13, hue: 200 },
      { type: 'ribbon', joint: 'handB', from: 0.3, to: 0.5, span: 0.11, hue: 200 },
      { type: 'arc', joint: 'ankleF', from: 0.42, to: 0.56, width: 34, hue: 200 },
      { type: 'ribbon', joint: 'hands', from: 0.6, to: 0.8, span: 0.1, hue: 200 },
      { type: 'impact', joint: 'hands', at: 0.72, dur: 0.14, size: 1.1, hue: 0 },
      { type: 'shockwave', at: 0.72, dur: 0.22, size: 1.3, hue: 0 },
      { type: 'speed', from: 0.68, to: 0.82, dir: 0 },
      { type: 'shake', at: 0.72, dur: 0.12, amp: 12 },
      { type: 'dust', joint: 'ankleF', at: 0.26, dur: 0.16 }, { type: 'dust', joint: 'ankleB', at: 0.72, dur: 0.2 },
    ],
  },

  'boundless-realm': {
    title: 'Boundless Realm', frames: 96, fps: 24, still: 0.6, arena: 'city',
    lore: 'He opened his hand, and the world became a place where only he was allowed to move.',
    actors: [{ ...HERO, calm: true, name: 'Sorai the Unbound', style: { color: C(200, 30, 88), eyes: 'glow', eyeColor: C(196, 100, 70), glowEyes: 0.8, auraHue: 205, coat: C(222, 40, 12) },
      keys: [
        K(0, { root: [0, 4], lean: 0, hF: [30, 200], hB: [-20, 200], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0] }),
        K(0.16, { root: [0, 6], lean: 4, head: 8, hF: [44, -128], hB: [-20, 200], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0], face: { open: 0.15 } }),
        K(0.22, { root: [0, 4], lean: 0, head: -4, hF: [70, -150], hB: [-20, 200], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0], glow: 0.8, face: { glow: 1, streak: 1 } }),
        K(0.28, { root: [0, 0], lean: -4, head: -8, hF: [120, -150], hB: [-20, 200], handF: 'peace', handB: 'open', fF: [36, 0], fB: [-36, 0], glow: 1, face: { glow: 1 } }, 'out'),
        K(0.84, { root: [0, 0], lean: -5, head: -10, hF: [124, -156], hB: [-20, 200], handF: 'peace', handB: 'open', fF: [36, 0], fB: [-36, 0], glow: 1, face: { glow: 1 } }),
        K(1, { root: [0, 4], lean: 0, hF: [30, 200], hB: [-20, 200], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0] }),
      ] }],
    fx: [
      { type: 'rings', joint: 'handF', from: 0.2, to: 0.34, hue: 215 },
      { type: 'realm', joint: 'handF', from: 0.28, to: 0.94, hue: 230 },
      { type: 'blackhole', joint: 'head', from: 0.4, to: 0.93, hue: 215, dx: 170, dy: -170 },
      { type: 'tunnel', joint: 'handF', from: 0.26, to: 0.5, hue: 285 },
      { type: 'flash', at: 0.28, dur: 0.05 },
      { type: 'shake', at: 0.28, dur: 0.1, amp: 10 },
      { type: 'glow', from: 0.24, to: 0.94 },
      { type: 'sigil', from: 0.34, to: 0.92, hue: 215 },
      { type: 'flash', at: 0.945, dur: 0.05 },
    ],
  },

  'calamity-laughter': {
    title: 'Laughter of Calamity', frames: 96, fps: 24, still: 0.42, arena: 'city',
    lore: 'He never lifted a finger. The world came apart in time with his laughter.',
    actors: [{ ...HERO, calm: true, scale: 1.08, name: 'Oni-Ou Garanmaru', style: { color: C(352, 62, 24), eyes: 'angry', eyeColor: C(48, 100, 60), glowEyes: 1, auraHue: 350, mouthColor: C(0, 0, 4), belt: C(0, 0, 6), pants: C(0, 0, 8) },
      keys: [
        K(0, { root: [0, 6], lean: -6, head: -10, hF: [130, 120], hB: [-130, 120], handF: 'open', handB: 'open', fF: [60, 0], fB: [-60, 0] }),
        K(0.08, { root: [0, 10], lean: 4, head: 6, hF: [78, -30], hB: [86, -26], handF: 'open', handB: 'open', fF: [60, 0], fB: [-60, 0] }),
        K(0.14, { root: [0, 10], lean: 4, head: 4, hF: [78, -34], hB: [86, -30], handF: 'open', handB: 'open', fF: [60, 0], fB: [-60, 0], glow: 1 }),
        K(0.22, { root: [0, 14], lean: -20, head: -32, hF: [170, -20], hB: [-170, -20], handF: 'open', handB: 'open', fF: [60, 0], fB: [-60, 0], face: { laugh: 1 } }, 'out'),
        K(0.3, { root: [0, 2], lean: -12, head: -22, hF: [150, 20], hB: [-160, 0], handF: 'open', handB: 'open', fF: [60, 0], fB: [-60, 0], face: { laugh: 1 } }),
        K(0.48, { root: [0, 16], lean: -24, head: -36, hF: [60, -120], hB: [-170, -20], handF: 'open', handB: 'open', fF: [60, 0], fB: [-60, 0], face: { laugh: 1 } }),
        K(0.66, { root: [0, 4], lean: -12, head: -22, hF: [170, -10], hB: [-150, 10], handF: 'open', handB: 'open', fF: [60, 0], fB: [-60, 0], face: { laugh: 1 } }),
        K(0.84, { root: [0, 14], lean: -22, head: -34, hF: [160, -40], hB: [-170, -30], handF: 'open', handB: 'open', fF: [60, 0], fB: [-60, 0], face: { laugh: 1 } }),
        K(1, { root: [0, 6], lean: -6, head: -10, hF: [130, 120], hB: [-130, 120], handF: 'open', handB: 'open', fF: [60, 0], fB: [-60, 0] }),
      ] }],
    fx: [
      { type: 'realm', joint: 'hands', from: 0.14, to: 0.95, hue: 356 },
      { type: 'flash', at: 0.14, dur: 0.04 },
      { type: 'slashstorm', from: 0.2, to: 0.95, count: 40, hue: 352 },
      { type: 'flash', at: 0.945, dur: 0.05 },
      { type: 'aura', from: 0.05, to: 0.96, peak: 0.5, size: 1.2, hue: 352 },
      { type: 'glow', from: 0.05, to: 0.95 },
      { type: 'shake', at: 0.3, dur: 0.1, amp: 8 }, { type: 'shake', at: 0.62, dur: 0.12, amp: 10 },
    ],
  },

  'crimson-moon-illusion': {
    title: 'Crimson Moon Illusion', frames: 96, fps: 24, still: 0.55, arena: 'forest',
    lore: 'One look into the scarlet eye and the world moves somewhere only he can leave.',
    actors: [{ name: 'Gin Kazemaru', x: 750, dir: -1, z: 2, calm: true, style: { color: C(210, 12, 70), eyes: 'single', eyeColor: C(0, 0, 98), mask: C(220, 30, 18), coat: C(218, 30, 26), auraHue: 208 },
      keys: [
        K(0, { root: [0, 4], lean: 2, hF: [30, 200], hB: [-20, 200], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0] }),
        K(0.2, { root: [0, 8], lean: 6, head: 10, hF: [44, -128], hB: [-20, 200], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0] }),
        K(0.3, { root: [0, 2], lean: -2, head: -6, hF: [70, -150], hB: [-20, 200], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0], glow: 1, face: { glow: 1, streak: 1 }, style: { eyeColor: C(205, 100, 66) } }, 'out'),
        K(0.5, { root: [0, 2], lean: -2, head: -6, hF: [70, -150], hB: [-20, 200], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0], glow: 1, face: { glow: 1 }, style: { eyeColor: C(205, 100, 66) } }),
        K(0.62, { root: [-30, 30], lean: -14, head: 10, hF: [60, -90], hB: [90, -60], handF: 'open', handB: 'open', fF: [20, 0], fB: [-70, 0], face: { open: 0.3 } }),
        K(0.84, { root: [-30, 34], lean: -14, head: 12, hF: [60, -90], hB: [90, -60], handF: 'open', handB: 'open', fF: [20, 0], fB: [-70, 0], face: { open: 0.3 } }),
        K(1, { root: [0, 4], lean: 2, hF: [30, 200], hB: [-20, 200], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0] }),
      ] }, { ...HERO, x: 250, calm: true, name: 'Kuroha Shiden', style: { color: C(0, 0, 10), eyes: 'glow', eyeColor: C(358, 100, 55), glowEyes: 0.5, auraHue: 358, coat: C(0, 0, 5), scarf: C(358, 70, 34) },
      keys: [
        K(0, { root: [0, 4], lean: 2, hF: [30, 200], hB: [-20, 200], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0] }),
        K(0.16, { root: [0, 10], lean: 8, head: 16, hF: [40, -130], hB: [-20, 200], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0], face: { open: 0.1 } }),
        K(0.28, { root: [0, 2], lean: -4, head: -8, hF: [150, 60], hB: [-60, 190], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0], glow: 1, face: { glow: 1, streak: 1 } }, 'out'),
        K(0.82, { root: [0, 2], lean: -5, head: -10, hF: [150, 64], hB: [-60, 190], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0], glow: 1, face: { glow: 1 } }),
        K(1, { root: [0, 4], lean: 2, hF: [30, 200], hB: [-20, 200], handF: 'open', handB: 'open', fF: [36, 0], fB: [-36, 0] }),
      ] }],
    fx: [
      { type: 'split', from: 0.28, to: 0.5, hue: 356, hue2: 208 },
      { type: 'flash', at: 0.27, dur: 0.04 },
      { type: 'glow', actor: 1, from: 0.24, to: 0.86 },
      { type: 'glow', actor: 0, from: 0.28, to: 0.5 },
      { type: 'rings', actor: 1, joint: 'head', from: 0.26, to: 0.42, hue: 356 },
      { type: 'rings', actor: 0, joint: 'head', from: 0.3, to: 0.44, hue: 208 },
      { type: 'redmoon', from: 0.48, to: 0.86, hue: 356 },
      { type: 'flash', at: 0.48, dur: 0.04 },
      { type: 'rings', actor: 1, joint: 'head', from: 0.54, to: 0.7, hue: 356 },
      { type: 'flash', at: 0.86, dur: 0.05 },
    ],
  },

  'lifeforce-ascension': {
    title: 'Lifeforce Ascension', frames: 96, fps: 24, still: 0.56, arena: 'highlands',
    lore: 'The final mode burns a lifetime in a minute. He decided a minute was enough.',
    actors: [{ ...HERO, name: 'Hinoe Kagutsu', style: { color: C(26, 95, 52), eyes: 'angry', eyeColor: C(48, 100, 75), glowEyes: 0.4, auraHue: 18, scarf: C(0, 0, 8), pants: C(0, 0, 10) },
      keys: [
        K(0),
        K(0.12, { root: [0, 60], lean: 20, head: 14, hF: [30, 130], hB: [10, 130], fF: [80, 0], fB: [-80, 0] }),
        K(0.42, { root: [0, 66], lean: 22, head: 16, hF: [40, 140], hB: [0, 140], fF: [82, 0], fB: [-82, 0], glow: 0.6, face: { shout: 0.6 } }),
        K(0.5, { root: [0, -6], lean: -10, head: -20, hF: [150, 90], hB: [-150, 90], handF: 'open', handB: 'open', fF: [82, 0], fB: [-82, 0], glow: 1, face: { shout: 1, glow: 1 } }, 'out'),
        K(0.66, { root: [0, 0], lean: -8, head: -16, hF: [140, 100], hB: [-140, 100], handF: 'open', handB: 'open', fF: [82, 0], fB: [-82, 0], glow: 1, face: { shout: 1, glow: 1 } }),
        K(0.76, { root: [60, 30], lean: 26, hF: [220, -30], hB: [-80, 60], fF: [160, 0], fB: [-60, 0], glow: 1, face: { glow: 1, shout: 1 } }, 'out'),
        K(0.9, { root: [30, 20], lean: 12, hF: [120, -10], hB: [60, 30], fF: [110, 0], fB: [-60, 0], glow: 0.7 }),
        K(1),
      ] }],
    fx: [
      { type: 'charge', from: 0.1, to: 0.5 },
      { type: 'rocks', from: 0.16, to: 0.7 },
      { type: 'aura', from: 0.42, to: 0.98, peak: 0.55, size: 1.5, hue: 18 },
      { type: 'bolts', from: 0.48, to: 0.72, hue: 30 },
      { type: 'pillar', from: 0.48, to: 0.7, hue: 24 },
      { type: 'shockwave', at: 0.5, dur: 0.24, size: 1.5, hue: 18 },
      { type: 'flash', at: 0.5, dur: 0.05 },
      { type: 'shake', at: 0.48, dur: 0.2, amp: 12 },
      { type: 'flame', joint: 'handF', from: 0.68, to: 0.84 },
      { type: 'impact', joint: 'handF', at: 0.76, dur: 0.14, size: 1.1, hue: 18 },
      { type: 'speed', from: 0.72, to: 0.86, dir: 0 },
      { type: 'glow', from: 0.4, to: 0.96 },
    ],
  },

  'surge-vs-decay': {
    title: 'Full Surge', frames: 96, fps: 24, still: 0.36, arena: 'city',
    lore: 'One hundred percent, through every limb at once. The ground never forgives him for it.',
    actors: [{ ...HERO, name: 'Shion Raiga', style: { color: C(150, 70, 36), eyes: 'angry', eyeColor: C(185, 100, 72), glowEyes: 0.9, auraHue: 150, gloves: C(0, 0, 96), belt: C(0, 0, 10), scarf: C(0, 80, 46) },
      keys: [
        K(0),
        K(0.18, { root: [-10, 80], lean: 26, head: 10, hF: [50, 60], hB: [20, 80], fF: [80, 0], fB: [-80, 0], glow: 0.7 }),
        K(0.34, { root: [20, -230], lean: -6, fF: [110, 250], fB: [-10, 200], hF: [70, -120], hB: [-80, 20], kneeF: [1, -0.6], glow: 1, face: { glow: 1, shout: 0.8 } }, 'out'),
        K(0.46, { root: [50, -200], lean: 36, fF: [230, 130], fB: [30, 240], kneeF: [0.4, -1], hF: [-40, -90], hB: [-100, 20], glow: 1, face: { glow: 1, shout: 1 } }),
        K(0.56, { root: [70, 60], lean: 30, fF: [200, 0], fB: [0, 0], hF: [80, 110], hB: [-70, 60], glow: 1, face: { glow: 1, shout: 1 } }, 'in'),
        K(0.74, { root: [60, 70], lean: 24, fF: [190, 0], fB: [0, 0], hF: [90, 120], hB: [-60, 70], glow: 0.8 }),
        K(1),
      ] }],
    fx: [
      { type: 'tint', from: 0.06, to: 0.94, hue: 268, amount: 0.3, light: 12 },
      { type: 'tendrils', joint: 'chest', from: 0.1, to: 0.92, hue: 185 },
      { type: 'lightning', from: 0.1, to: 0.9, hue: 165 },
      { type: 'glow', from: 0.1, to: 0.9 },
      { type: 'dust', joint: 'ankleF', at: 0.2, dur: 0.16 },
      { type: 'afterimage', from: 0.24, to: 0.58 },
      { type: 'arc', joint: 'ankleF', from: 0.4, to: 0.58, width: 32, hue: 140 },
      { type: 'impact', joint: 'ankleF', at: 0.56, dur: 0.14, size: 1.1, hue: 140 },
      { type: 'shockwave', at: 0.56, dur: 0.26, size: 1.5, hue: 140 },
      { type: 'rocks', from: 0.56, to: 0.9 },
      { type: 'shake', at: 0.56, dur: 0.16, amp: 16 },
      { type: 'flash', at: 0.56, dur: 0.05 },
    ],
  },

  'blast-escape': {
    title: 'Detonation', frames: 96, fps: 24, still: 0.39, arena: 'wasteland',
    lore: 'Sweat like nitroglycerin and a temper to match. Subtlety was never the plan.',
    actors: [{ ...HERO, scale: 0.96, name: 'Homura Tenka', style: { color: C(44, 90, 56), eyes: 'angry', eyeColor: C(0, 90, 50), auraHue: 30, pants: C(0, 0, 10), gloves: C(0, 0, 10), belt: C(0, 0, 20) },
      keys: [
        K(0),
        K(0.1, { root: [-10, 30], lean: -4, hF: [10, 40], hB: [-30, 60], handF: 'open', handB: 'open' }),
        K(0.16, { root: [20, 30], lean: 18, hF: [210, -20], hB: [-60, 60], handF: 'open', handB: 'open', fF: [110, 0], face: { shout: 1 } }, 'out'),
        K(0.26, { root: [-40, 30], lean: 2, hF: [150, -10], hB: [-60, 60], handF: 'open', handB: 'open', fF: [60, 0], fB: [-110, 0] }),
        K(0.36, { root: [-50, 50], lean: -10, hF: [-40, 30], hB: [-70, 40], handF: 'open', handB: 'open', fF: [50, 0], fB: [-120, 0], face: { laugh: 1 } }),
        K(0.42, { root: [10, 40], lean: 22, hF: [215, -30], hB: [200, 20], handF: 'open', handB: 'open', fF: [110, 0], fB: [-90, 0], face: { laugh: 1 } }, 'out'),
        K(0.56, { root: [-70, 40], lean: 0, hF: [150, -20], hB: [140, 20], handF: 'open', handB: 'open', fF: [30, 0], fB: [-140, 0] }),
        K(0.64, { root: [-40, 50], lean: 8, hF: [40, 150], hB: [-40, 150], handF: 'open', handB: 'open', elbowF: [1, 0], fF: [50, 0], fB: [-110, 0] }),
        K(0.72, { root: [-10, -200], lean: -6, hF: [50, 170], hB: [-50, 170], handF: 'open', handB: 'open', elbowF: [1, 0], fF: [60, 190], fB: [-70, 220], face: { shout: 1 } }, 'out'),
        K(0.9, { root: [0, 40], lean: 10, fF: [60, 0], fB: [-70, 0] }, 'in'),
        K(1),
      ] }],
    fx: [
      { type: 'explosion', joint: 'handF', at: 0.16, dur: 0.18, size: 0.8, hue: 30 },
      { type: 'shake', at: 0.16, dur: 0.1, amp: 9 },
      { type: 'droplets', from: 0.2, to: 0.42, hue: 42 },
      { type: 'explosion', joint: 'hands', at: 0.42, dur: 0.24, size: 1.5, hue: 40 },
      { type: 'sparkle', joint: 'head', from: 0.44, to: 0.64, hue: 45 },
      { type: 'shake', at: 0.42, dur: 0.14, amp: 15 },
      { type: 'flash', at: 0.42, dur: 0.04 },
      { type: 'explosion', joint: 'hands', at: 0.67, dur: 0.2, size: 1.0, hue: 30 },
      { type: 'shake', at: 0.67, dur: 0.1, amp: 10 },
      { type: 'dust', joint: 'ankleF', at: 0.9, dur: 0.1 },
      { type: 'tint', from: 0.38, to: 0.54, hue: 26, amount: 0.2 },
    ],
  },

  'abyss-core': {
    title: 'Abyss Core', frames: 96, fps: 24, still: 0.48, arena: 'wasteland',
    lore: 'He hid in the shadows so long the shadows started taking orders.',
    actors: [{ ...HERO, calm: true, name: 'Yami Kurou', style: { color: C(250, 20, 6), eyes: 'glow', eyeColor: C(270, 100, 70), glowEyes: 0.7, auraHue: 272, coat: C(250, 25, 4), shirt: C(0, 0, 86), weapon: 'katana', bladeColor: C(272, 40, 62), bladeGlow: C(275, 100, 78), hiltColor: C(270, 40, 20) },
      keys: [
        K(0, { root: [0, 6], lean: 2, hF: [60, 180], hB: [-30, 200], handB: 'open', fF: [40, 0], fB: [-40, 0], katana: 70 }),
        K(0.16, { root: [0, 6], lean: 4, hF: [70, 170], hB: [-30, 200], handB: 'open', fF: [40, 0], fB: [-40, 0], katana: 60 }),
        K(0.3, { root: [0, 0], lean: -4, head: -10, hF: [40, -210], hB: [-60, 150], handB: 'open', fF: [40, 0], fB: [-40, 0], katana: -90, glow: 1, face: { glow: 1 } }, 'out'),
        K(0.56, { root: [0, 0], lean: -6, head: -14, hF: [40, -216], hB: [-60, 150], handB: 'open', fF: [40, 0], fB: [-40, 0], katana: -90, glow: 1, face: { glow: 1 } }),
        K(0.64, { root: [20, 40], lean: 24, head: 6, hF: [200, 100], hB: [-80, 120], handB: 'open', fF: [100, 0], fB: [-50, 0], katana: 30, glow: 1, face: { glow: 1 } }, 'out'),
        K(0.9, { root: [10, 20], lean: 14, hF: [170, 130], hB: [-60, 140], handB: 'open', fF: [80, 0], fB: [-40, 0], katana: 50, glow: 0.5 }),
        K(1, { root: [0, 6], lean: 2, hF: [60, 180], hB: [-30, 200], handB: 'open', fF: [40, 0], fB: [-40, 0], katana: 70 }),
      ] }],
    fx: [
      { type: 'threads', from: 0.24, to: 0.6, hue: 285 },
      { type: 'halo', joint: 'tipF', from: 0.32, to: 0.6, hue: 285 },
      { type: 'nuke', joint: 'tipF', from: 0.3, to: 0.92, hue: 272 },
      { type: 'glow', from: 0.28, to: 0.92 },
      { type: 'rocks', from: 0.3, to: 0.6 },
      { type: 'shake', at: 0.58, dur: 0.3, amp: 20 },
      { type: 'flash', at: 0.58, dur: 0.08 },
    ],
  },

  'clear-sight': {
    title: 'Clear Sight', frames: 96, fps: 24, still: 0.72, arena: 'forest',
    lore: 'He stopped watching the world move. He watched it decide to.',
    actors: [{ ...HERO, x: 420, name: 'Tsukasa Mikage', style: { color: C(170, 34, 22), eyes: 'glow', eyeColor: C(180, 100, 80), auraHue: 176, scarf: C(150, 50, 30), weapon: 'katana', twoHand: true, bladeColor: C(0, 0, 12), bladeGlow: C(180, 100, 75) },
      keys: [
        K(0, { hF: [70, 60], hB: [110, 50], katana: -40 }),
        K(0.16, { root: [0, 10], lean: 2, hF: [70, 60], hB: [110, 50], katana: -40, xray: 1, face: { glow: 1 } }),
        K(0.44, { root: [0, 14], lean: 4, hF: [60, 64], hB: [100, 54], katana: -36, xray: 1, face: { glow: 1 } }),
        K(0.56, { root: [-30, 50], lean: 18, hF: [-70, 80], hB: [-10, 80], katana: 180, xray: 1, face: { glow: 1 } }),
        K(0.66, { root: [180, 40], lean: 28, hF: [200, 50], hB: [250, 60], fF: [270, 0], fB: [110, 0], katana: 10, xray: 0.5, face: { glow: 1 } }, 'out'),
        K(0.86, { root: [180, 36], lean: 24, hF: [190, 70], hB: [240, 80], fF: [270, 0], fB: [110, 0], katana: 20, xray: 0 }),
        K(1, { hF: [70, 60], hB: [110, 50], katana: -40 }),
      ] }],
    fx: [
      { type: 'tint', from: 0.14, to: 0.62, hue: 180, amount: 0.2, light: 20 },
      { type: 'rings', joint: 'head', from: 0.14, to: 0.3, hue: 180 },
      { type: 'slash', from: 0.57, to: 0.74 },
      { type: 'afterimage', from: 0.56, to: 0.7 },
      { type: 'speed', from: 0.56, to: 0.72, dir: 0 },
      { type: 'flash', at: 0.66, dur: 0.05 },
      { type: 'shake', at: 0.66, dur: 0.1, amp: 10 },
      { type: 'sparkle', joint: 'tip', from: 0.68, to: 0.88 },
    ],
  },

  'one-armed-stand': {
    title: 'One-Armed Stand', frames: 96, fps: 24, still: 0.46, arena: 'forest',
    lore: 'He lost the arm an hour ago. He found the rhythm of the fight just now.',
    actors: [{ ...HERO, x: 440, name: 'Raido Tsurugane', style: { color: C(10, 50, 22), eyes: 'angry', eyeColor: C(45, 100, 70), oneArm: 'F', weapon: 'cleaver', accent: C(45, 90, 55), bladeColor: C(30, 10, 72), bladeGlow: C(40, 100, 70), headband: C(45, 80, 56), auraHue: 40, belt: C(45, 80, 50), bandages: C(0, 0, 92) },
      keys: [
        K(0, { hB: [130, -40], katana: -60 }),
        K(0.2, { root: [-30, 40], lean: -8, hB: [60, -170], katana: -110, face: { shout: 0.5 } }),
        K(0.3, { root: [60, 50], lean: 30, hB: [230, 60], fF: [150, 0], fB: [-50, 0], katana: 25, face: { shout: 1 } }, 'out'),
        K(0.44, { root: [40, 30], lean: 6, hB: [-70, -150], fF: [130, 0], fB: [-50, 0], katana: 220 }),
        K(0.54, { root: [90, 50], lean: 32, hB: [240, 70], fF: [190, 0], fB: [-20, 0], katana: 30, face: { shout: 1 } }, 'out'),
        K(0.68, { root: [70, 20], lean: 2, hB: [90, -200], fF: [170, 0], fB: [-20, 0], katana: -90, glow: 1 }),
        K(0.86, { root: [50, 20], lean: 6, hB: [100, -190], fF: [140, 0], fB: [-30, 0], katana: -86, glow: 1 }),
        K(1, { hB: [130, -40], katana: -60 }),
      ] }],
    fx: [
      { type: 'tint', from: 0.02, to: 0.98, hue: 14, amount: 0.42, light: 30 },
      { type: 'embers', from: 0, to: 1, hue: 18 },
      { type: 'arc', joint: 'tipF', from: 0.2, to: 0.34, width: 36, hue: 44 },
      { type: 'explosion', joint: 'tipF', at: 0.3, dur: 0.2, size: 0.7, hue: 36 },
      { type: 'rings', joint: 'tipF', from: 0.3, to: 0.46, hue: 44 },
      { type: 'shake', at: 0.3, dur: 0.1, amp: 10 },
      { type: 'arc', joint: 'tipF', from: 0.44, to: 0.58, width: 36, hue: 44 },
      { type: 'explosion', joint: 'tipF', at: 0.54, dur: 0.22, size: 1.0, hue: 36 },
      { type: 'rings', joint: 'tipF', from: 0.54, to: 0.7, hue: 44 },
      { type: 'shake', at: 0.54, dur: 0.14, amp: 15 },
      { type: 'flash', at: 0.54, dur: 0.04 },
      { type: 'glow', from: 0.6, to: 0.92 },
      { type: 'sparkle', joint: 'tipF', from: 0.66, to: 0.9 },
    ],
  },

  'tide-and-gale': {
    title: 'Tide & Gale', frames: 96, fps: 24, still: 0.36, arena: 'courtyard',
    lore: 'Two rivals at dawn: one moves like a river, the other like the wind above it.',
    actors: [
      { name: 'Mizuchi Ren', x: 240, dir: 1, z: 3, style: { color: C(214, 60, 30), eyes: 'glow', eyeColor: C(195, 100, 80), auraHue: 205, coat: C(205, 60, 54), weapon: 'katana', twoHand: true, bladeColor: C(28, 40, 46), bladeGlow: C(195, 100, 72), hiltColor: C(28, 40, 30) },
        keys: [
          K(0, { hF: [70, 50], hB: [110, 40], katana: -40 }),
          K(0.14, { root: [-10, 40], lean: 8, hF: [-80, 50], hB: [-20, 60], katana: 200 }),
          K(0.3, { root: [0, 30], lean: 4, hF: [40, -170], hB: [90, -160], katana: -80 }),
          K(0.44, { root: [-10, 44], lean: 12, hF: [-60, 70], hB: [0, 70], katana: 170 }),
          K(0.54, { root: [-30, 50], lean: -8, hF: [-70, 40], hB: [-10, 40], katana: 190 }),
          K(0.62, { root: [70, 36], lean: 22, hF: [150, 10], hB: [200, 20], fF: [160, 0], fB: [-10, 0], katana: -24, face: { shout: 0.8 } }, 'out'),
          K(0.74, { root: [66, 36], lean: 20, hF: [146, 6], hB: [196, 16], fF: [160, 0], fB: [-10, 0], katana: -26, face: { shout: 0.8 } }),
          K(0.88, { root: [10, 20], lean: 4, hF: [70, 50], hB: [110, 40], katana: -40 }),
          K(1, { hF: [70, 50], hB: [110, 40], katana: -40 }),
        ] },
      { name: 'Kazane Hayate', x: 760, dir: -1, z: 2, style: { color: C(150, 30, 80), eyes: 'angry', eyeColor: C(150, 60, 20), auraHue: 130, coat: C(0, 0, 96), weapon: 'katana', twoHand: true, bladeColor: C(28, 40, 46), bladeGlow: C(130, 80, 80), hiltColor: C(28, 40, 30), hair: C(150, 20, 92) },
        keys: [
          K(0, { hF: [70, 50], hB: [110, 40], katana: -40 }),
          K(0.16, { root: [0, 50], lean: 16, hF: [40, 90], hB: [90, 90], katana: 30 }),
          K(0.3, { root: [0, 20], lean: -6, hF: [20, -180], hB: [70, -170], katana: -100 }),
          K(0.44, { root: [0, 46], lean: 14, hF: [90, 60], hB: [130, 60], katana: 10 }),
          K(0.54, { root: [-30, 50], lean: -8, hF: [-70, 40], hB: [-10, 40], katana: 190 }),
          K(0.62, { root: [70, 36], lean: 22, hF: [150, 10], hB: [200, 20], fF: [160, 0], fB: [-10, 0], katana: -24, face: { shout: 0.8 } }, 'out'),
          K(0.74, { root: [66, 36], lean: 20, hF: [146, 6], hB: [196, 16], fF: [160, 0], fB: [-10, 0], katana: -26, face: { shout: 0.8 } }),
          K(0.88, { root: [10, 20], lean: 4, hF: [70, 50], hB: [110, 40], katana: -40 }),
          K(1, { hF: [70, 50], hB: [110, 40], katana: -40 }),
        ] },
    ],
    fx: [
      { type: 'waterring', actor: 0, from: 0.08, to: 0.6, hue: 205 },
      { type: 'ribbon', actor: 0, joint: 'tipF', from: 0.1, to: 0.5, span: 0.16, hue: 205 },
      { type: 'vortex', actor: 1, from: 0.08, to: 0.6, hue: 125 },
      { type: 'wind', actor: 1, joint: 'tipF', from: 0.14, to: 0.5, span: 0.14, hue: 130 },
      { type: 'glow', actor: 0, from: 0.08, to: 0.8 }, { type: 'glow', actor: 1, from: 0.08, to: 0.8 },
      { type: 'speed', from: 0.56, to: 0.68, dir: 0 },
      { type: 'ribbon', actor: 0, joint: 'tipF', from: 0.54, to: 0.7, span: 0.1, hue: 205 },
      { type: 'wind', actor: 1, joint: 'tipF', from: 0.54, to: 0.7, span: 0.1, hue: 130 },
      { type: 'impact', actor: 0, joint: 'hands', at: 0.64, dur: 0.14, size: 1.3, hue: 170 },
      { type: 'rings', actor: 0, joint: 'hands', from: 0.62, to: 0.8, hue: 170 },
      { type: 'shockwave', actor: 0, at: 0.62, dur: 0.22, size: 1.0, hue: 170 },
      { type: 'flash', at: 0.62, dur: 0.04 },
      { type: 'shake', at: 0.62, dur: 0.12, amp: 12 },
      { type: 'dust', actor: 0, joint: 'ankleF', at: 0.62, dur: 0.16 }, { type: 'dust', actor: 1, joint: 'ankleF', at: 0.62, dur: 0.16 },
    ],
  },
};

// Stage palettes [edition I, edition II]: mid-tone ground so both dark and
// bright fighters read cleanly, near-black sky, pale horizon haze.
const stage = (gh, gs, gl, sh, ss, sl) => ({ ground: C(gh, gs, gl), sky0: C(sh, ss, sl), sky1: C(sh, ss, sl + 4), haze: C(gh, gs * 0.7, Math.min(84, gl + 22)), glow: C(gh, 80, 66) });
export const PALETTES = {
  highlands: [stage(24, 30, 40, 265, 18, 12), stage(200, 16, 42, 222, 30, 10)],
  wasteland: [stage(18, 26, 42, 250, 16, 12), stage(42, 22, 46, 20, 30, 9)],
  city: [stage(30, 16, 46, 350, 30, 10), stage(250, 12, 44, 262, 35, 9)],
  forest: [stage(205, 16, 46, 226, 35, 8), stage(285, 12, 44, 292, 30, 8)],
  courtyard: [stage(36, 34, 52, 215, 30, 14), stage(16, 32, 46, 250, 25, 11)],
};

/**
 * A scene with its variant applied. Variant 1 = canonical; variant 2 is
 * mirrored, relit (alternate palette) and recoloured so the two editions are
 * different pictures, not copies.
 */
export function sceneVariant(id, variant = 1) {
  const base = SCENES[id];
  if (!base) throw new Error(`unknown scene ${id}`);
  const palette = PALETTES[base.arena][variant === 2 ? 1 : 0];
  if (variant !== 2) return { id, variant, ...base, palette, mirror: false };
  const shift = (c, d) => (c && typeof c === 'object' && 'h' in c ? hsl(c.h + d, c.s, c.l) : c);
  const actors = base.actors.map((a, i) => {
    const d = i === 0 ? 0 : 28;  // protagonist keeps their identity colour; opponents shift
    const st = { ...a.style };
    for (const k of ['color', 'coat', 'scarf', 'cape', 'hood', 'pants', 'headband', 'bandages', 'belt']) if (k !== 'color' || d) st[k] = shift(st[k], d);
    return { ...a, style: st };
  });
  // Camera pushed in for a tighter, different framing.
  return { id, variant, ...base, actors, palette, mirror: true };
}

export const SCENE_IDS = Object.keys(SCENES);
