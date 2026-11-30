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

export const SCENES = {
  // 1 ------------------------------------------------------------------
  'monster-hunt': {
    title: 'Monster\'s Hunt', frames: 96, fps: 24, still: 0.62, arena: 'highlands',
    lore: 'Three champions came to end the hunter. The hunter was waiting for exactly three.',
    actors: [
      { name: 'Kurogane Rai', x: 500, dir: 1, z: 5, style: { color: C(0, 0, 14), eyes: 'angry', eyeColor: C(0, 90, 55), glowEyes: 0.6, auraHue: 0, bandages: C(40, 20, 90), scarf: C(0, 70, 30) },
        keys: [
          K(0),
          K(0.16, { root: [-10, 60], lean: 26, head: 10, hF: [40, 40], hB: [80, 10] }),
          K(0.24, { root: [40, -10], lean: -8, head: -14, hF: [140, -230], hB: [-40, 60], fF: [110, 0], face: { shout: 0.8 } }, 'out'),
          K(0.36, { root: [10, 30], lean: 34, hF: [-40, 60], hB: [60, 40], fF: [90, 0], fB: [-20, 0] }),
          K(0.44, { root: [0, 20], lean: 40, head: 6, fB: [-270, 220], fF: [70, 0], hF: [100, 60], hB: [-60, 80], kneeB: [-0.3, -1], face: { shout: 0.6 } }, 'out'),
          K(0.54, { root: [0, 30], lean: 6, fF: [70, 0], fB: [-60, 0] }),
          K(0.62, { root: [20, 40], lean: -6, head: -16, hF: [70, -210], handF: 'open', hB: [-30, 80], fF: [90, 0], fB: [-80, 0], face: { shout: 1 } }, 'out'),
          K(0.7, { root: [40, 60], lean: 30, hF: [150, 150], handF: 'fist', hB: [-30, 80], fF: [110, 0], fB: [-80, 0] }, 'out'),
          K(0.86, { root: [0, 10], lean: 2, head: -6, hF: [40, 180], hB: [-40, 180], fF: [50, 0], fB: [-50, 0], handF: 'open', handB: 'open', glow: 1 }),
          K(1),
        ] },
      { name: 'Azure Vanguard', x: 860, dir: -1, z: 2, style: { color: C(212, 70, 46), eyes: 'glow', eyeColor: C(200, 30, 96), cape: C(212, 60, 30), belt: C(45, 80, 55) },
        keys: [
          K(0, { root: [0, 16] }),
          K(0.14, { root: [180, 20], lean: 26, hF: [230, -20], fF: [250, 0], fB: [120, 0] }, 'out'),
          K(0.24, { ...HIT, root: [150, -60], lean: -40, fF: [200, 80], fB: [120, 60] }, 'out'),
          K(0.34, { ...FLY, root: [-120, -260] }, 'out'),
          K(0.5, { ...DOWN, root: [-300, 270] }, 'in'),
          K(0.94, { ...DOWN, root: [-300, 270] }),
          K(1, { root: [0, 16] }),
        ] },
      { name: 'Gilded Lancer', x: 140, dir: 1, z: 1, style: { color: C(42, 80, 54), eyes: 'glow', eyeColor: C(0, 0, 98), headband: C(0, 0, 95), pants: C(30, 40, 26) },
        keys: [
          K(0),
          K(0.3, { root: [170, 20], lean: 28, hF: [220, -40], fF: [240, 0], fB: [110, 0] }, 'out'),
          K(0.44, { ...HIT, root: [130, -40], fF: [180, 60], fB: [100, 40] }, 'out'),
          K(0.56, { ...FLY, root: [-160, -180] }, 'out'),
          K(0.7, { ...DOWN, root: [-260, 270] }, 'in'),
          K(0.94, { ...DOWN, root: [-260, 270] }),
          K(1),
        ] },
      { name: 'Jade Sentinel', x: 760, dir: -1, z: 3, style: { color: C(140, 55, 40), eyes: 'glow', eyeColor: C(120, 60, 90), hood: C(140, 40, 22) },
        keys: [
          K(0, { root: [60, -820], lean: 20, fF: [150, 740], fB: [80, 780] }),
          K(0.46, { root: [80, -820], lean: 30, fF: [170, 740], fB: [100, 780] }),
          K(0.6, { root: [270, -160], lean: 40, fF: [400, 120], fB: [260, 220], kneeF: [0.3, -1], face: { shout: 1 } }, 'in'),
          K(0.68, { ...HIT, root: [300, 60], lean: 60, fF: [330, 0], fB: [200, 30] }, 'out'),
          K(0.8, { ...DOWN, root: [200, 270], lean: 84, fF: [380, 0], fB: [350, 0], kneeF: [0, -1] }, 'in'),
          K(0.94, { ...DOWN, root: [200, 270], lean: 84, fF: [380, 0], fB: [350, 0], kneeF: [0, -1] }),
          K(1, { root: [60, -820], lean: 20, fF: [150, 740], fB: [80, 780] }),
        ] },
    ],
    camera: [cam(0, 500, 520, 1.05), cam(0.24, 600, 500, 1.25), cam(0.44, 380, 540, 1.2), cam(0.64, 520, 480, 1.3), cam(0.86, 500, 420, 1.65), cam(1, 500, 520, 1.05)],
    fx: [
      { type: 'impact', actor: 0, joint: 'handF', at: 0.24, dur: 0.1, size: 1.2 },
      { type: 'shake', at: 0.24, dur: 0.1, amp: 12 },
      { type: 'speed', from: 0.2, to: 0.32, dir: -90 },
      { type: 'impact', actor: 0, joint: 'ankleB', at: 0.44, dur: 0.12, size: 1.3 },
      { type: 'shake', at: 0.44, dur: 0.1, amp: 12 },
      { type: 'arc', actor: 0, joint: 'ankleB', from: 0.36, to: 0.5, width: 30 },
      { type: 'impact', actor: 0, joint: 'handF', at: 0.66, dur: 0.14, size: 1.6 },
      { type: 'shockwave', actor: 0, at: 0.7, dur: 0.22, size: 1.4 },
      { type: 'dust', actor: 2, joint: 'pelvis', at: 0.72, dur: 0.2 },
      { type: 'shake', at: 0.66, dur: 0.16, amp: 16 },
      { type: 'flash', at: 0.66, dur: 0.05 },
      { type: 'glow', actor: 0, from: 0.76, to: 0.96 },
      { type: 'flash', at: 0.955, dur: 0.045 },
    ],
  },

  // 2 ------------------------------------------------------------------
  'boundless-realm': {
    title: 'Boundless Realm', frames: 96, fps: 24, still: 0.58, arena: 'city',
    lore: 'He opened his hand, and the world became a place where only he was allowed to move.',
    actors: [
      { name: 'Sorai the Unbound', x: 300, dir: 1, z: 3, style: { color: C(200, 30, 88), eyes: 'glow', eyeColor: C(196, 100, 70), glowEyes: 0.8, auraHue: 205, coat: C(222, 40, 12), shortSleeve: false },
        keys: [
          K(0, { root: [0, 4], lean: 0, hF: [30, 170], hB: [-30, 170], handF: 'open', handB: 'open', fF: [40, 0], fB: [-40, 0] }),
          K(0.18, { root: [0, 4], lean: 0, hF: [30, 170], hB: [-30, 170], handF: 'open', handB: 'open', fF: [40, 0], fB: [-40, 0] }),
          K(0.28, { root: [0, 0], lean: -4, head: -6, hF: [170, -110], handF: 'open', hB: [-30, 170], handB: 'open', fF: [40, 0], fB: [-40, 0], glow: 1, face: { glow: 1 } }, 'out'),
          K(0.86, { root: [0, 0], lean: -4, head: -8, hF: [172, -116], handF: 'open', hB: [-30, 170], handB: 'open', fF: [40, 0], fB: [-40, 0], glow: 1, face: { glow: 1 } }),
          K(1, { root: [0, 4], lean: 0, hF: [30, 170], hB: [-30, 170], handF: 'open', handB: 'open', fF: [40, 0], fB: [-40, 0] }),
        ] },
      { name: 'Ironvein Challenger', x: 860, dir: -1, z: 2, style: { color: C(14, 50, 40), eyes: 'angry', eyeColor: C(0, 0, 96), bandages: C(40, 20, 88), belt: C(0, 0, 10) },
        keys: [
          K(0, { root: [60, 20], lean: 26, hF: [60, -40], fF: [140, 0], fB: [-20, 0] }),
          K(0.16, { root: [150, -150], lean: 18, hF: [-40, -60], hB: [60, -30], fF: [240, 120], fB: [100, 160], face: { shout: 1 } }, 'out'),
          K(0.28, { root: [190, -170], lean: 30, hF: [210, -10], hB: [-60, 40], fF: [270, 140], fB: [130, 160], face: { shout: 1 } }),
          K(0.86, { root: [194, -164], lean: 31, hF: [214, -6], hB: [-60, 44], fF: [274, 146], fB: [134, 166], face: { open: 0.15, shout: 0.4 }, style: { eyeColor: C(205, 90, 70) } }),
          K(0.94, { root: [190, 260], lean: 70, ...{ hF: [120, 40], hB: [60, 20], fF: [270, 0], fB: [190, 0] }, face: { open: 0 } }, 'in'),
          K(1, { root: [60, 20], lean: 26, hF: [60, -40], fF: [140, 0], fB: [-20, 0] }),
        ] },
    ],
    camera: [cam(0, 560, 520, 1.1), cam(0.18, 600, 470, 1.2), cam(0.3, 440, 440, 1.35), cam(0.75, 420, 400, 1.75), cam(0.9, 500, 500, 1.15), cam(1, 560, 520, 1.1)],
    fx: [
      { type: 'speed', from: 0.06, to: 0.22, dir: 180 },
      { type: 'realm', actor: 0, joint: 'handF', from: 0.28, to: 0.92, hue: 230 },
      { type: 'flash', at: 0.28, dur: 0.05 },
      { type: 'shake', at: 0.28, dur: 0.1, amp: 10 },
      { type: 'glow', actor: 0, from: 0.26, to: 0.92 },
      { type: 'impact', actor: 1, joint: 'head', at: 0.88, dur: 0.1, size: 1 },
      { type: 'flash', at: 0.955, dur: 0.045 },
    ],
  },

  // 3 ------------------------------------------------------------------
  'calamity-laughter': {
    title: 'Laughter of Calamity', frames: 96, fps: 24, still: 0.4, arena: 'city',
    lore: 'He never lifted a finger. The city came apart in time with his laughter.',
    actors: [
      { name: 'Oni-Ou Garanmaru', x: 420, dir: 1, z: 3, scale: 1.12, style: { color: C(352, 60, 26), eyes: 'angry', eyeColor: C(48, 100, 60), glowEyes: 1, auraHue: 350, mouthColor: C(0, 0, 4), belt: C(0, 0, 6), pants: C(0, 0, 8) },
        keys: [
          K(0, { root: [0, 6], lean: -6, head: -10, hF: [150, 40], hB: [-150, 40], handF: 'open', handB: 'open', fF: [70, 0], fB: [-70, 0] }),
          K(0.12, { root: [0, 14], lean: -20, head: -32, hF: [170, -40], hB: [-170, -40], handF: 'open', handB: 'open', fF: [70, 0], fB: [-70, 0], face: { laugh: 1 } }),
          K(0.3, { root: [0, 2], lean: -14, head: -24, hF: [150, -10], hB: [-160, -30], handF: 'open', handB: 'open', fF: [70, 0], fB: [-70, 0], face: { laugh: 1 } }),
          K(0.48, { root: [0, 16], lean: -24, head: -36, hF: [40, -150], hB: [-170, -40], handF: 'open', handB: 'open', fF: [70, 0], fB: [-70, 0], face: { laugh: 1 } }),
          K(0.66, { root: [0, 4], lean: -12, head: -22, hF: [170, -40], hB: [-150, -20], handF: 'open', handB: 'open', fF: [70, 0], fB: [-70, 0], face: { laugh: 1 } }),
          K(0.84, { root: [0, 14], lean: -22, head: -34, hF: [150, -60], hB: [-170, -40], handF: 'open', handB: 'open', fF: [70, 0], fB: [-70, 0], face: { laugh: 1 } }),
          K(1, { root: [0, 6], lean: -6, head: -10, hF: [150, 40], hB: [-150, 40], handF: 'open', handB: 'open', fF: [70, 0], fB: [-70, 0] }),
        ] },
      { name: 'Seiryu Kaito', x: 790, dir: -1, z: 2, style: { color: C(208, 60, 50), eyes: 'glow', eyeColor: C(0, 0, 98), headband: C(0, 0, 96), weapon: 'katana' },
        keys: [
          K(0, { ...KNEEL, hF: [80, 60], katana: -40 }),
          K(0.2, { root: [30, 20], lean: 20, hF: [80, -40], katana: -60, face: { shout: 0.8 } }),
          K(0.26, { ...HIT, root: [-20, 18], katana: 220 }, 'out'),
          K(0.42, { root: [20, 30], lean: 20, hF: [80, -40], katana: -60 }),
          K(0.46, { ...HIT, root: [-60, 10], katana: 200 }, 'out'),
          K(0.66, { ...FLY, root: [-80, -160], katana: 120 }, 'out'),
          K(0.8, { ...DOWN, root: [-200, 270], katana: 10 }, 'in'),
          K(0.92, { ...KNEEL, root: [0, 120], hF: [80, 60], katana: -40 }),
          K(1, { ...KNEEL, hF: [80, 60], katana: -40 }),
        ] },
    ],
    camera: [cam(0, 500, 520, 1.05), cam(0.2, 440, 420, 1.55, -3), cam(0.45, 560, 520, 1.15, 2), cam(0.7, 430, 400, 1.6, -3), cam(1, 500, 520, 1.05)],
    fx: [
      { type: 'slashstorm', from: 0.05, to: 0.95, count: 34, hue: 352 },
      { type: 'impact', actor: 1, joint: 'chest', at: 0.26, dur: 0.1, size: 0.9, hue: 352 },
      { type: 'impact', actor: 1, joint: 'head', at: 0.46, dur: 0.1, size: 1, hue: 352 },
      { type: 'impact', actor: 1, joint: 'pelvis', at: 0.64, dur: 0.12, size: 1.3, hue: 352 },
      { type: 'shake', at: 0.26, dur: 0.08, amp: 8 }, { type: 'shake', at: 0.46, dur: 0.08, amp: 8 }, { type: 'shake', at: 0.64, dur: 0.14, amp: 14 },
      { type: 'glow', actor: 0, from: 0.05, to: 0.95 },
      { type: 'tint', from: 0.1, to: 0.9, hue: 352, amount: 0.18 },
    ],
  },

  // 4 ------------------------------------------------------------------
  'crimson-moon-illusion': {
    title: 'Crimson Moon Illusion', frames: 96, fps: 24, still: 0.5, arena: 'forest',
    lore: 'One look into the scarlet eye and the duel moved somewhere only one of them could leave.',
    actors: [
      { name: 'Kuroha Shiden', x: 260, dir: 1, z: 3, style: { color: C(0, 0, 12), eyes: 'glow', eyeColor: C(358, 100, 55), glowEyes: 0.5, auraHue: 358, coat: C(0, 0, 6), scarf: C(358, 70, 34) },
        keys: [
          K(0),
          K(0.2, { root: [-10, 20], lean: 2, head: 4, hF: [40, -40], hB: [80, -20] }),
          K(0.28, { root: [0, 8], lean: -4, head: -6, hF: [40, 120], hB: [-40, 140], handF: 'open', handB: 'open', glow: 1, face: { glow: 1, streak: 1 } }, 'out'),
          K(0.55, { root: [60, 8], lean: 2, hF: [40, 120], hB: [-40, 140], handF: 'open', handB: 'open', fF: [140, 0], fB: [20, 0], glow: 1, face: { glow: 1 } }),
          K(0.78, { root: [80, 8], lean: 2, hF: [40, 120], hB: [-40, 140], handF: 'open', handB: 'open', fF: [160, 0], fB: [40, 0], glow: 1, face: { glow: 1 } }),
          K(0.88, { root: [30, 20], lean: -16, head: -10, fF: [110, 0], fB: [-20, 0], hF: [-30, -80], hB: [40, -40] }, 'out'),
          K(1),
        ] },
      { name: 'Gin Kazemaru', x: 760, dir: -1, z: 2, style: { color: C(210, 10, 64), eyes: 'single', eyeColor: C(0, 0, 98), mask: C(220, 30, 18), coat: C(218, 30, 26), weapon: 'katana', bladeColor: C(210, 10, 80) },
        keys: [
          K(0, { katana: -60 }),
          K(0.16, { root: [130, 20], lean: 30, hF: [200, -20], fF: [200, 0], fB: [70, 0], katana: 10, face: { shout: 0 } }, 'out'),
          K(0.3, { root: [170, -70], lean: -2, head: 8, hF: [10, 60], hB: [-10, 70], fF: [200, 60], fB: [150, 70], handF: 'open', katana: 90, face: { open: 0.15 } }, 'out'),
          K(0.74, { root: [172, -74], lean: -4, head: 10, hF: [8, 62], hB: [-12, 72], fF: [200, 64], fB: [152, 72], handF: 'open', katana: 92, face: { open: 0.1 } }),
          K(0.82, { root: [140, 20], lean: 12, hF: [80, -60], fF: [200, 0], fB: [70, 0], katana: -40, face: { glow: 1 }, style: { eyeColor: C(195, 100, 66) } }, 'out'),
          K(1, { katana: -60 }),
        ] },
    ],
    camera: [cam(0, 520, 520, 1.1), cam(0.22, 560, 500, 1.25), cam(0.28, 340, 390, 2.4), cam(0.4, 470, 480, 1.3), cam(0.75, 500, 460, 1.4), cam(0.85, 560, 500, 1.2), cam(1, 520, 520, 1.1)],
    fx: [
      { type: 'redmoon', from: 0.27, to: 0.84, hue: 356 },
      { type: 'flash', at: 0.27, dur: 0.04 },
      { type: 'glow', actor: 0, from: 0.26, to: 0.84 },
      { type: 'rings', actor: 0, joint: 'head', from: 0.26, to: 0.4, hue: 356 },
      { type: 'speed', from: 0.08, to: 0.2, dir: 180 },
      { type: 'impact', actor: 1, joint: 'head', at: 0.82, dur: 0.1, size: 1.2, hue: 195 },
      { type: 'flash', at: 0.82, dur: 0.06 },
      { type: 'shake', at: 0.82, dur: 0.1, amp: 12 },
    ],
  },

  // 5 ------------------------------------------------------------------
  'lifeforce-ascension': {
    title: 'Lifeforce Ascension', frames: 96, fps: 24, still: 0.66, arena: 'highlands',
    lore: 'The final mode burns a lifetime in a minute. He decided a minute was enough.',
    actors: [
      { name: 'Hinoe Kagutsu', x: 330, dir: 1, z: 3, style: { color: C(26, 95, 52), eyes: 'angry', eyeColor: C(48, 100, 75), glowEyes: 0.4, auraHue: 18, scarf: C(0, 0, 8), pants: C(0, 0, 10) },
        keys: [
          K(0),
          K(0.12, { root: [0, 56], lean: 20, head: 14, hF: [10, 130], hB: [-10, 130], fF: [90, 0], fB: [-90, 0], elbowF: [1, 0], elbowB: [-1, 0] }),
          K(0.4, { root: [0, 60], lean: 22, head: 16, hF: [30, 140], hB: [-30, 140], fF: [92, 0], fB: [-92, 0], elbowF: [1, 0], elbowB: [-1, 0], glow: 0.6, face: { shout: 0.6 } }),
          K(0.48, { root: [0, -10], lean: -8, head: -20, hF: [150, 80], hB: [-150, 80], handF: 'open', handB: 'open', fF: [92, 0], fB: [-92, 0], glow: 1, face: { shout: 1, glow: 1 } }, 'out'),
          K(0.6, { root: [0, 30], lean: 26, hF: [40, -40], hB: [100, -10], fF: [110, 0], fB: [-70, 0], glow: 1, face: { glow: 1 } }),
          K(0.66, { root: [300, 20], lean: 32, hF: [230, -30], hB: [-110, 70], fF: [420, 0], fB: [250, 40], glow: 1, face: { glow: 1, shout: 1 } }, 'out'),
          K(0.84, { root: [280, 24], lean: 28, hF: [220, -30], hB: [-110, 70], fF: [410, 0], fB: [240, 30], glow: 1, face: { glow: 1 } }),
          K(1),
        ] },
      { name: 'Gorgath the Mountain', x: 820, dir: -1, z: 2, scale: 1.3, style: { color: C(270, 30, 20), eyes: 'angry', eyeColor: C(280, 100, 70), glowEyes: 0.8, belt: C(0, 0, 4), bandages: C(30, 20, 60) },
        keys: [
          K(0, { root: [0, 10], lean: 4, hF: [80, 30], hB: [120, 50] }),
          K(0.56, { root: [0, 10], lean: 10, hF: [140, -40], hB: [160, 0], face: { shout: 0.7 } }),
          K(0.68, { ...HIT, root: [-90, -30], lean: -40 }, 'out'),
          K(0.78, { ...FLY, root: [-360, -140] }, 'out'),
          K(0.94, { ...DOWN, root: [-420, 270] }, 'in'),
          K(1, { root: [0, 10], lean: 4, hF: [80, 30], hB: [120, 50] }),
        ] },
    ],
    camera: [cam(0, 480, 520, 1.1), cam(0.12, 380, 470, 1.6), cam(0.45, 360, 430, 1.85), cam(0.55, 420, 520, 1.2), cam(0.68, 640, 480, 1.35), cam(0.86, 700, 520, 1.2), cam(1, 480, 520, 1.1)],
    fx: [
      { type: 'charge', actor: 0, from: 0.1, to: 0.48 },
      { type: 'aura', actor: 0, from: 0.4, to: 0.98, peak: 0.5, size: 1.4, hue: 18 },
      { type: 'rocks', actor: 0, from: 0.2, to: 0.6 },
      { type: 'bolts', actor: 0, from: 0.46, to: 0.62, hue: 30 },
      { type: 'shockwave', actor: 0, at: 0.48, dur: 0.22, size: 1.3, hue: 18 },
      { type: 'flash', at: 0.48, dur: 0.05 },
      { type: 'shake', at: 0.46, dur: 0.14, amp: 12 },
      { type: 'afterimage', actor: 0, from: 0.6, to: 0.72 },
      { type: 'speed', from: 0.6, to: 0.72, dir: 0 },
      { type: 'impact', actor: 0, joint: 'handF', at: 0.67, dur: 0.14, size: 1.8, hue: 18 },
      { type: 'shake', at: 0.67, dur: 0.16, amp: 18 },
      { type: 'flash', at: 0.67, dur: 0.05 },
      { type: 'dust', actor: 1, joint: 'pelvis', at: 0.9, dur: 0.1 },
      { type: 'glow', actor: 0, from: 0.4, to: 0.95 },
      { type: 'flash', at: 0.955, dur: 0.045 },
    ],
  },

  // 6 ------------------------------------------------------------------
  'surge-vs-decay': {
    title: 'Full Surge vs. Decay', frames: 96, fps: 24, still: 0.5, arena: 'city',
    lore: 'Everything the pale one touched turned to dust. So the boy decided never to be touched.',
    actors: [
      { name: 'Shion Raiga', x: 300, dir: 1, z: 3, style: { color: C(150, 70, 38), eyes: 'angry', eyeColor: C(0, 0, 98), auraHue: 140, gloves: C(0, 0, 96), belt: C(0, 0, 10), scarf: C(0, 80, 46) },
        keys: [
          K(0),
          K(0.2, { root: [-10, 50], lean: 22, hF: [40, 30], hB: [80, 0], fF: [80, 0], fB: [-80, 0], glow: 0.6 }),
          K(0.34, { root: [180, -260], lean: 10, fF: [260, 300], fB: [180, 260], hF: [60, -80], hB: [-60, 40], kneeF: [1, -0.6], kneeB: [1, -0.6], glow: 1, face: { glow: 1 } }, 'out'),
          K(0.5, { root: [300, -200], lean: 42, fF: [520, 120], fB: [320, 240], kneeF: [0.3, -1], hF: [-30, -80], hB: [-90, 30], glow: 1, face: { glow: 1, shout: 1 } }),
          K(0.6, { root: [360, -40], lean: 54, fF: [560, 40], fB: [380, 150], kneeF: [0.3, -1], hF: [-30, -80], hB: [-90, 30], glow: 1, face: { glow: 1, shout: 1 } }, 'in'),
          K(0.74, { root: [250, 30], lean: 12, fF: [340, 0], fB: [190, 0], glow: 0.8 }, 'out'),
          K(1),
        ] },
      { name: 'Haizo the Pale', x: 760, dir: -1, z: 2, style: { color: C(205, 18, 70), eyes: 'angry', eyeColor: C(0, 100, 55), glowEyes: 1, coat: C(220, 20, 14), auraHue: 0, hair: C(200, 10, 82) },
        keys: [
          K(0, { root: [0, 8], lean: 8, hF: [100, 60], hB: [40, 120], handF: 'open', handB: 'open' }),
          K(0.12, { root: [0, 80], lean: 40, head: 10, hF: [150, 190], hB: [40, 150], handF: 'open', handB: 'open', fF: [90, 0], fB: [-70, 0], face: { laugh: 0.6 } }, 'out'),
          K(0.5, { root: [0, 70], lean: 30, head: -6, hF: [140, 180], hB: [40, 150], handF: 'open', handB: 'open', fF: [90, 0], fB: [-70, 0] }),
          K(0.6, { ...HIT, root: [-40, 40], lean: -48 }, 'out'),
          K(0.72, { ...FLY, root: [-280, -60] }, 'out'),
          K(0.86, { ...DOWN, root: [-330, 270] }, 'in'),
          K(0.94, { ...DOWN, root: [-330, 270] }),
          K(1, { root: [0, 8], lean: 8, hF: [100, 60], hB: [40, 120], handF: 'open', handB: 'open' }),
        ] },
    ],
    camera: [cam(0, 520, 520, 1.1), cam(0.14, 640, 560, 1.35), cam(0.36, 480, 360, 1.15), cam(0.58, 640, 470, 1.4, 3), cam(0.8, 560, 520, 1.15), cam(1, 520, 520, 1.1)],
    fx: [
      { type: 'decay', actor: 1, joint: 'handF', from: 0.12, to: 0.6 },
      { type: 'dust', actor: 1, joint: 'handF', at: 0.14, dur: 0.3 },
      { type: 'shake', at: 0.12, dur: 0.2, amp: 7 },
      { type: 'lightning', actor: 0, from: 0.18, to: 0.8, hue: 140 },
      { type: 'afterimage', actor: 0, from: 0.3, to: 0.64 },
      { type: 'arc', actor: 0, joint: 'ankleF', from: 0.4, to: 0.62, width: 30, hue: 140 },
      { type: 'impact', actor: 0, joint: 'ankleF', at: 0.6, dur: 0.14, size: 1.7, hue: 140 },
      { type: 'shockwave', actor: 1, at: 0.62, dur: 0.2, size: 1.1, hue: 140 },
      { type: 'shake', at: 0.6, dur: 0.14, amp: 16 },
      { type: 'flash', at: 0.6, dur: 0.05 },
      { type: 'glow', actor: 0, from: 0.2, to: 0.8 },
      { type: 'flash', at: 0.955, dur: 0.045 },
    ],
  },

  // 7 ------------------------------------------------------------------
  'blast-escape': {
    title: 'Blast Escape', frames: 96, fps: 24, still: 0.3, arena: 'wasteland',
    lore: 'The giant laughed the whole way. The boy kept blowing up its fingers anyway.',
    actors: [
      { name: 'Homura Tenka', x: 700, dir: -1, z: 3, scale: 0.92, style: { color: C(44, 90, 56), eyes: 'angry', eyeColor: C(0, 90, 50), auraHue: 30, pants: C(0, 0, 10), gloves: C(0, 0, 10), belt: C(0, 0, 20) },
        keys: [
          K(0, { root: [-40, 40], lean: -20, hF: [120, -10], hB: [100, 40], handF: 'open', fF: [-10, 0], fB: [-120, 0] }),
          K(0.14, { root: [-150, -120], lean: -30, hF: [150, 50], hB: [130, 80], handF: 'open', handB: 'open', fF: [-150, 120], fB: [-240, 90], face: { shout: 1 } }, 'out'),
          K(0.3, { root: [-230, -70], lean: -12, hF: [200, -20], hB: [170, 30], handF: 'open', handB: 'open', fF: [-200, 60], fB: [-290, 40] }),
          K(0.4, { root: [-260, -40], lean: -6, hF: [210, -30], hB: [180, 10], handF: 'open', handB: 'open', fF: [-230, 40], fB: [-300, 30], face: { shout: 1 } }, 'out'),
          K(0.58, { root: [-330, -170], lean: -34, hF: [160, 60], hB: [140, 90], handF: 'open', handB: 'open', fF: [-330, 150], fB: [-420, 120] }, 'out'),
          K(0.78, { root: [-380, 30], lean: -14, hF: [180, -30], hB: [150, 20], handF: 'open', fF: [-330, 0], fB: [-450, 0] }, 'in'),
          K(1, { root: [-40, 40], lean: -20, hF: [120, -10], hB: [100, 40], handF: 'open', fF: [-10, 0], fB: [-120, 0] }),
        ] },
      { name: 'The Hollow Tyrant', x: 170, dir: 1, z: 2, scale: 1.5, style: { color: C(240, 10, 8), eyes: 'angry', eyeColor: C(0, 0, 100), glowEyes: 1, mouthColor: C(0, 90, 40), coat: C(240, 10, 4), auraHue: 260 },
        keys: [
          K(0, { root: [0, 10], lean: 18, head: -12, hF: [230, -40], hB: [60, 40], handF: 'open', handB: 'open', face: { laugh: 1 } }),
          K(0.28, { root: [80, 20], lean: 26, head: -16, hF: [240, -10], hB: [40, 60], handF: 'open', handB: 'open', fF: [180, 0], fB: [10, 0], face: { laugh: 1 } }),
          K(0.42, { root: [90, 14], lean: 8, head: -26, hF: [130, -150], hB: [40, 60], handF: 'open', handB: 'open', fF: [180, 0], fB: [20, 0], face: { laugh: 1 } }, 'out'),
          K(0.62, { root: [150, 20], lean: 28, head: -18, hF: [240, 0], hB: [80, 60], handF: 'open', handB: 'open', fF: [250, 0], fB: [80, 0], face: { laugh: 1 } }),
          K(1, { root: [0, 10], lean: 18, head: -12, hF: [230, -40], hB: [60, 40], handF: 'open', handB: 'open', face: { laugh: 1 } }),
        ] },
    ],
    camera: [cam(0, 500, 450, 0.92), cam(0.3, 540, 430, 1.0), cam(0.42, 480, 400, 1.08, -2), cam(0.7, 560, 450, 0.98), cam(1, 500, 450, 0.92)],
    fx: [
      { type: 'explosion', actor: 0, joint: 'hands', at: 0.12, dur: 0.18, size: 0.9, hue: 30 },
      { type: 'shake', at: 0.12, dur: 0.1, amp: 10 },
      { type: 'explosion', actor: 1, joint: 'handF', at: 0.4, dur: 0.22, size: 1.4, hue: 28 },
      { type: 'shake', at: 0.4, dur: 0.14, amp: 16 },
      { type: 'flash', at: 0.4, dur: 0.04 },
      { type: 'explosion', actor: 0, joint: 'hands', at: 0.56, dur: 0.18, size: 0.9, hue: 30 },
      { type: 'speed', from: 0.1, to: 0.7, dir: 180 },
      { type: 'dust', actor: 0, joint: 'ankleF', at: 0.78, dur: 0.18 },
      { type: 'tint', from: 0.36, to: 0.52, hue: 26, amount: 0.25 },
      { type: 'flash', at: 0.955, dur: 0.045 },
    ],
  },

  // 8 ------------------------------------------------------------------
  'abyss-core': {
    title: 'Abyss Core', frames: 96, fps: 24, still: 0.5, arena: 'wasteland',
    lore: 'He hid in the shadows so long the shadows started taking orders.',
    actors: [
      { name: 'Yami Kurou', x: 330, dir: 1, z: 4, style: { color: C(250, 20, 6), eyes: 'glow', eyeColor: C(270, 100, 70), glowEyes: 0.7, auraHue: 272, coat: C(250, 25, 4), shirt: C(0, 0, 86), weapon: 'katana', bladeColor: C(272, 40, 62), bladeGlow: C(275, 100, 78), hiltColor: C(270, 40, 20) },
        keys: [
          K(0, { root: [0, 6], lean: 2, hF: [60, 150], hB: [-30, 170], handB: 'open', fF: [40, 0], fB: [-40, 0], katana: 70 }),
          K(0.16, { root: [90, 6], lean: 2, hF: [60, 150], hB: [-30, 170], handB: 'open', fF: [140, 0], fB: [40, 0], katana: 70 }),
          K(0.3, { root: [100, 0], lean: -4, head: -10, hF: [40, -200], hB: [-60, 130], handB: 'open', fF: [150, 0], fB: [40, 0], katana: -90, glow: 1, face: { glow: 1 } }, 'out'),
          K(0.54, { root: [100, 0], lean: -6, head: -14, hF: [40, -206], hB: [-60, 130], handB: 'open', fF: [150, 0], fB: [40, 0], katana: -90, glow: 1, face: { glow: 1 } }),
          K(0.62, { root: [110, 30], lean: 24, head: 6, hF: [200, 80], hB: [-80, 100], handB: 'open', fF: [190, 0], fB: [10, 0], katana: 30, glow: 1, face: { glow: 1 } }, 'out'),
          K(0.9, { root: [100, 20], lean: 16, hF: [170, 110], hB: [-60, 120], handB: 'open', fF: [180, 0], fB: [20, 0], katana: 50, glow: 0.5 }),
          K(1, { root: [0, 6], lean: 2, hF: [60, 150], hB: [-30, 170], handB: 'open', fF: [40, 0], fB: [-40, 0], katana: 70 }),
        ] },
      { name: 'Cultist Vanguard', x: 760, dir: -1, z: 2, scale: 0.9, style: { color: C(0, 0, 40), eyes: 'glow', eyeColor: C(50, 100, 60), hood: C(0, 0, 22), weapon: 'katana' },
        keys: [K(0, { katana: -50 }), K(0.5, { root: [20, 20], lean: -10, katana: -50, face: { open: 0.6 } }), K(0.6, { ...FLY, root: [-200, -200], katana: 160, style: { ghost: 0.5 } }, 'out'), K(0.9, { ...FLY, root: [-400, -500], katana: 200, style: { ghost: 0 } }), K(1, { katana: -50 })] },
      { name: 'Cultist Warden', x: 900, dir: -1, z: 1, scale: 0.86, style: { color: C(0, 0, 32), eyes: 'glow', eyeColor: C(50, 100, 60), hood: C(0, 0, 18) },
        keys: [K(0), K(0.5, { root: [-10, 30], lean: -14, face: { open: 0.6 } }), K(0.62, { ...FLY, root: [-150, -260], style: { ghost: 0.4 } }, 'out'), K(0.9, { ...FLY, root: [-300, -600], style: { ghost: 0 } }), K(1)] },
    ],
    camera: [cam(0, 520, 520, 1.05), cam(0.16, 460, 480, 1.2), cam(0.3, 440, 340, 1.5), cam(0.54, 470, 420, 1.2), cam(0.62, 520, 520, 1.0), cam(0.9, 460, 460, 1.4), cam(1, 520, 520, 1.05)],
    fx: [
      { type: 'nuke', actor: 0, joint: 'tipF', from: 0.3, to: 0.9, hue: 272 },
      { type: 'glow', actor: 0, from: 0.28, to: 0.92 },
      { type: 'shake', at: 0.56, dur: 0.3, amp: 20 },
      { type: 'flash', at: 0.56, dur: 0.08 },
      { type: 'rocks', actor: 0, from: 0.3, to: 0.6 },
      { type: 'flash', at: 0.955, dur: 0.045 },
    ],
  },

  // 9 ------------------------------------------------------------------
  'clear-sight': {
    title: 'Clear Sight', frames: 96, fps: 24, still: 0.66, arena: 'forest',
    lore: 'He stopped watching the fists. He watched the muscles decide to move.',
    actors: [
      { name: 'Tsukasa Mikage', x: 250, dir: 1, z: 3, style: { color: C(170, 30, 26), eyes: 'glow', eyeColor: C(180, 100, 80), auraHue: 176, scarf: C(150, 50, 30), weapon: 'katana', twoHand: true, bladeColor: C(0, 0, 12), bladeGlow: C(180, 100, 75) },
        keys: [
          K(0, { hF: [60, 40], hB: [110, 30], katana: -40 }),
          K(0.2, { root: [-30, 30], lean: -14, hF: [50, 50], hB: [100, 40], katana: -30, xray: 1, face: { glow: 1 } }),
          K(0.3, { root: [-10, 40], lean: 16, head: 10, hF: [50, 50], hB: [100, 40], katana: -30, xray: 1, face: { glow: 1 } }),
          K(0.4, { root: [-40, 10], lean: -18, head: -8, hF: [50, 40], hB: [100, 30], katana: -30, xray: 1, face: { glow: 1 } }),
          K(0.52, { root: [0, 50], lean: 20, hF: [-60, 70], hB: [0, 70], katana: 180, xray: 1, face: { glow: 1 } }),
          K(0.62, { root: [520, 40], lean: 30, hF: [200, 40], hB: [250, 50], fF: [620, 0], fB: [440, 0], katana: 10, xray: 0.4, face: { glow: 1 } }, 'out'),
          K(0.86, { root: [520, 40], lean: 26, hF: [190, 60], hB: [240, 70], fF: [620, 0], fB: [440, 0], katana: 20, xray: 0 }),
          K(1, { hF: [60, 40], hB: [110, 30], katana: -40 }),
        ] },
      { name: 'Ragen the Iron Lotus', x: 740, dir: -1, z: 2, style: { color: C(290, 30, 36), eyes: 'angry', eyeColor: C(52, 100, 60), glowEyes: 1, bandages: C(0, 0, 90), auraHue: 290, pants: C(240, 30, 14), belt: C(0, 0, 90) },
        keys: [
          K(0, { root: [0, 20], lean: 10 }),
          K(0.2, { root: [90, 16], lean: 24, hF: [220, -50], fF: [180, 0], fB: [30, 0], face: { shout: 0.8 } }, 'out'),
          K(0.3, { root: [110, 16], lean: 26, hB: [240, -20], hF: [40, -40], fF: [200, 0], fB: [40, 0], face: { shout: 0.8 } }, 'out'),
          K(0.4, { root: [120, 16], lean: 24, hF: [230, -70], hB: [60, -10], fF: [210, 0], fB: [50, 0], face: { shout: 0.8 } }, 'out'),
          K(0.5, { root: [120, 0], lean: -14, fF: [370, 230], fB: [60, 0], hF: [40, -60], hB: [-60, 40], kneeF: [0.3, -1] }, 'out'),
          K(0.66, { root: [100, 20], lean: 8, hF: [60, -40], fF: [190, 0], fB: [30, 0], face: { open: 0.6 } }),
          K(0.78, { ...KNEEL, root: [100, 120], fF: [190, 0], fB: [10, 0] }, 'in'),
          K(0.92, { ...KNEEL, root: [100, 120], fF: [190, 0], fB: [10, 0] }),
          K(1, { root: [0, 20], lean: 10 }),
        ] },
    ],
    camera: [cam(0, 500, 520, 1.1), cam(0.2, 460, 470, 1.4), cam(0.5, 480, 460, 1.45), cam(0.62, 640, 500, 1.2), cam(0.84, 620, 470, 1.4), cam(1, 500, 520, 1.1)],
    fx: [
      { type: 'afterimage', actor: 1, from: 0.16, to: 0.52 },
      { type: 'speed', from: 0.16, to: 0.5, dir: 180 },
      { type: 'tint', from: 0.16, to: 0.56, hue: 180, amount: 0.22, light: 20 },
      { type: 'slash', actor: 0, from: 0.55, to: 0.7 },
      { type: 'afterimage', actor: 0, from: 0.56, to: 0.66 },
      { type: 'flash', at: 0.62, dur: 0.05 },
      { type: 'impact', actor: 1, joint: 'chest', at: 0.64, dur: 0.12, size: 1.2, hue: 176 },
      { type: 'shake', at: 0.62, dur: 0.12, amp: 12 },
    ],
  },

  // 10 -----------------------------------------------------------------
  'one-armed-stand': {
    title: 'One-Armed Stand', frames: 96, fps: 24, still: 0.5, arena: 'forest',
    lore: 'He lost the arm an hour ago. He found the rhythm of the fight just now.',
    actors: [
      { name: 'Raido Tsurugane', x: 340, dir: 1, z: 3, style: { color: C(10, 50, 22), eyes: 'angry', eyeColor: C(45, 100, 70), oneArm: 'F', weapon: 'cleaver', accent: C(45, 90, 55), bladeColor: C(30, 10, 72), bladeGlow: C(40, 100, 70), headband: C(45, 80, 56), auraHue: 40, belt: C(45, 80, 50), bandages: C(0, 0, 92) },
        keys: [
          K(0, { hB: [150, -60], katana: -60 }),
          K(0.2, { root: [-30, 40], lean: -6, hB: [120, -120], katana: -100 }),
          K(0.28, { root: [-50, 40], lean: -10, hB: [100, -150], katana: -80, face: { shout: 0.6 } }),
          K(0.42, { root: [-20, 30], lean: 0, hB: [-60, -170], katana: 230, face: { shout: 1 } }),
          K(0.5, { root: [120, 40], lean: 30, hB: [260, 40], fF: [230, 0], fB: [40, 0], katana: 20, face: { shout: 1 } }, 'out'),
          K(0.62, { root: [140, 30], lean: 10, hB: [60, -190], fF: [240, 0], fB: [60, 0], katana: -110 }),
          K(0.7, { root: [180, 40], lean: 32, hB: [260, 70], fF: [280, 0], fB: [90, 0], katana: 30, face: { shout: 1 } }, 'out'),
          K(0.88, { root: [160, 30], lean: 14, hB: [180, 60], fF: [260, 0], fB: [70, 0], katana: 40 }),
          K(1, { hB: [150, -60], katana: -60 }),
        ] },
      { name: 'Kokuyo the Hollow Blade', x: 700, dir: -1, z: 2, scale: 1.15, style: { color: C(260, 35, 20), eyes: 'angry', eyeColor: C(0, 100, 60), glowEyes: 1, coat: C(260, 40, 12), weapon: 'katana', bladeColor: C(280, 40, 30), bladeGlow: C(300, 100, 60), auraHue: 290, hair: C(260, 20, 8) },
        keys: [
          K(0, { hF: [100, -20], katana: -30 }),
          K(0.2, { root: [30, 20], lean: 10, hF: [-20, -160], katana: 220 }),
          K(0.28, { root: [80, 24], lean: 28, hF: [200, 20], katana: 20, face: { shout: 0.6 } }, 'out'),
          K(0.44, { root: [70, 20], lean: 10, hF: [90, -30], katana: -30 }),
          K(0.52, { ...HIT, root: [10, 18], katana: 210 }, 'out'),
          K(0.64, { root: [30, 24], lean: 4, hF: [90, -30], katana: -40 }),
          K(0.72, { ...HIT, root: [-50, 18], lean: -36, katana: 200 }, 'out'),
          K(0.86, { ...KNEEL, root: [-60, 120], katana: 10 }, 'in'),
          K(1, { hF: [100, -20], katana: -30 }),
        ] },
    ],
    camera: [cam(0, 520, 520, 1.1), cam(0.28, 520, 480, 1.4), cam(0.5, 560, 500, 1.25, 2), cam(0.7, 600, 480, 1.45, -2), cam(0.9, 560, 520, 1.15), cam(1, 520, 520, 1.1)],
    fx: [
      { type: 'impact', actor: 0, joint: 'handB', at: 0.29, dur: 0.1, size: 0.9, hue: 45 },
      { type: 'shake', at: 0.29, dur: 0.08, amp: 8 },
      { type: 'explosion', actor: 1, joint: 'chest', at: 0.5, dur: 0.2, size: 0.8, hue: 36 },
      { type: 'rings', actor: 1, joint: 'chest', from: 0.5, to: 0.66, hue: 44 },
      { type: 'explosion', actor: 1, joint: 'chest', at: 0.7, dur: 0.22, size: 1.1, hue: 36 },
      { type: 'rings', actor: 1, joint: 'chest', from: 0.7, to: 0.86, hue: 44 },
      { type: 'arc', actor: 0, joint: 'handB', from: 0.42, to: 0.52, width: 34, hue: 44 },
      { type: 'arc', actor: 0, joint: 'handB', from: 0.62, to: 0.72, width: 34, hue: 44 },
      { type: 'shake', at: 0.5, dur: 0.12, amp: 14 }, { type: 'shake', at: 0.7, dur: 0.14, amp: 18 },
      { type: 'flash', at: 0.7, dur: 0.04 },
      { type: 'glow', actor: 0, from: 0.4, to: 0.9 },
      { type: 'flash', at: 0.955, dur: 0.045 },
    ],
  },

  // 11 -----------------------------------------------------------------
  'tide-and-gale': {
    title: 'Tide & Gale', frames: 96, fps: 24, still: 0.5, arena: 'courtyard',
    lore: 'A morning spar between rivals: one moves like a river, the other like the wind above it.',
    actors: [
      { name: 'Mizuchi Ren', x: 250, dir: 1, z: 3, style: { color: C(214, 60, 30), eyes: 'glow', eyeColor: C(195, 100, 80), auraHue: 205, coat: C(205, 60, 54), weapon: 'katana', twoHand: true, bladeColor: C(205, 50, 40), bladeGlow: C(195, 100, 72) },
        keys: [
          K(0, { hF: [70, 30], hB: [120, 20], katana: -40 }),
          K(0.14, { root: [-20, 40], lean: 10, hF: [-80, 40], hB: [-20, 50], katana: 200 }),
          K(0.3, { root: [150, 30], lean: 24, hF: [190, 0], hB: [240, 10], fF: [250, 0], fB: [80, 0], katana: -10 }, 'out'),
          K(0.46, { root: [120, 40], lean: -6, hF: [60, -40], hB: [110, -40], fF: [220, 0], fB: [60, 0], katana: -70 }),
          K(0.6, { root: [110, 30], lean: 20, hF: [150, -20], hB: [200, -20], fF: [210, 0], fB: [40, 0], katana: -20, face: { shout: 0.6 } }, 'out'),
          K(0.74, { root: [40, 20], lean: 4, hF: [70, 30], hB: [120, 20], katana: -40 }),
          K(1, { hF: [70, 30], hB: [120, 20], katana: -40 }),
        ] },
      { name: 'Kazane Hayate', x: 750, dir: -1, z: 2, style: { color: C(150, 25, 72), eyes: 'angry', eyeColor: C(150, 60, 20), auraHue: 150, coat: C(0, 0, 94), weapon: 'katana', twoHand: true, bladeColor: C(150, 40, 46), bladeGlow: C(140, 80, 80), hair: C(150, 20, 90) },
        keys: [
          K(0, { hF: [70, 30], hB: [120, 20], katana: -40 }),
          K(0.28, { root: [-40, 30], lean: -16, hF: [60, -40], hB: [110, -40], katana: -80 }),
          K(0.34, { root: [-60, 40], lean: -10, hF: [60, -50], hB: [110, -50], katana: -80 }),
          K(0.48, { root: [120, -60], lean: 18, hF: [190, 20], hB: [230, 30], fF: [240, 60], fB: [100, 80], katana: 30 }, 'out'),
          K(0.6, { root: [110, 30], lean: 20, hF: [150, -20], hB: [200, -20], fF: [210, 0], fB: [50, 0], katana: -20 }, 'out'),
          K(0.74, { root: [40, 20], lean: 4, hF: [70, 30], hB: [120, 20], katana: -40 }),
          K(1, { hF: [70, 30], hB: [120, 20], katana: -40 }),
        ] },
    ],
    camera: [cam(0, 500, 520, 1.1), cam(0.3, 480, 500, 1.3), cam(0.48, 560, 460, 1.3), cam(0.6, 500, 470, 1.55), cam(0.8, 500, 520, 1.15), cam(1, 500, 520, 1.1)],
    fx: [
      { type: 'ribbon', actor: 0, joint: 'tipF', from: 0.14, to: 0.36, span: 0.18, hue: 205 },
      { type: 'wind', actor: 1, joint: 'tipF', from: 0.36, to: 0.54, span: 0.16, hue: 150 },
      { type: 'speed', from: 0.4, to: 0.5, dir: 0 },
      { type: 'impact', actor: 0, joint: 'tipF', at: 0.6, dur: 0.14, size: 1.4, hue: 190 },
      { type: 'rings', actor: 0, joint: 'tipF', from: 0.6, to: 0.76, hue: 160 },
      { type: 'shake', at: 0.6, dur: 0.12, amp: 12 },
      { type: 'flash', at: 0.6, dur: 0.04 },
      { type: 'dust', actor: 0, joint: 'ankleF', at: 0.74, dur: 0.16 },
      { type: 'dust', actor: 1, joint: 'ankleF', at: 0.74, dur: 0.16 },
    ],
  },
};

/** Arena palettes per variant: [A = first edition, B = second edition]. */
export const PALETTES = {
  highlands: [
    { sky0: C(208, 75, 52), sky1: C(200, 70, 72), sky2: C(192, 60, 86), cloud: C(0, 0, 100), cloudShade: C(205, 45, 82),
      far: C(208, 30, 66), farLit: C(205, 35, 80), farDark: C(214, 28, 54),
      mid: C(96, 48, 46), midLit: C(84, 62, 58), midDark: C(120, 34, 30),
      ground: C(82, 56, 48), haze: C(195, 50, 86), glow: C(60, 90, 70) },
    { sky0: C(250, 45, 26), sky1: C(16, 70, 60), sky2: C(34, 90, 74), cloud: C(30, 100, 88), cloudShade: C(330, 35, 56),
      far: C(270, 22, 42), farLit: C(14, 55, 62), farDark: C(262, 26, 30),
      mid: C(150, 25, 26), midLit: C(40, 55, 44), midDark: C(170, 30, 16),
      ground: C(60, 34, 34), haze: C(24, 80, 72), glow: C(30, 100, 70) },
  ],
  wasteland: [
    { sky0: C(205, 55, 56), sky1: C(32, 55, 74), sky2: C(36, 70, 82), cloud: C(40, 60, 96), cloudShade: C(20, 30, 74),
      far: C(22, 32, 52), farLit: C(28, 52, 68), farDark: C(16, 26, 38),
      mid: C(24, 40, 40), midLit: C(30, 56, 54), midDark: C(16, 34, 26),
      ground: C(30, 40, 48), haze: C(34, 60, 80), glow: C(30, 80, 60) },
    { sky0: C(225, 50, 10), sky1: C(232, 36, 24), sky2: C(214, 34, 38), cloud: C(214, 30, 52), cloudShade: C(228, 30, 30),
      far: C(226, 28, 20), farLit: C(214, 30, 34), farDark: C(232, 30, 13),
      mid: C(222, 18, 18), midLit: C(212, 20, 28), midDark: C(232, 22, 11),
      ground: C(220, 16, 24), haze: C(210, 30, 36), glow: C(200, 80, 70) },
  ],
  city: [
    { sky0: C(12, 60, 14), sky1: C(18, 70, 34), sky2: C(30, 80, 52), far: C(10, 30, 9), farLit: C(18, 40, 18), ground: C(15, 20, 20), haze: C(22, 60, 40), windows: C(40, 90, 60), smoke: C(10, 20, 10), glow: C(30, 90, 60) },
    { sky0: C(250, 50, 8), sky1: C(260, 40, 20), sky2: C(285, 40, 34), far: C(250, 30, 6), farLit: C(262, 30, 14), ground: C(250, 12, 18), haze: C(280, 40, 30), windows: C(190, 90, 66), smoke: C(250, 20, 8), glow: C(190, 90, 66) },
  ],
  forest: [
    { sky0: C(230, 50, 8), sky1: C(222, 46, 18), sky2: C(210, 40, 26), far: C(225, 40, 5), ground: C(200, 20, 14), haze: C(215, 40, 26), moon: C(50, 50, 90), glow: C(90, 90, 70) },
    { sky0: C(275, 40, 7), sky1: C(300, 34, 16), sky2: C(330, 40, 26), far: C(280, 40, 4), ground: C(290, 16, 13), haze: C(320, 40, 26), moon: C(0, 70, 80), glow: C(330, 90, 72) },
  ],
  courtyard: [
    { sky0: C(210, 60, 60), sky1: C(30, 80, 76), sky2: C(36, 90, 82), cloud: C(40, 100, 97), cloudShade: C(20, 50, 80), far: C(220, 30, 42), farLit: C(28, 50, 64), farDark: C(228, 30, 32), ground: C(28, 46, 38), haze: C(36, 80, 86), sun: C(36, 100, 76), glow: C(40, 90, 70) },
    { sky0: C(240, 40, 16), sky1: C(18, 70, 46), sky2: C(28, 80, 60), cloud: C(20, 80, 70), cloudShade: C(300, 30, 34), far: C(250, 30, 14), farLit: C(16, 50, 34), farDark: C(250, 30, 9), ground: C(22, 40, 24), haze: C(20, 70, 50), sun: C(14, 90, 60), glow: C(20, 90, 60) },
  ],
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
  const camera = base.camera.map((c) => ({ ...c, z: c.z * 1.08 }));
  return { id, variant, ...base, actors, camera, palette, mirror: true };
}

export const SCENE_IDS = Object.keys(SCENES);
