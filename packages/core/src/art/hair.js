// Hair. Drawn in two passes so the head sits inside the silhouette:
//   back()  - the mass behind the head (tails, curtains, volume)
//   front() - bangs, sidelocks and the shine band, drawn over the face
//
// `sway` is a small horizontal offset in px that the animator drives; every
// dangling element multiplies it by its own looseness so tips move more than
// roots.

import { CX, FACE, M, L, C, Q, blob, strand, bangPath, n } from './geometry.js';
import { css } from '../util/color.js';

const HALF = FACE.half;

/** Per-style bang parameters and back-mass recipe. */
const STYLES = {
  'twin-tails': {
    bangs: { spikes: 7, depth: 132, parting: 0.42, sweep: -8, jitter: [0, 14, -8, 10, -6, 12, 0] },
    volume: 1.02, sidelock: 'long', tails: 'twin',
  },
  'hime': {
    bangs: { spikes: 5, depth: 118, parting: 0.5, sweep: 0, jitter: [0, 0, 0, 0, 0] },
    volume: 1.06, sidelock: 'blunt', tails: 'curtain',
  },
  'long-straight': {
    bangs: { spikes: 6, depth: 126, parting: 0.55, sweep: 10, jitter: [4, -4, 8, -6, 6, -2] },
    volume: 1.05, sidelock: 'long', tails: 'curtain',
  },
  'ponytail': {
    bangs: { spikes: 6, depth: 120, parting: 0.6, sweep: 18, jitter: [0, 10, -6, 8, -4, 6] },
    volume: 0.94, sidelock: 'short', tails: 'pony',
  },
  'wavy': {
    bangs: { spikes: 6, depth: 130, parting: 0.46, sweep: -12, jitter: [8, -6, 12, -8, 10, -4] },
    volume: 1.10, sidelock: 'wave', tails: 'wave',
  },
  'bob': {
    bangs: { spikes: 7, depth: 128, parting: 0.5, sweep: 0, jitter: [0, 6, -4, 6, -4, 6, 0] },
    volume: 0.98, sidelock: 'blunt', tails: 'bob',
  },
  'short-messy': {
    bangs: { spikes: 8, depth: 118, parting: 0.58, sweep: 16, jitter: [10, -10, 14, -8, 12, -12, 8, -6] },
    volume: 0.92, sidelock: 'short', tails: 'short',
  },
  'spiked': {
    bangs: { spikes: 9, depth: 112, parting: 0.5, sweep: 0, jitter: [16, -14, 20, -12, 18, -16, 14, -10, 12] },
    volume: 0.90, sidelock: 'short', tails: 'spike',
  },
  'undercut': {
    bangs: { spikes: 5, depth: 108, parting: 0.72, sweep: 30, jitter: [6, -4, 8, -6, 4] },
    volume: 0.86, sidelock: 'shaved', tails: 'short',
  },
  'braided': {
    bangs: { spikes: 6, depth: 124, parting: 0.4, sweep: -14, jitter: [6, -6, 10, -4, 8, -2] },
    volume: 1.00, sidelock: 'long', tails: 'braid',
  },
};

export function styleConfig(id) { return STYLES[id] ?? STYLES['long-straight']; }

/** Gradient ids are per-token so multiple SVGs never collide when inlined. */
export function hairDefs(p, uid) {
  const stops = p.prismatic
    ? `<stop offset="0" stop-color="${css(p.hair)}"/><stop offset=".45" stop-color="${css(p.hairTip)}"/><stop offset="1" stop-color="${css(p.hairInner)}"/>`
    : `<stop offset="0" stop-color="${css(p.hairLight)}"/><stop offset=".42" stop-color="${css(p.hair)}"/><stop offset="1" stop-color="${css(p.hairTip)}"/>`;
  return `
    <linearGradient id="hg-${uid}" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>
    <linearGradient id="hgb-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${css(p.hairShade)}"/>
      <stop offset="1" stop-color="${css(p.hairDeep)}"/>
    </linearGradient>`;
}

/** Hair mass behind the head. */
export function backHair(p, styleId, build, sway) {
  const s = styleConfig(styleId);
  const v = s.volume;
  const fill = `url(#hgb-${p.uid})`;
  const parts = [];

  // Cranium volume - always present, sits just outside the face silhouette.
  parts.push(`<path d="${blob(CX, FACE.top + 150, HALF * 1.28 * v, 210 * v)}" fill="${fill}"/>`);

  const tipFill = `url(#hg-${p.uid})`;

  switch (s.tails) {
    case 'twin': {
      for (const side of [-1, 1]) {
        const bx = CX + side * (HALF + 66);
        const sw = sway * side * 1.4;
        parts.push(`<path d="${blob(bx + sw * 0.3, 470, 58, 74)}" fill="${fill}"/>`);
        parts.push(`<path d="${tailPath(bx, 500, side, sway)}" fill="${tipFill}"/>`);
      }
      break;
    }
    case 'curtain': {
      parts.push(`<path d="${curtainPath(v, sway)}" fill="${tipFill}"/>`);
      break;
    }
    case 'pony': {
      const sw = sway * 1.6;
      parts.push(`<path d="${blob(CX + 6, 330, 74, 58)}" fill="${fill}"/>`);
      parts.push(`<path d="${ponyPath(sw)}" fill="${tipFill}"/>`);
      break;
    }
    case 'wave': {
      parts.push(`<path d="${wavePath(v, sway)}" fill="${tipFill}"/>`);
      break;
    }
    case 'bob': {
      parts.push(`<path d="${bobPath(v, sway)}" fill="${tipFill}"/>`);
      break;
    }
    case 'braid': {
      parts.push(`<path d="${curtainPath(v * 0.86, sway * 0.6)}" fill="${tipFill}"/>`);
      parts.push(braidPath(p, sway));
      break;
    }
    case 'spike': {
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * 0.92 + (i / 8) * Math.PI * 0.84;
        const r = 200;
        const x = CX + Math.cos(a) * HALF * 1.2;
        const y = FACE.top + 130 + Math.sin(a) * 150;
        const tx = CX + Math.cos(a) * r * 1.34 + sway * 0.6;
        const ty = FACE.top + 120 + Math.sin(a) * r * 1.1;
        parts.push(`<path d="${strand(x, y, tx, ty, 46, 0.2)}" fill="${fill}"/>`);
      }
      break;
    }
    default: {
      parts.push(`<path d="${blob(CX, 470, HALF * 1.16 * v, 190 * v)}" fill="${fill}"/>`);
    }
  }
  return parts.join('');
}

function tailPath(bx, by, side, sway) {
  const drift = sway * side * 2.2;
  const tipX = bx + side * 62 + drift;
  const tipY = 930;
  return [
    M(bx - 54, by - 40),
    C(bx - 86 + drift * 0.4, by + 150, bx - 92 + drift * 0.8, by + 300, tipX - 26, tipY),
    Q(tipX + 6, tipY + 42, tipX + 34, tipY - 30),
    C(bx + 92 + drift * 0.8, by + 290, bx + 74 + drift * 0.4, by + 140, bx + 52, by - 40),
    'Z',
  ].join('');
}

function curtainPath(v, sway) {
  const w = HALF * 1.3 * v;
  return [
    M(CX - w, 400),
    C(CX - w - 26, 620, CX - w - 34 + sway * 1.2, 800, CX - w - 18 + sway * 2.0, 1010),
    L(CX + w + 18 + sway * 2.0, 1010),
    C(CX + w + 34 + sway * 1.2, 800, CX + w + 26, 620, CX + w, 400),
    'Z',
  ].join('');
}

function ponyPath(sway) {
  return [
    M(CX - 46, 320),
    C(CX + 110 + sway, 300, CX + 210 + sway * 1.6, 420, CX + 232 + sway * 2.2, 620),
    C(CX + 244 + sway * 2.6, 740, CX + 214 + sway * 3.0, 830, CX + 176 + sway * 3.4, 900),
    Q(CX + 150 + sway * 3.6, 940, CX + 132 + sway * 3.2, 880),
    C(CX + 166 + sway * 2.4, 760, CX + 176 + sway * 1.8, 640, CX + 148 + sway * 1.2, 520),
    C(CX + 122 + sway * 0.6, 420, CX + 52, 372, CX - 40, 384),
    'Z',
  ].join('');
}

function wavePath(v, sway) {
  const w = HALF * 1.28 * v;
  const d = [M(CX - w, 400)];
  d.push(C(CX - w - 44, 540, CX - w + 10 + sway, 640, CX - w - 40 + sway * 1.4, 760));
  d.push(C(CX - w - 74 + sway * 1.8, 880, CX - w - 20 + sway * 2.2, 940, CX - w - 46 + sway * 2.6, 1010));
  d.push(L(CX + w + 46 + sway * 2.6, 1010));
  d.push(C(CX + w + 20 + sway * 2.2, 940, CX + w + 74 + sway * 1.8, 880, CX + w + 40 + sway * 1.4, 760));
  d.push(C(CX + w - 10 + sway, 640, CX + w + 44, 540, CX + w, 400));
  d.push('Z');
  return d.join('');
}

function bobPath(v, sway) {
  const w = HALF * 1.22 * v;
  return [
    M(CX - w, 400),
    C(CX - w - 22, 540, CX - w - 16 + sway, 640, CX - w * 0.92 + sway * 1.3, 706),
    Q(CX, 762, CX + w * 0.92 + sway * 1.3, 706),
    C(CX + w + 16 + sway, 640, CX + w + 22, 540, CX + w, 400),
    'Z',
  ].join('');
}

function braidPath(p, sway) {
  const segs = [];
  const x0 = CX + HALF + 30;
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const y = 540 + t * 380;
    const x = x0 + Math.sin(t * 3.2) * 16 + sway * (0.6 + t * 2.0);
    const r = 34 - t * 14;
    segs.push(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r)}" ry="${n(r * 0.78)}" fill="url(#hg-${p.uid})" transform="rotate(${n(12 - t * 24)} ${n(x)} ${n(y)})"/>`);
  }
  segs.push(`<ellipse cx="${n(x0 + sway * 2.4)}" cy="930" rx="14" ry="20" fill="${css(p.accent)}"/>`);
  return segs.join('');
}

/** Bangs, sidelocks and shine - everything that sits over the face. */
export function frontHair(p, styleId, sway) {
  const s = styleConfig(styleId);
  const parts = [];
  const fill = `url(#hg-${p.uid})`;

  parts.push(`<path d="${bangPath(s.bangs)}" fill="${fill}"/>`);

  // Sidelocks frame the jaw and are what actually sells the hairstyle.
  const lock = s.sidelock;
  if (lock !== 'shaved') {
    const len = { long: 300, blunt: 210, short: 120, wave: 260 }[lock] ?? 200;
    // Sidelocks sit just OUTSIDE the face silhouette and taper inward at the
    // tip - drawn any further in they read as bars across the cheek.
    for (const side of [-1, 1]) {
      const x = CX + side * (HALF + 8);
      const drift = sway * side * 1.2;
      const tipY = FACE.scalpY + len;
      const d = lock === 'wave'
        ? [
            M(x - side * 24, FACE.scalpY - 14),
            C(x + side * 20, FACE.scalpY + 90, x - side * 14 + drift, FACE.scalpY + 170, x + side * 10 + drift * 1.8, tipY),
            Q(x - side * 6 + drift * 2, tipY + 30, x - side * 24 + drift * 1.2, tipY - 46),
            C(x - side * 28, FACE.scalpY + 150, x - side * 34, FACE.scalpY + 80, x - side * 32, FACE.scalpY - 14),
            'Z',
          ].join('')
        : [
            M(x - side * 26, FACE.scalpY - 14),
            C(x + side * 12, FACE.scalpY + 70, x + side * 8 + drift, FACE.scalpY + 160, x + side * 2 + drift * 1.6, tipY),
            Q(x - side * 10 + drift * 1.8, tipY + 26, x - side * 28 + drift, tipY - 40),
            C(x - side * 28, FACE.scalpY + 150, x - side * 36, FACE.scalpY + 70, x - side * 34, FACE.scalpY - 14),
            'Z',
          ].join('');
      parts.push(`<path d="${d}" fill="${fill}"/>`);
    }
  }

  // Ahoge - the single rogue strand. Small detail, very anime.
  if (['twin-tails', 'short-messy', 'spiked', 'ponytail', 'wavy'].includes(styleId)) {
    const ax = CX - 10;
    const d = [
      M(ax - 10, FACE.top - 18),
      C(ax + 10, FACE.top - 80, ax + 60 + sway * 3, FACE.top - 96, ax + 42 + sway * 4, FACE.top - 140),
      Q(ax + 16 + sway * 3.4, FACE.top - 104, ax + 8, FACE.top - 72),
      C(ax + 6, FACE.top - 48, ax + 8, FACE.top - 26, ax + 10, FACE.top - 12),
      'Z',
    ].join('');
    parts.push(`<path d="${d}" fill="${fill}"/>`);
  }

  // Shine band: the glossy highlight arc across the crown.
  parts.push(`<path d="${shineBand()}" fill="${css(p.hairLight)}" opacity=".55"/>`);

  return parts.join('');
}

function shineBand() {
  const y = FACE.top + 66;
  return [
    M(CX - HALF * 0.82, y + 26),
    C(CX - HALF * 0.5, y - 22, CX + HALF * 0.5, y - 22, CX + HALF * 0.86, y + 18),
    C(CX + HALF * 0.5, y + 6, CX - HALF * 0.5, y + 6, CX - HALF * 0.82, y + 26),
    'Z',
  ].join('');
}
