// Canvas constants and path builders.
//
// Everything is authored in a 1000x1000 viewBox and rasterised at whatever
// output size is asked for, so the same art is crisp at 512 or 2048.

export const W = 1000;
export const H = 1000;
export const CX = 500;

/** Face landmarks. Anime proportions: big cranium, small jaw, high eyeline. */
export const FACE = {
  top: 258,
  chin: 638,
  half: 152,
  cheekY: 450,
  scalpY: 300,
  eyeY: 486,
  eyeDX: 30,
  eyeW: 120,
  eyeH: 124,
  browY: 398,
  noseX: 516,
  noseY: 548,
  mouthY: 584,
  earY: 470,
  neckTop: 620,
  neckBottom: 706,
  shoulderY: 716,
};

/** Per-build tweaks, applied as a group transform plus shoulder width. */
export const BUILDS = {
  petite:  { headScale: 1.06, shoulder: 236, chest: 300, neckW: 50 },
  lithe:   { headScale: 1.02, shoulder: 254, chest: 316, neckW: 53 },
  average: { headScale: 1.00, shoulder: 272, chest: 336, neckW: 56 },
  tall:    { headScale: 0.97, shoulder: 288, chest: 352, neckW: 58 },
  broad:   { headScale: 0.95, shoulder: 320, chest: 388, neckW: 66 },
};

export const n = (v) => Math.round(v * 100) / 100;

/** Cubic segment shorthand. */
export const C = (x1, y1, x2, y2, x, y) => `C${n(x1)} ${n(y1)} ${n(x2)} ${n(y2)} ${n(x)} ${n(y)}`;
export const Q = (x1, y1, x, y) => `Q${n(x1)} ${n(y1)} ${n(x)} ${n(y)}`;
export const M = (x, y) => `M${n(x)} ${n(y)}`;
export const L = (x, y) => `L${n(x)} ${n(y)}`;

/** The face silhouette: rounded cranium tapering into a soft pointed chin. */
export function facePath(f = FACE) {
  const { top, chin, half, cheekY } = f;
  const jawY = cheekY + 96;
  return [
    M(CX, top),
    C(CX + half * 0.92, top + 4, CX + half, cheekY - 92, CX + half, cheekY),
    C(CX + half, cheekY + 54, CX + half * 0.9, jawY - 24, CX + half * 0.66, jawY),
    C(CX + half * 0.48, jawY + 26, CX + half * 0.24, chin - 14, CX, chin),
    C(CX - half * 0.24, chin - 14, CX - half * 0.48, jawY + 26, CX - half * 0.66, jawY),
    C(CX - half * 0.9, jawY - 24, CX - half, cheekY + 54, CX - half, cheekY),
    C(CX - half, cheekY - 92, CX - half * 0.92, top + 4, CX, top),
    'Z',
  ].join('');
}

/**
 * One anime eye: a lens-shaped opening, flatter along the top lid.
 * `open` 0..1 scales vertical opening for blinking.
 * `tilt` in degrees rotates the whole eye about its centre (inner vs outer).
 */
export function eyeShape(ex, ey, w, h, open = 1, side = 1) {
  const hh = (h / 2) * Math.max(open, 0.02);
  const hw = w / 2;
  // Outer corner sits slightly lower and sharper than the inner corner.
  const outerX = ex + hw * side;
  const innerX = ex - hw * side;
  return [
    M(innerX, ey + hh * 0.12),
    C(innerX + hw * 0.32 * side, ey - hh * 1.18, outerX - hw * 0.36 * side, ey - hh * 1.24, outerX, ey - hh * 0.18),
    C(outerX - hw * 0.3 * side, ey + hh * 1.06, innerX + hw * 0.36 * side, ey + hh * 1.0, innerX, ey + hh * 0.12),
    'Z',
  ].join('');
}

/** Thick upper lash line with an outward flick at the outer corner. */
export function lashPath(ex, ey, w, h, open = 1, side = 1) {
  const hh = (h / 2) * Math.max(open, 0.06);
  const hw = w / 2;
  const outerX = ex + hw * side;
  const innerX = ex - hw * side;
  const flickX = outerX + 20 * side;
  const flickY = ey - hh * 0.72;
  return [
    M(innerX, ey + hh * 0.1),
    C(innerX + hw * 0.32 * side, ey - hh * 1.2, outerX - hw * 0.34 * side, ey - hh * 1.3, outerX, ey - hh * 0.22),
    L(flickX, flickY),
    C(outerX - hw * 0.1 * side, ey - hh * 0.86, outerX - hw * 0.5 * side, ey - hh * 1.0, innerX + hw * 0.34 * side, ey - hh * 0.66),
    C(innerX + hw * 0.16 * side, ey - hh * 0.42, innerX + hw * 0.04 * side, ey - hh * 0.1, innerX, ey + hh * 0.1),
    'Z',
  ].join('');
}

/**
 * A jagged bang mass across the forehead.
 * Returns a closed path: over the scalp, then back across with pointed tips.
 */
export function bangPath({ spikes, depth, parting = 0.5, sweep = 0, jitter = [], scalpY = FACE.scalpY, half = FACE.half + 14 }) {
  const leftX = CX - half;
  const rightX = CX + half;
  const topY = FACE.top - 26;

  const d = [
    M(leftX, scalpY + 30),
    C(leftX + half * 0.18, topY + 10, CX - half * 0.5, topY - 26, CX + sweep * 0.4, topY - 30),
    C(CX + half * 0.6, topY - 22, rightX - half * 0.16, topY + 14, rightX, scalpY + 26),
  ];

  // Bottom edge: walk right-to-left dropping pointed tips.
  const partX = CX + (parting - 0.5) * half * 1.4;
  for (let i = 0; i < spikes; i++) {
    const u1 = 1 - i / spikes;
    const u0 = 1 - (i + 1) / spikes;
    const x1 = leftX + (rightX - leftX) * u1;
    const x0 = leftX + (rightX - leftX) * u0;
    const midX = (x0 + x1) / 2;

    // Bangs hang lowest away from the parting, shortest right at it.
    const distFromPart = Math.abs(midX - partX) / half;
    const drop = depth * (0.55 + 0.5 * Math.min(distFromPart, 1.2)) + (jitter[i % jitter.length] ?? 0);
    const tipY = scalpY + drop;
    const notchY = scalpY + drop * 0.42;

    d.push(Q(x1 - (x1 - midX) * 0.25 + sweep * 0.2, notchY + drop * 0.28, midX + sweep * 0.3, tipY));
    d.push(Q(x0 + (midX - x0) * 0.35 + sweep * 0.2, notchY + drop * 0.1, x0, notchY));
  }
  d.push('Z');
  return d.join('');
}

/** Rounded blob helper used for hair masses, tails and companions. */
export function blob(cx, cy, rx, ry, squash = 0) {
  const k = 0.5523;
  return [
    M(cx, cy - ry),
    C(cx + rx * k, cy - ry, cx + rx, cy - ry * k * (1 - squash), cx + rx, cy),
    C(cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry),
    C(cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy),
    C(cx - rx, cy - ry * k * (1 - squash), cx - rx * k, cy - ry, cx, cy - ry),
    'Z',
  ].join('');
}

/** A tapering strand: from (x0,y0) to a point at (x1,y1), width w at the root. */
export function strand(x0, y0, x1, y1, w, curve = 0.4) {
  const mx = (x0 + x1) / 2 + (y1 - y0) * curve * 0.18;
  const my = (y0 + y1) / 2 - (x1 - x0) * curve * 0.18;
  return [
    M(x0 - w / 2, y0),
    Q(mx - w * 0.4, my, x1, y1),
    Q(mx + w * 0.5, my, x0 + w / 2, y0),
    'Z',
  ].join('');
}

/** Torso + shoulders, cropped by the canvas edge. */
export function torsoPath(build, y = FACE.shoulderY) {
  const b = BUILDS[build] ?? BUILDS.average;
  const sh = b.shoulder;
  const ch = b.chest;
  return [
    M(CX - b.neckW, y - 30),
    C(CX - sh * 0.5, y - 6, CX - sh, y + 44, CX - sh - 14, y + 96),
    C(CX - ch, y + 150, CX - ch - 10, y + 200, CX - ch - 16, H + 10),
    L(CX + ch + 16, H + 10),
    C(CX + ch + 10, y + 200, CX + ch, y + 150, CX + sh + 14, y + 96),
    C(CX + sh, y + 44, CX + sh * 0.5, y - 6, CX + b.neckW, y - 30),
    'Z',
  ].join('');
}

/** Neck with a soft trapezoid taper. */
export function neckPath(build) {
  const b = BUILDS[build] ?? BUILDS.average;
  const w = b.neckW;
  return [
    M(CX - w * 0.86, FACE.neckTop - 20),
    L(CX - w, FACE.neckBottom),
    L(CX + w, FACE.neckBottom),
    L(CX + w * 0.86, FACE.neckTop - 20),
    'Z',
  ].join('');
}
