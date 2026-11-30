// Action clips: keyframed poses + timed effects, each a seamless loop.
//
// Keys are authored as IK targets (see rig.js). `t` runs 0..1 over the loop and
// the last key always equals the first, so GIFs loop without a pop.
//
// Easing per key describes how we ARRIVE at that key:
//   io  smooth in/out (default)   out  explosive start, soft landing (strikes)
//   in  slow start, fast arrival  lin  linear   hold  stay on previous key

const TAU = Math.PI * 2;

/** Guard stance every combat clip starts and ends in. */
const S = Object.freeze({
  root: [0, 16], lean: 7, head: -3,
  fF: [66, 0], fB: [-62, 0],
  hF: [52, -36], hB: [96, -14],
  handF: 'fist', handB: 'fist',
});
const k = (t, over = {}, ease = 'io') => ({ ...S, ...over, t, ease });

/** Arms hanging relaxed. */
const RELAX = { hF: [18, 205], hB: [-18, 205], handF: 'open', handB: 'open' };

export const ACTIONS = {
  'battle-stance': {
    name: 'Battle Stance', frames: 24, fps: 12, still: 0.5,
    keys: [
      k(0),
      k(0.2, { root: [-12, 34], lean: 5, hF: [58, -26], hB: [100, -6], fF: [60, 0], fB: [-70, 0] }),
      k(0.42, { root: [22, 12], lean: 12, hF: [150, -44], hB: [104, -16], fF: [100, 0], fB: [-40, 0], handF: 'fist' }, 'out'),
      k(0.6, { root: [14, 30], lean: 9, hF: [50, -34], fF: [96, 0], fB: [-44, 0] }),
      k(0.8, { root: [-6, 22], lean: 6, hF: [56, -30], fF: [70, 0], fB: [-58, 0] }),
      k(1),
    ],
    fx: [{ type: 'dust', at: 0.42, dur: 0.18, joint: 'ankleF' }],
    face: [{ from: 0, to: 1, gaze: 0.45 }, { from: 0.36, to: 0.5, talk: 0.4, gaze: 0.6 }],
  },

  'one-two': {
    name: 'One-Two Combo', frames: 30, fps: 15, still: 0.4,
    keys: [
      k(0),
      k(0.12, { root: [-10, 22], lean: 3, hF: [-24, -44] }),
      k(0.2, { root: [16, 18], lean: 13, head: -6, hF: [214, -40], fF: [82, 0] }, 'out'),
      k(0.3, { root: [8, 18], lean: 9, hF: [-10, -50] }),
      k(0.4, { root: [32, 20], lean: 22, head: -8, hB: [252, -36], hF: [-30, -36], fF: [88, 0], fB: [-44, 4], armBehind: '' }, 'out'),
      k(0.55, { root: [30, 20], lean: 21, head: -8, hB: [244, -34], hF: [-30, -36], fF: [88, 0], fB: [-44, 4] }),
      k(0.72, { root: [6, 18] }),
      k(1),
    ],
    fx: [
      { type: 'impact', at: 0.2, dur: 0.12, joint: 'handF', size: 0.75 },
      { type: 'impact', at: 0.4, dur: 0.16, joint: 'handB', size: 1.1 },
      { type: 'shake', at: 0.4, dur: 0.1, amp: 8 },
      { type: 'speed', from: 0.36, to: 0.5, dir: 0 },
    ],
    face: [{ from: 0.16, to: 0.5, talk: 0.75, gaze: 0.6 }],
  },

  'victory-sign': {
    name: 'Victory Pose', frames: 30, fps: 15, still: 0.45,
    keys: [
      k(0),
      k(0.25, { root: [0, 2], lean: -2, head: 10, fF: [42, 0], fB: [-44, 0], hF: [34, -112], handF: 'peace', hB: [24, 170], elbowB: [-1, 0] }, 'out'),
      k(0.45, { root: [0, 6], lean: -3, head: 12, fF: [42, 0], fB: [-44, 0], hF: [36, -118], handF: 'peace', hB: [24, 170], elbowB: [-1, 0] }),
      k(0.62, { root: [0, 2], lean: -2, head: 8, fF: [42, 0], fB: [-44, 0], hF: [34, -112], handF: 'peace', hB: [24, 170], elbowB: [-1, 0] }),
      k(0.82, { root: [0, 12] }),
      k(1),
    ],
    fx: [{ type: 'sparkle', from: 0.25, to: 0.7, joint: 'handF' }],
    face: [{ from: 0.2, to: 0.7, talk: 0.35, gaze: 0, wink: true }],
  },

  taunt: {
    name: 'Come At Me', frames: 28, fps: 14, still: 0.3,
    keys: [
      k(0),
      k(0.2, { lean: -5, root: [-6, 10], head: 6, hF: [168, 10], handF: 'open', hB: [10, 200], handB: 'open' }),
      k(0.33, { lean: -5, root: [-6, 10], head: 8, hF: [120, -40], handF: 'open', hB: [10, 200], handB: 'open' }),
      k(0.46, { lean: -5, root: [-6, 10], head: 6, hF: [168, 10], handF: 'open', hB: [10, 200], handB: 'open' }),
      k(0.6, { lean: -5, root: [-6, 10], head: 8, hF: [120, -40], handF: 'open', hB: [10, 200], handB: 'open' }),
      k(0.8, { root: [0, 14] }),
      k(1),
    ],
    face: [{ from: 0.1, to: 0.75, talk: 0.2, gaze: 0.7 }],
  },

  'crescent-kick': {
    name: 'Crescent Kick', frames: 32, fps: 16, still: 0.34,
    keys: [
      k(0),
      k(0.15, { root: [-8, 6], lean: -4, fF: [70, 120], fB: [-50, 0], hF: [-10, -60], hB: [90, -50], kneeF: [1, -0.6] }),
      k(0.3, { root: [8, -4], lean: -24, head: -4, fF: [252, 262], fB: [-46, 0], hF: [40, -70], hB: [-90, 50], kneeF: [0.3, -1] }, 'out'),
      k(0.44, { root: [8, -2], lean: -22, head: -4, fF: [240, 236], fB: [-46, 0], hF: [40, -66], hB: [-86, 54], kneeF: [0.3, -1] }),
      k(0.58, { root: [0, 4], lean: -6, fF: [84, 110], fB: [-50, 0], hF: [-10, -56], hB: [90, -48], kneeF: [1, -0.6] }),
      k(0.72, { root: [0, 30], fF: [72, 0] }, 'in'),
      k(1),
    ],
    fx: [
      { type: 'arc', from: 0.18, to: 0.42, joint: 'ankleF', width: 26 },
      { type: 'impact', at: 0.3, dur: 0.16, joint: 'ankleF', size: 1.15 },
      { type: 'shake', at: 0.3, dur: 0.1, amp: 9 },
      { type: 'dust', at: 0.72, dur: 0.2, joint: 'ankleF' },
    ],
    face: [{ from: 0.2, to: 0.5, talk: 0.8, gaze: 0.7 }],
  },

  'power-up': {
    name: 'Power Up', frames: 36, fps: 18, still: 0.62,
    keys: [
      k(0),
      k(0.16, { root: [0, 44], lean: 16, head: 12, fF: [86, 0], fB: [-84, 0], hF: [0, 120], hB: [0, 120], elbowF: [1, 0], elbowB: [-1, 0] }),
      k(0.46, { root: [0, 52], lean: 18, head: 14, fF: [88, 0], fB: [-86, 0], hF: [26, 128], hB: [-26, 128], elbowF: [1, 0], elbowB: [-1, 0] }),
      k(0.56, { root: [0, -4], lean: -6, head: -16, fF: [88, 0], fB: [-86, 0], hF: [130, 86], hB: [-130, 86], elbowF: [1, 0.3], elbowB: [-1, 0.3] }, 'out'),
      k(0.82, { root: [0, -2], lean: -5, head: -14, fF: [88, 0], fB: [-86, 0], hF: [124, 90], hB: [-124, 90], elbowF: [1, 0.3], elbowB: [-1, 0.3] }),
      k(1),
    ],
    fx: [
      { type: 'charge', from: 0.1, to: 0.56, at: 'chest', size: 1 },
      { type: 'aura', from: 0.5, to: 0.95, peak: 0.6, size: 1.2 },
      { type: 'shockwave', at: 0.56, dur: 0.3, size: 1.3 },
      { type: 'rocks', from: 0.3, to: 0.95 },
      { type: 'shake', at: 0.52, dur: 0.22, amp: 10 },
      { type: 'flash', at: 0.56, dur: 0.08 },
      { type: 'bolts', from: 0.56, to: 0.9 },
    ],
    face: [{ from: 0.12, to: 0.5, open: 0.55, gaze: 0 }, { from: 0.5, to: 0.86, talk: 1, eyeGlow: 1, hairLift: 4, gaze: 0 }],
  },

  'flash-step': {
    name: 'Flash Step', frames: 30, fps: 15, still: 0.32,
    keys: [
      k(0),
      k(0.14, { root: [-12, 30], lean: 20, hF: [-24, -40] }),
      k(0.3, { root: [168, 14], lean: 30, head: -8, fF: [262, 0], fB: [86, 34], hF: [222, -30], hB: [-104, 70], kneeB: [-1, 0.2] }, 'out'),
      k(0.48, { root: [164, 18], lean: 26, head: -8, fF: [262, 0], fB: [90, 18], hF: [214, -28], hB: [-100, 70] }),
      k(0.7, { root: [36, 18], fF: [116, 0], fB: [-30, 0] }, 'io'),
      k(1),
    ],
    fx: [
      { type: 'afterimage', from: 0.16, to: 0.4 },
      { type: 'speed', from: 0.14, to: 0.42, dir: 0 },
      { type: 'impact', at: 0.31, dur: 0.18, joint: 'handF', size: 1.3 },
      { type: 'shake', at: 0.31, dur: 0.12, amp: 11 },
      { type: 'dust', at: 0.3, dur: 0.24, joint: 'ankleB' },
      { type: 'dust', at: 0.7, dur: 0.2, joint: 'ankleF' },
    ],
    face: [{ from: 0.12, to: 0.55, talk: 0.7, gaze: 0.8 }],
  },

  'iaido-slash': {
    name: 'Iaido Slash', frames: 32, fps: 16, still: 0.42, weapon: 'katana',
    keys: [
      k(0, { hF: [-6, 120], hB: [118, 112], handF: 'fist', handB: 'fist', katana: -62, elbowF: [1, 0], root: [0, 22] }),
      k(0.22, { lean: -8, root: [-14, 24], hF: [-120, -70], hB: [-4, -78], katana: 205, head: 4, elbowF: [0, 1], elbowB: [0, 1], armBehind: '' }),
      k(0.36, { lean: 26, root: [48, 34], head: -6, fF: [168, 0], fB: [-36, 0], hF: [176, 58], hB: [270, 50], katana: 24 }, 'out'),
      k(0.6, { lean: 24, root: [46, 34], head: -6, fF: [168, 0], fB: [-36, 0], hF: [150, 92], hB: [246, 90], katana: 48 }),
      k(0.78, { lean: 10, root: [18, 24], fF: [100, 0], hF: [40, 110], hB: [150, 106], katana: -30 }),
      k(1, { hF: [-6, 120], hB: [118, 112], handF: 'fist', handB: 'fist', katana: -62, elbowF: [1, 0], root: [0, 22] }),
    ],
    fx: [
      { type: 'slash', from: 0.24, to: 0.46 },
      { type: 'shake', at: 0.36, dur: 0.12, amp: 10 },
      { type: 'flash', at: 0.36, dur: 0.06 },
      { type: 'speed', from: 0.3, to: 0.46, dir: 0 },
      { type: 'sparkle', from: 0.4, to: 0.7, joint: 'tip' },
    ],
    face: [{ from: 0.2, to: 0.6, talk: 0.6, gaze: 0.8 }],
  },

  'rising-dragon': {
    name: 'Rising Dragon', frames: 36, fps: 18, still: 0.4,
    keys: [
      k(0),
      k(0.18, { root: [-10, 54], lean: 18, head: 8, fF: [76, 0], fB: [-74, 0], hF: [30, 70], hB: [96, -20] }),
      k(0.36, { root: [52, -112], lean: -4, head: -14, fF: [140, 120], fB: [60, 66], hF: [34, -232], hB: [-60, 70], kneeF: [1, -0.4] }, 'out'),
      k(0.5, { root: [58, -126], lean: -6, head: -14, fF: [146, 130], fB: [66, 80], hF: [30, -234], hB: [-60, 74], kneeF: [1, -0.4] }),
      k(0.68, { root: [44, -40], lean: 4, fF: [130, 30], fB: [10, 40], hF: [60, -60] }, 'in'),
      k(0.78, { root: [24, 46], lean: 16, fF: [110, 0], fB: [-50, 0], hF: [20, 40] }, 'in'),
      k(1),
    ],
    fx: [
      { type: 'flame', from: 0.22, to: 0.56, joint: 'handF' },
      { type: 'impact', at: 0.36, dur: 0.18, joint: 'handF', size: 1.35 },
      { type: 'speed', from: 0.2, to: 0.46, dir: -90 },
      { type: 'shake', at: 0.36, dur: 0.1, amp: 9 },
      { type: 'dust', at: 0.2, dur: 0.2, joint: 'ankleB' },
      { type: 'shockwave', at: 0.78, dur: 0.2, size: 0.8 },
      { type: 'dust', at: 0.78, dur: 0.22, joint: 'ankleF' },
      { type: 'shake', at: 0.78, dur: 0.08, amp: 6 },
    ],
    face: [{ from: 0.2, to: 0.56, talk: 1, gaze: 0.2 }],
  },

  'spirit-cannon': {
    name: 'Spirit Cannon', frames: 40, fps: 20, still: 0.6,
    keys: [
      k(0),
      k(0.14, { root: [-24, 36], lean: -8, head: 6, fF: [86, 0], fB: [-86, 0], hF: [-128, 82], hB: [-12, 84], handF: 'open', handB: 'open', elbowF: [0, 1], elbowB: [0, 1] }),
      k(0.48, { root: [-28, 40], lean: -10, head: 8, fF: [86, 0], fB: [-86, 0], hF: [-130, 80], hB: [-14, 82], handF: 'open', handB: 'open', elbowF: [0, 1], elbowB: [0, 1] }),
      k(0.54, { root: [18, 26], lean: 18, head: -6, fF: [96, 0], fB: [-82, 0], hF: [206, -14], hB: [318, -10], handF: 'open', handB: 'open', elbowF: [0, 1], elbowB: [0, 1] }, 'out'),
      k(0.86, { root: [14, 28], lean: 16, head: -6, fF: [96, 0], fB: [-82, 0], hF: [200, -12], hB: [312, -8], handF: 'open', handB: 'open', elbowF: [0, 1], elbowB: [0, 1] }),
      k(1),
    ],
    fx: [
      { type: 'orb', from: 0.12, to: 0.55, joint: 'hands' },
      { type: 'beam', from: 0.54, to: 0.88, joint: 'hands' },
      { type: 'shake', at: 0.54, dur: 0.32, amp: 7 },
      { type: 'flash', at: 0.54, dur: 0.06 },
      { type: 'dust', at: 0.56, dur: 0.25, joint: 'ankleB' },
    ],
    face: [{ from: 0.12, to: 0.5, talk: 0.5, gaze: 0.6 }, { from: 0.52, to: 0.88, talk: 1, gaze: 0.9, eyeGlow: 0.7 }],
  },

  'sky-barrage': {
    name: 'Sky Barrage', frames: 40, fps: 20, still: 0.42,
    keys: [
      k(0),
      k(0.12, { root: [0, 46], lean: 16 }),
      k(0.24, { root: [60, -138], lean: 8, fF: [140, 140], fB: [70, 120], hF: [-10, -50], hB: [90, -40], kneeF: [1, -0.5], kneeB: [1, -0.5] }, 'out'),
      k(0.32, { root: [64, -142], lean: 22, fF: [140, 140], fB: [70, 120], hF: [214, 40], hB: [90, -30], kneeF: [1, -0.5], kneeB: [1, -0.5] }, 'out'),
      k(0.4, { root: [66, -140], lean: 22, fF: [140, 140], fB: [70, 120], hF: [-10, -40], hB: [236, 48], kneeF: [1, -0.5], kneeB: [1, -0.5] }, 'out'),
      k(0.48, { root: [68, -138], lean: 24, fF: [140, 140], fB: [70, 120], hF: [216, 50], hB: [90, -30], kneeF: [1, -0.5], kneeB: [1, -0.5] }, 'out'),
      k(0.58, { root: [70, -124], lean: -18, fF: [330, 120], fB: [80, 150], hF: [-30, -60], hB: [-70, 30], kneeF: [0.2, -1], kneeB: [1, -0.5] }, 'out'),
      k(0.72, { root: [40, -40], lean: 6, fF: [130, 40], fB: [20, 40] }, 'in'),
      k(0.8, { root: [20, 48], lean: 18, fF: [100, 0], fB: [-60, 0] }, 'in'),
      k(1),
    ],
    fx: [
      { type: 'dust', at: 0.13, dur: 0.18, joint: 'ankleF' },
      { type: 'speed', from: 0.14, to: 0.62, dir: 0 },
      { type: 'impact', at: 0.32, dur: 0.1, joint: 'handF', size: 0.95 },
      { type: 'impact', at: 0.4, dur: 0.1, joint: 'handB', size: 0.95 },
      { type: 'impact', at: 0.48, dur: 0.1, joint: 'handF', size: 1.0 },
      { type: 'impact', at: 0.58, dur: 0.18, joint: 'ankleF', size: 1.45 },
      { type: 'arc', from: 0.5, to: 0.62, joint: 'ankleF', width: 30 },
      { type: 'shake', at: 0.58, dur: 0.12, amp: 12 },
      { type: 'flash', at: 0.58, dur: 0.05 },
      { type: 'shockwave', at: 0.8, dur: 0.2, size: 1 },
      { type: 'dust', at: 0.8, dur: 0.2, joint: 'ankleF' },
      { type: 'afterimage', from: 0.28, to: 0.62 },
    ],
    face: [{ from: 0.2, to: 0.65, talk: 0.9, gaze: 0.7 }],
  },

  awakening: {
    name: 'Awakening', frames: 48, fps: 20, still: 0.62,
    keys: [
      k(0, { ...RELAX, root: [0, 4], lean: 0, head: 4, fF: [38, 0], fB: [-38, 0] }),
      k(0.18, { ...RELAX, root: [0, 6], lean: 2, head: 18, fF: [38, 0], fB: [-38, 0] }),
      k(0.42, { root: [0, -66], lean: -2, head: -4, fF: [42, 64], fB: [-30, 54], hF: [140, 60], hB: [-140, 60], handF: 'open', handB: 'open', elbowF: [1, 0.4], elbowB: [-1, 0.4] }),
      k(0.6, { root: [0, -96], lean: -4, head: -14, fF: [40, 92], fB: [-30, 84], hF: [118, -150], hB: [-118, -150], handF: 'open', handB: 'open', elbowF: [1, 0], elbowB: [-1, 0], armBehind: '' }, 'out'),
      k(0.78, { root: [0, -92], lean: -4, head: -14, fF: [40, 90], fB: [-30, 82], hF: [114, -154], hB: [-114, -154], handF: 'open', handB: 'open', elbowF: [1, 0], elbowB: [-1, 0] }),
      k(0.92, { ...RELAX, root: [0, -20], lean: 0, head: 6, fF: [38, 4], fB: [-38, 4] }, 'in'),
      k(1, { ...RELAX, root: [0, 4], lean: 0, head: 4, fF: [38, 0], fB: [-38, 0] }),
    ],
    fx: [
      { type: 'aura', from: 0.2, to: 0.98, peak: 0.66, size: 1.6 },
      { type: 'rocks', from: 0.2, to: 0.95 },
      { type: 'bolts', from: 0.4, to: 0.9 },
      { type: 'pillar', from: 0.58, to: 0.86 },
      { type: 'shockwave', at: 0.6, dur: 0.3, size: 1.6 },
      { type: 'flash', at: 0.6, dur: 0.1 },
      { type: 'shake', at: 0.58, dur: 0.24, amp: 9 },
      { type: 'sigil', from: 0.3, to: 0.95 },
    ],
    face: [{ from: 0.1, to: 0.3, open: 0.15 }, { from: 0.3, to: 0.95, eyeGlow: 1, hairLift: 5, gaze: 0, talk: 0.15 }],
  },
};

// ------------------------------------------------------------ interpolation
const EASE = {
  io: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  out: (u) => 1 - Math.pow(1 - u, 4),
  in: (u) => u * u * u,
  lin: (u) => u,
  hold: () => 0,
};

const lerp = (a, b, u) => a + (b - a) * u;

function blend(a, b, u) {
  const out = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (key === 't' || key === 'ease') continue;
    const x = a[key] ?? b[key];
    const y = b[key] ?? a[key];
    if (typeof x === 'number' && typeof y === 'number') out[key] = lerp(x, y, u);
    else if (Array.isArray(x) && Array.isArray(y)) out[key] = x.map((xv, i) => lerp(xv, y[i], u));
    else out[key] = u < 0.2 ? x : y;
  }
  // Katana angle: interpolate the short way round.
  if (typeof a.katana === 'number' && typeof b.katana === 'number') {
    let d = ((b.katana - a.katana + 540) % 360) - 180;
    if (Math.abs(b.katana - a.katana) > 180 && Math.abs(d) < Math.abs(b.katana - a.katana)) out.katana = a.katana + d * u;
    else out.katana = lerp(a.katana, b.katana, u);
  }
  return out;
}

/** Pose of `action` at loop phase t (0..1). Adds a living-breath overlay. */
export function poseAt(action, t) {
  const keys = action.keys;
  const tt = ((t % 1) + 1) % 1;
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t <= tt) i++;
  const a = keys[i], b = keys[i + 1];
  const span = Math.max(1e-6, b.t - a.t);
  const u = (EASE[b.ease] ?? EASE.io)(Math.min(1, Math.max(0, (tt - a.t) / span)));
  const pose = blend(a, b, u);
  pose.root = [pose.root[0], pose.root[1] + Math.sin(tt * TAU * 2) * 1.5];
  return pose;
}

/** Face overrides active at t. */
export function faceAt(action, t) {
  const out = {};
  for (const f of action.face ?? []) {
    if (t < f.from || t > f.to) continue;
    // Ease in/out over 0.05 of the loop so expressions do not pop.
    const edge = Math.min(1, (t - f.from) / 0.05, (f.to - t) / 0.05);
    for (const [key, val] of Object.entries(f)) {
      if (key === 'from' || key === 'to') continue;
      out[key] = typeof val === 'number' ? (out[key] ?? 0) * (1 - edge) + val * edge : val;
    }
  }
  return out;
}

export const ACTION_IDS = Object.keys(ACTIONS);
export function actionOf(id) { return ACTIONS[id] ?? ACTIONS['battle-stance']; }

// ------------------------------------------------------- smooth (spline) poses
/**
 * Fluid pose sampling for scenes: cubic Hermite splines through the keys with
 * time-aware Catmull-Rom tangents, so motion carries momentum through keys
 * instead of stopping at each one. Key easing still shapes intent:
 *   out  = strike: explosive departure, dead stop on contact (zero arrival tangent)
 *   in   = fall/drop: slow departure, full-speed arrival
 *   hold = stay on the previous key
 * Feet never interpolate below the ground (splines can overshoot).
 */
export function poseAtSmooth(clip, t) {
  const keys = clip.keys;
  const n = keys.length;
  const tt = ((t % 1) + 1) % 1;
  let i = 0;
  while (i < n - 2 && keys[i + 1].t <= tt) i++;
  const k0 = keys[i], k1 = keys[i + 1];
  // Loop-aware neighbours (last key == first key).
  const prev = i > 0 ? { k: keys[i - 1], t: keys[i - 1].t } : { k: keys[n - 2], t: keys[n - 2].t - 1 };
  const next = i + 2 < n ? { k: keys[i + 2], t: keys[i + 2].t } : { k: keys[1], t: 1 + keys[1].t };
  const dt = Math.max(1e-6, k1.t - k0.t);
  let u = Math.min(1, Math.max(0, (tt - k0.t) / dt));
  const ease = k1.ease ?? 'io';
  if (ease === 'hold') u = 0;
  const strikeIn = ease === 'out';          // arriving at an impact
  const strikeOut = (k0.ease ?? 'io') === 'out'; // leaving an impact (brief hit-stop)
  const fall = ease === 'in';

  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u;
  const h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
  const herm = (pv, a, b, nx) => {
    let m0 = ((b - pv) / (k1.t - prev.t)) * dt;
    let m1 = ((nx - a) / (next.t - k0.t)) * dt;
    if (strikeIn) { m0 = (b - a) * 2.4; m1 = 0; }
    if (strikeOut) m0 = 0;
    if (fall) { m0 = 0; m1 = (b - a) * 1.8; }
    return h00 * a + h10 * m0 + h01 * b + h11 * m1;
  };

  const out = {};
  for (const key of new Set([...Object.keys(k0), ...Object.keys(k1)])) {
    if (key === 't' || key === 'ease') continue;
    const a = k0[key] ?? k1[key], b = k1[key] ?? a;
    const pv = prev.k[key] ?? a, nx = next.k[key] ?? b;
    if (typeof a === 'number' && typeof b === 'number') {
      out[key] = herm(typeof pv === 'number' ? pv : a, a, b, typeof nx === 'number' ? nx : b);
    } else if (Array.isArray(a) && Array.isArray(b)) {
      out[key] = a.map((av, j) => herm(Array.isArray(pv) ? pv[j] : av, av, b[j], Array.isArray(nx) ? nx[j] : b[j]));
    } else out[key] = u < 0.2 ? a : b;
  }
  // Katana angles: short way round, eased (splining angles across 360 wraps misbehaves).
  if (typeof k0.katana === 'number' && typeof k1.katana === 'number') {
    let d = ((k1.katana - k0.katana + 540) % 360) - 180;
    if (Math.abs(k1.katana - k0.katana) <= 180) d = k1.katana - k0.katana;
    const ue = strikeIn ? 1 - (1 - u) ** 3 : u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
    out.katana = k0.katana + d * ue;
  }
  for (const f of ['fF', 'fB']) if (out[f]) out[f] = [out[f][0], Math.max(0, out[f][1])];
  return out;
}
