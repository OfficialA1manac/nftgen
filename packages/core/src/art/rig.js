// Full-body character rig.
//
// A pose is a handful of intent-level numbers - where the pelvis is, how far the
// torso leans, where each hand and foot should be - and two-bone IK turns that
// into joint positions. Authoring in targets (not joint angles) is what keeps
// planted feet planted and lets a punch land exactly where its impact effect is.
//
// The head assembly (face, eyes, hair, headwear) is the existing portrait art,
// scaled onto the neck joint, so faces stay identical between stills and
// animation and across every action.

import { n } from './geometry.js';
import { css, shade, tint, hsl } from '../util/color.js';
import { head, eyes, nose, mouth, markings } from './face.js';
import { backHair, frontHair } from './hair.js';
import { headwear, eyewear } from './outfit.js';

export const GROUND = 912;
export const BASE_X = 430;
export const HEAD_K = 0.41;
/** Head-space point that sits on the top of the torso. */
const HEAD_ANCHOR = { x: 500, y: 700 };

const DEG = Math.PI / 180;

const BODY = {
  petite:  { s: 0.93, sw: 50, hw: 38, thick: 0.9 },
  lithe:   { s: 0.99, sw: 54, hw: 39, thick: 0.95 },
  average: { s: 1.00, sw: 58, hw: 41, thick: 1.0 },
  tall:    { s: 1.06, sw: 60, hw: 41, thick: 1.0 },
  broad:   { s: 1.03, sw: 70, hw: 47, thick: 1.2 },
};

export function skeleton(build) {
  const b = BODY[build] ?? BODY.average;
  const s = b.s;
  return {
    build, s, sw: b.sw, hw: b.hw, k: b.thick,
    thigh: 160 * s, shin: 152 * s, ankleH: 20 * s,
    spine: 196 * s, upper: 112 * s, fore: 104 * s,
  };
}

// ----------------------------------------------------------------- vectors
const v = (x, y) => ({ x, y });
const add = (a, b) => v(a.x + b.x, a.y + b.y);
const sub = (a, b) => v(a.x - b.x, a.y - b.y);
const mul = (a, s) => v(a.x * s, a.y * s);
const len = (a) => Math.hypot(a.x, a.y);
const norm = (a) => { const l = len(a) || 1e-6; return v(a.x / l, a.y / l); };
const lerpV = (a, b, t) => v(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
const angOf = (a) => Math.atan2(a.y, a.x) / DEG;

/**
 * Two-bone IK. Returns the middle joint and the (possibly clamped) end.
 * `pref` picks which of the two mirror solutions: the joint goes the side of
 * the root->end line that `pref` points to.
 */
function ik(root, target, a, b, pref) {
  let d = sub(target, root);
  let dist = len(d);
  const max = (a + b) * 0.999;
  const min = Math.abs(a - b) + 1;
  if (dist > max) { d = mul(norm(d), max); dist = max; }
  if (dist < min) { d = mul(norm(d.x || d.y ? d : v(0, 1)), min); dist = min; }
  const end = add(root, d);
  const cosA = Math.max(-1, Math.min(1, (a * a + dist * dist - b * b) / (2 * a * dist)));
  const alpha = Math.acos(cosA);
  const base = Math.atan2(d.y, d.x);
  const c1 = add(root, v(Math.cos(base + alpha) * a, Math.sin(base + alpha) * a));
  const c2 = add(root, v(Math.cos(base - alpha) * a, Math.sin(base - alpha) * a));
  const mid = lerpV(root, end, 0.5);
  const s1 = (c1.x - mid.x) * pref.x + (c1.y - mid.y) * pref.y;
  const s2 = (c2.x - mid.x) * pref.x + (c2.y - mid.y) * pref.y;
  return { joint: s1 >= s2 ? c1 : c2, end };
}

/**
 * Resolve a pose into world-space joints.
 *
 * pose = {
 *   root:[dx,dy]  pelvis offset from rest (px)      lean: torso degrees (+ = forward)
 *   head: extra head tilt (deg)
 *   fF,fB:[x,h]   ankle x (from BASE_X) and height above ground
 *   hF,hB:[dx,dy] hand offset from its own shoulder
 *   kneeF/kneeB, elbowF/elbowB: optional [x,y] bend preference
 * }
 */
export function solvePose(pose, sk) {
  const hipY0 = GROUND - sk.ankleH - (sk.thigh + sk.shin) * (sk.stand ?? 0.955);
  const pelvis = v(BASE_X + pose.root[0], hipY0 + pose.root[1]);
  const lean = pose.lean * DEG;
  const up = v(Math.sin(lean), -Math.cos(lean));
  const side = v(Math.cos(lean), Math.sin(lean));
  const neck = add(pelvis, mul(up, sk.spine));
  const shoulderLine = add(neck, mul(up, -16));
  const shF = add(shoulderLine, mul(side, sk.sw));
  const shB = add(shoulderLine, mul(side, -sk.sw));
  const hipF = add(add(pelvis, mul(side, sk.hw * 0.52)), mul(up, -6));
  const hipB = add(add(pelvis, mul(side, -sk.hw * 0.52)), mul(up, -6));

  const footTarget = (f) => v(BASE_X + f[0], GROUND - sk.ankleH - f[1]);
  const legF = ik(hipF, footTarget(pose.fF), sk.thigh, sk.shin, v(...(pose.kneeF ?? sk.kneeF ?? [1, -0.15])));
  const legB = ik(hipB, footTarget(pose.fB), sk.thigh, sk.shin, v(...(pose.kneeB ?? sk.kneeB ?? [-0.35, -0.15])));
  const armF = ik(shF, add(shF, v(pose.hF[0], pose.hF[1])), sk.upper, sk.fore, v(...(pose.elbowF ?? sk.elbowF ?? [0.45, 1])));
  const armB = ik(shB, add(shB, v(pose.hB[0], pose.hB[1])), sk.upper, sk.fore, v(...(pose.elbowB ?? sk.elbowB ?? [-0.45, 1])));

  return {
    pelvis, neck, up, side, lean: pose.lean,
    headAngle: pose.lean * 0.45 + (pose.head ?? 0),
    shF, shB, hipF, hipB,
    elbowF: armF.joint, handF: armF.end, elbowB: armB.joint, handB: armB.end,
    kneeF: legF.joint, ankleF: legF.end, kneeB: legB.joint, ankleB: legB.end,
    airborne: Math.min(pose.fF[1], pose.fB[1]) > 6,
  };
}

// ----------------------------------------------------------------- drawing
/** Tapered capsule from a (radius ra) to b (radius rb). */
export function capsule(a, b, ra, rb) {
  const d = sub(b, a);
  const L = len(d) || 1e-3;
  const nx = -d.y / L, ny = d.x / L;
  return `M${n(a.x + nx * ra)} ${n(a.y + ny * ra)}L${n(b.x + nx * rb)} ${n(b.y + ny * rb)}`
    + `A${n(rb)} ${n(rb)} 0 0 0 ${n(b.x - nx * rb)} ${n(b.y - ny * rb)}`
    + `L${n(a.x - nx * ra)} ${n(a.y - ny * ra)}`
    + `A${n(ra)} ${n(ra)} 0 0 0 ${n(a.x + nx * ra)} ${n(a.y + ny * ra)}Z`;
}

const P = (pt) => `${n(pt.x)} ${n(pt.y)}`;

/** Point in the torso frame: u along the shoulders, w up the spine from the pelvis. */
const tf = (J, u, w) => add(add(J.pelvis, mul(J.side, u)), mul(J.up, w));

/** Outfit -> costume recipe. Every piece is coloured from the token palette. */
function costume(p, traits, seed) {
  const id = traits.outfit?.id ?? 'academy';
  const alt = (seed >>> 3) & 1;
  const dark = hsl(p.outfit.h, Math.min(40, p.outfit.s), 16);
  const base = {
    top: p.outfit, topShade: p.outfitShade, line: p.outfitLine,
    sleeve: 'fitted', sleeveColor: p.outfit, lower: 'pants', lowerColor: p.outfitDeep,
    boots: dark, bootTrim: p.accent, gloves: null, belt: p.accent,
    tails: null, cape: null, scarf: null, pauldrons: null, glow: null, trim: p.accent,
  };
  switch (id) {
    case 'academy': return { ...base, lower: alt ? 'skirt' : 'pants', lowerColor: shade(p.outfit, 1.6), tie: p.accent, belt: null, boots: hsl(20, 30, 18) };
    case 'street': return { ...base, hood: true, lowerColor: hsl(p.outfit.h, 14, 22), boots: hsl(0, 0, 94), bootTrim: p.accent, belt: null, scarf: alt ? p.accent : null };
    case 'kimono': return { ...base, sleeve: 'wide', lower: 'hakama', lowerColor: p.outfitDeep, belt: p.accent, obi: true, boots: hsl(30, 20, 92) };
    case 'battle-coat': return { ...base, tails: p.outfit, lowerColor: hsl(p.outfit.h, 20, 18), scarf: p.accent };
    case 'shrine-robes': return { ...base, top: hsl(40, 30, 95), topShade: hsl(40, 16, 80), line: hsl(30, 20, 30), sleeve: 'wide', sleeveColor: hsl(40, 30, 95), lower: 'hakama', lowerColor: hsl(354, 76, 46), belt: hsl(354, 76, 46), boots: hsl(30, 20, 92) };
    case 'idol-stage': return { ...base, lower: 'skirt', frills: true, lowerColor: p.accent, gloves: hsl(0, 0, 97), boots: p.accent, bootTrim: hsl(0, 0, 97) };
    case 'mech-suit': return { ...base, armor: true, lowerColor: shade(p.outfit, 1.3), glow: p.aura.core, boots: shade(p.outfit, 1.5), gloves: shade(p.outfit, 1.5) };
    case 'ceremonial': return { ...base, pauldrons: hsl(44, 80, 56), cape: p.outfitDeep, belt: hsl(44, 80, 56), trim: hsl(44, 80, 56), boots: hsl(44, 50, 30) };
    case 'regalia': return { ...base, pauldrons: hsl(46, 90, 60), cape: hsl(p.accent.h, 70, 30), trim: hsl(46, 90, 60), belt: hsl(46, 90, 60), gloves: hsl(0, 0, 96) };
    default: return base;
  }
}

/** Cloth that trails motion: velocity pushes it back, a wave keeps it alive. */
function trailing(anchor, length, vel, t, phase, droop = 1) {
  const back = v(-vel.x * 0.9 - 6, -vel.y * 0.5 + length * droop);
  const flutter = Math.sin((t * 2 + phase) * Math.PI * 2) * (6 + Math.min(30, Math.abs(vel.x) * 0.25));
  const dir = norm(back);
  const tip = add(anchor, mul(dir, length));
  const ctrl = add(lerpV(anchor, tip, 0.5), v(-dir.y * flutter, dir.x * flutter));
  return { tip, ctrl, dir };
}

function hand(p, c, at, from, shape, k, gauntlet) {
  const dir = norm(sub(at, from));
  const ang = angOf(dir);
  const skin = css(c.gloves ?? p.skin);
  const line = css(c.gloves ? shade(c.gloves, 2.5) : p.skinLine);
  const r = 15 * k;
  let g;
  switch (shape) {
    case 'open':
      g = `<ellipse cx="${n(r * 0.6)}" cy="0" rx="${n(r * 1.25)}" ry="${n(r * 0.9)}" fill="${skin}" stroke="${line}" stroke-width="2.5"/>
        <path d="${capsule(v(r * 0.1, -r * 0.6), v(r * 0.9, -r * 1.25), r * 0.32, r * 0.26)}" fill="${skin}" stroke="${line}" stroke-width="2"/>`;
      break;
    case 'peace':
      g = `<path d="${capsule(v(0, -r * 0.2), v(r * 2.2, -r * 0.7), r * 0.3, r * 0.26)}" fill="${skin}" stroke="${line}" stroke-width="2"/>
        <path d="${capsule(v(0, r * 0.2), v(r * 2.2, r * 0.6), r * 0.3, r * 0.26)}" fill="${skin}" stroke="${line}" stroke-width="2"/>
        <circle cx="0" cy="0" r="${n(r * 0.95)}" fill="${skin}" stroke="${line}" stroke-width="2.5"/>`;
      break;
    default: // fist
      g = `<rect x="${n(-r * 0.7)}" y="${n(-r)}" width="${n(r * 1.9)}" height="${n(r * 2)}" rx="${n(r * 0.75)}" fill="${skin}" stroke="${line}" stroke-width="2.5"/>
        <path d="M${n(r * 0.75)} ${n(-r * 0.55)}v${n(r * 1.1)}" stroke="${line}" stroke-width="1.8" opacity=".6"/>`;
  }
  const glow = gauntlet
    ? `<circle cx="${n(r * 0.4)}" cy="0" r="${n(r * 1.9)}" fill="${css(p.aura.core)}" opacity=".35"/>
       <rect x="${n(-r * 1.6)}" y="${n(-r * 1.05)}" width="${n(r * 1.3)}" height="${n(r * 2.1)}" rx="4" fill="${css(p.aura.halo)}" stroke="${css(p.aura.core)}" stroke-width="2.5"/>`
    : '';
  return `<g transform="translate(${P(at)}) rotate(${n(ang)})">${glow}${g}</g>`;
}

function foot(c, ankle, knee, k, planted) {
  const shinDir = norm(sub(ankle, knee));
  let dir = norm(v(-shinDir.y, shinDir.x));
  if (dir.x < 0) dir = mul(dir, -1);
  if (planted) dir = norm(lerpV(dir, v(1, 0.05), 0.85));
  const toe = add(ankle, mul(dir, 34 * k));
  const boot = css(c.boots);
  const line = css(shade(c.boots, 2.4));
  return `<path d="${capsule(ankle, toe, 13 * k, 11 * k)}" fill="${boot}" stroke="${line}" stroke-width="3"/>
    <path d="${capsule(add(ankle, v(0, 4)), add(toe, v(2, 3)), 7 * k, 6 * k)}" fill="none" stroke="${css(c.bootTrim)}" stroke-width="3" opacity=".8"/>`;
}

function leg(p, c, J, which, k, vel) {
  const hip = which === 'F' ? J.hipF : J.hipB;
  const knee = which === 'F' ? J.kneeF : J.kneeB;
  const ankle = which === 'F' ? J.ankleF : J.ankleB;
  const planted = ankle.y > GROUND - 24 - 4;
  const skin = css(which === 'B' ? shade(p.skin, 1.15) : p.skin);
  const skinLine = css(p.skinLine);
  const lowerC = which === 'B' ? shade(c.lowerColor, 1.2) : c.lowerColor;
  const lower = css(lowerC);
  const lowerLine = css(shade(c.lowerColor, 2.6));
  const out = [];
  if (c.lower === 'skirt') {
    // Bare / stockinged legs under a skirt.
    const sock = css(shade(c.boots, 0.9));
    out.push(`<path d="${capsule(hip, knee, 21 * k, 16 * k)}" fill="${skin}" stroke="${skinLine}" stroke-width="2.5"/>`);
    out.push(`<path d="${capsule(knee, ankle, 16 * k, 12 * k)}" fill="${sock}" stroke="${css(shade(c.boots, 2.4))}" stroke-width="2.5"/>`);
    out.push(`<circle cx="${n(knee.x)}" cy="${n(knee.y)}" r="${n(15.5 * k)}" fill="${skin}"/>`);
  } else {
    const wide = c.lower === 'hakama' ? 1.35 : 1;
    out.push(`<path d="${capsule(hip, knee, 24 * k * wide, 19 * k * wide)}" fill="${lower}" stroke="${lowerLine}" stroke-width="3"/>`);
    out.push(`<path d="${capsule(knee, ankle, 19 * k * wide, (c.lower === 'hakama' ? 24 : 14) * k)}" fill="${lower}" stroke="${lowerLine}" stroke-width="3"/>`);
    out.push(`<circle cx="${n(knee.x)}" cy="${n(knee.y)}" r="${n(18 * k * wide)}" fill="${lower}"/>`);
    if (c.armor) out.push(`<path d="${capsule(lerpV(knee, ankle, 0.15), lerpV(knee, ankle, 0.7), 15 * k, 12 * k)}" fill="${css(tint(c.top, 1.15))}" stroke="${lowerLine}" stroke-width="2.5"/>
      <circle cx="${n(knee.x)}" cy="${n(knee.y)}" r="${n(11 * k)}" fill="${css(c.glow ?? c.trim)}" opacity=".9"/>`);
    // Fold line for life.
    out.push(`<path d="M${P(lerpV(hip, knee, 0.35))}L${P(lerpV(hip, knee, 0.75))}" stroke="${lowerLine}" stroke-width="2" opacity=".35"/>`);
  }
  out.push(foot(c, ankle, knee, k, planted));
  return out.join('');
}

function arm(p, c, J, which, k, vel, t, opts) {
  const sh = which === 'F' ? J.shF : J.shB;
  const el = which === 'F' ? J.elbowF : J.elbowB;
  const hd = which === 'F' ? J.handF : J.handB;
  const shapeKey = which === 'F' ? opts.handF : opts.handB;
  const sleeveC = which === 'B' ? shade(c.sleeveColor, 1.15) : c.sleeveColor;
  const sl = css(sleeveC);
  const line = css(c.line);
  const out = [];
  if (c.sleeve === 'wide') {
    // Furisode-style sleeve hanging from the forearm, swinging with motion.
    const tr = trailing(lerpV(el, hd, 0.55), 62 * k, vel, t, which === 'F' ? 0.2 : 0.6);
    out.push(`<path d="M${P(el)}Q${P(tr.ctrl)} ${P(tr.tip)}L${P(add(tr.tip, mul(norm(sub(hd, el)), 30 * k)))}L${P(hd)}Z" fill="${css(shade(sleeveC, 1.2))}" stroke="${line}" stroke-width="2.5"/>`);
  }
  out.push(`<path d="${capsule(sh, el, 18 * k, 14.5 * k)}" fill="${sl}" stroke="${line}" stroke-width="3"/>`);
  const foreFill = c.sleeve === 'wide' || c.armor || c.gloves ? sl : css(which === 'B' ? shade(p.skin, 1.15) : p.skin);
  const foreLine = c.sleeve === 'wide' || c.armor || c.gloves ? line : css(p.skinLine);
  out.push(`<path d="${capsule(el, hd, 14.5 * k, 11.5 * k)}" fill="${foreFill}" stroke="${foreLine}" stroke-width="3"/>`);
  out.push(`<circle cx="${n(el.x)}" cy="${n(el.y)}" r="${n(14 * k)}" fill="${sl}"/>`);
  if (!(c.sleeve === 'wide' || c.armor || c.gloves)) {
    // Cuff.
    const cuffA = lerpV(el, hd, 0.02), cuffB = lerpV(el, hd, 0.14);
    out.push(`<path d="${capsule(cuffA, cuffB, 15.5 * k, 14.5 * k)}" fill="${css(c.trim)}" stroke="${line}" stroke-width="2"/>`);
  }
  if (c.armor) out.push(`<path d="${capsule(lerpV(el, hd, 0.2), lerpV(el, hd, 0.8), 12.5 * k, 11 * k)}" fill="${css(tint(c.top, 1.2))}" stroke="${line}" stroke-width="2"/>
    <circle cx="${n(el.x)}" cy="${n(el.y)}" r="${n(8 * k)}" fill="${css(c.glow ?? c.trim)}"/>`);
  if (c.pauldrons) out.push(`<path d="${capsule(add(sh, mul(J.up, 6)), lerpV(sh, el, 0.38), 24 * k, 18 * k)}" fill="${css(c.pauldrons)}" stroke="${css(shade(c.pauldrons, 2.6))}" stroke-width="3"/>`);
  out.push(hand(p, c, hd, el, shapeKey ?? 'fist', k, opts.gauntlets));
  return out.join('');
}

function torso(p, c, J, sk, vel, t, uid) {
  const k = sk.k;
  const S = sk.spine;
  const sw = sk.sw, hw = sk.hw;
  const pts = [
    tf(J, -sw * 0.98, S - 10), tf(J, -sw * 0.92, S * 0.72), tf(J, -hw * 0.86, S * 0.32),
    tf(J, -hw * 1.06, 4), tf(J, -hw * 0.7, -24), tf(J, hw * 0.7, -24), tf(J, hw * 1.06, 4),
    tf(J, hw * 0.86, S * 0.32), tf(J, sw * 0.92, S * 0.72), tf(J, sw * 0.98, S - 10),
  ];
  const top = `M${P(tf(J, -sw * 0.6, S + 4))}Q${P(tf(J, -sw * 1.05, S + 2))} ${P(pts[0])}`
    + `Q${P(tf(J, -sw * 1.02, S * 0.86))} ${P(pts[1])}`
    + `Q${P(tf(J, -sw * 0.78, S * 0.5))} ${P(pts[2])}`
    + `Q${P(tf(J, -hw * 0.98, S * 0.16))} ${P(pts[3])}`
    + `L${P(pts[4])}L${P(pts[5])}L${P(pts[6])}`
    + `Q${P(tf(J, hw * 0.98, S * 0.16))} ${P(pts[7])}`
    + `Q${P(tf(J, sw * 0.78, S * 0.5))} ${P(pts[8])}`
    + `Q${P(tf(J, sw * 1.02, S * 0.86))} ${P(pts[9])}`
    + `Q${P(tf(J, sw * 1.05, S + 2))} ${P(tf(J, sw * 0.6, S + 4))}Z`;
  const line = css(c.line);
  const out = [];
  out.push(`<path d="${top}" fill="url(#body-${uid})" stroke="${line}" stroke-width="3.5"/>`);

  // Shading down the back edge.
  out.push(`<path d="M${P(tf(J, -sw * 0.9, S - 12))}Q${P(tf(J, -sw * 0.7, S * 0.5))} ${P(tf(J, -hw * 0.9, 6))}L${P(tf(J, -hw * 0.45, 6))}Q${P(tf(J, -sw * 0.35, S * 0.5))} ${P(tf(J, -sw * 0.5, S - 12))}Z" fill="${css(c.topShade)}" opacity=".55"/>`);

  // Collar / neckline.
  out.push(`<path d="M${P(tf(J, -24 * k, S + 2))}L${P(tf(J, 0, S - 30))}L${P(tf(J, 24 * k, S + 2))}" fill="${css(p.skinShade)}" stroke="${line}" stroke-width="2.5"/>`);
  out.push(`<path d="M${P(tf(J, -30 * k, S + 4))}L${P(tf(J, -6, S - 40))}M${P(tf(J, 30 * k, S + 4))}L${P(tf(J, 6, S - 40))}" stroke="${css(c.trim)}" stroke-width="5" fill="none" stroke-linecap="round"/>`);

  if (c.tie) out.push(`<path d="M${P(tf(J, 0, S - 28))}L${P(tf(J, -9, S - 46))}L${P(tf(J, 0, S - 100))}L${P(tf(J, 9, S - 46))}Z" fill="${css(c.tie)}" stroke="${line}" stroke-width="2"/>`);
  if (c.hood) out.push(`<path d="M${P(tf(J, -sw * 0.75, S + 2))}Q${P(tf(J, 0, S + 26))} ${P(tf(J, sw * 0.75, S + 2))}Q${P(tf(J, 0, S - 8))} ${P(tf(J, -sw * 0.75, S + 2))}Z" fill="${css(shade(c.top, 1.3))}" stroke="${line}" stroke-width="2.5"/>
    <path d="M${P(tf(J, -10, S - 30))}L${P(tf(J, -12, S - 80))}M${P(tf(J, 10, S - 30))}L${P(tf(J, 12, S - 80))}" stroke="${css(c.trim)}" stroke-width="3" stroke-linecap="round"/>`);
  if (c.armor) {
    out.push(`<path d="M${P(tf(J, -sw * 0.7, S - 24))}L${P(tf(J, sw * 0.7, S - 24))}L${P(tf(J, sw * 0.55, S * 0.55))}L${P(tf(J, 0, S * 0.45))}L${P(tf(J, -sw * 0.55, S * 0.55))}Z" fill="${css(tint(c.top, 1.18))}" stroke="${line}" stroke-width="2.5"/>`);
    out.push(`<circle cx="${n(tf(J, 0, S * 0.68).x)}" cy="${n(tf(J, 0, S * 0.68).y)}" r="${n(13 * k)}" fill="${css(c.glow)}" stroke="${css(tint(c.glow, 1.3))}" stroke-width="3"/>`);
    out.push(`<path d="M${P(tf(J, -hw * 0.8, S * 0.3))}L${P(tf(J, hw * 0.8, S * 0.3))}" stroke="${css(c.glow)}" stroke-width="3" opacity=".8"/>`);
  }
  if (c.obi) out.push(`<path d="M${P(tf(J, -hw * 0.95, S * 0.42))}L${P(tf(J, hw * 0.95, S * 0.42))}L${P(tf(J, hw * 1.0, S * 0.2))}L${P(tf(J, -hw * 1.0, S * 0.2))}Z" fill="${css(c.belt)}" stroke="${line}" stroke-width="2.5"/>
    <path d="M${P(tf(J, -hw * 0.95, S * 0.31))}L${P(tf(J, hw * 0.95, S * 0.31))}" stroke="${css(tint(c.belt, 1.3))}" stroke-width="3"/>`);
  else if (c.belt) {
    out.push(`<path d="M${P(tf(J, -hw * 1.02, S * 0.12))}L${P(tf(J, hw * 1.02, S * 0.12))}L${P(tf(J, hw * 1.04, S * 0.02))}L${P(tf(J, -hw * 1.04, S * 0.02))}Z" fill="${css(c.belt)}" stroke="${line}" stroke-width="2"/>`);
    const bk = tf(J, 6, S * 0.07);
    out.push(`<rect x="${n(bk.x - 8)}" y="${n(bk.y - 7)}" width="16" height="14" rx="3" fill="${css(tint(c.belt, 1.3))}" stroke="${line}" stroke-width="2" transform="rotate(${n(J.lean)} ${P(bk)})"/>`);
  }
  // Button line / zip.
  if (!c.armor && !c.obi) out.push(`<path d="M${P(tf(J, 4, S - 36))}L${P(tf(J, 4, S * 0.16))}" stroke="${line}" stroke-width="2" opacity=".4"/>`);
  return out.join('');
}

function lowerGarment(p, c, J, sk, vel, t) {
  if (c.lower !== 'skirt') return '';
  const k = sk.k;
  const hw = sk.hw;
  const swing = Math.max(-40, Math.min(40, -vel.x * 0.35)) + Math.sin(t * Math.PI * 4) * 3;
  const lift = Math.max(0, -vel.y * 0.3);
  const waistL = tf(J, -hw * 1.05, 8), waistR = tf(J, hw * 1.05, 8);
  const hemL = add(tf(J, -hw * 1.8, -104 * k + lift), v(swing, 0));
  const hemR = add(tf(J, hw * 1.8, -104 * k + lift), v(swing, 0));
  const line = css(shade(c.lowerColor, 2.6));
  const pleats = [];
  for (let i = 1; i < 5; i++) {
    const a = lerpV(waistL, waistR, i / 5), b = lerpV(hemL, hemR, i / 5);
    pleats.push(`M${P(a)}L${P(b)}`);
  }
  const frill = c.frills
    ? `<path d="M${P(hemL)}Q${P(lerpV(hemL, hemR, 0.25))} ${P(add(lerpV(hemL, hemR, 0.25), v(0, 14)))}T${P(lerpV(hemL, hemR, 0.5))}T${P(lerpV(hemL, hemR, 0.75))}T${P(hemR)}" fill="none" stroke="${css(hsl(0, 0, 97))}" stroke-width="7" stroke-linecap="round"/>`
    : '';
  return `<path d="M${P(waistL)}L${P(waistR)}L${P(hemR)}Q${P(lerpV(hemL, hemR, 0.5))} ${P(lerpV(hemL, hemR, 0.5))} ${P(hemL)}Z" fill="${css(c.lowerColor)}" stroke="${line}" stroke-width="3"/>
    <path d="${pleats.join('')}" stroke="${line}" stroke-width="2" opacity=".45"/>${frill}`;
}

function backCloth(p, c, J, sk, vel, t) {
  const out = [];
  const k = sk.k;
  if (c.cape) {
    const a = tf(J, -sk.sw * 0.9, sk.spine - 8), b = tf(J, sk.sw * 0.9, sk.spine - 8);
    const trL = trailing(a, 330 * sk.s, vel, t, 0.1, 1.0);
    const trR = trailing(b, 330 * sk.s, vel, t, 0.35, 1.0);
    out.push(`<path d="M${P(a)}Q${P(trL.ctrl)} ${P(add(trL.tip, v(-40, 0)))}L${P(add(trR.tip, v(10, 0)))}Q${P(trR.ctrl)} ${P(b)}Z" fill="${css(c.cape)}" stroke="${css(shade(c.cape, 2.4))}" stroke-width="3"/>
      <path d="M${P(add(trL.tip, v(-40, 0)))}L${P(add(trR.tip, v(10, 0)))}" stroke="${css(c.trim)}" stroke-width="6"/>`);
  }
  if (c.tails) {
    for (const [u, ph] of [[-0.8, 0.0], [0.2, 0.45]]) {
      const a = tf(J, sk.hw * u - 8, 10), b = tf(J, sk.hw * u + 30, 10);
      const tr = trailing(lerpV(a, b, 0.5), 190 * sk.s, vel, t, ph, 1.1);
      out.push(`<path d="M${P(a)}Q${P(add(tr.ctrl, v(-14, 0)))} ${P(add(tr.tip, v(-20, 0)))}L${P(add(tr.tip, v(22, 4)))}Q${P(add(tr.ctrl, v(14, 0)))} ${P(b)}Z" fill="${css(shade(c.tails, 1.15))}" stroke="${css(c.line)}" stroke-width="3"/>`);
    }
  }
  if (c.scarf) {
    const a = tf(J, -sk.sw * 0.2, sk.spine - 4);
    const tr = trailing(a, 150 * sk.s, add(vel, v(30, -10)), t, 0.7, 0.5);
    const tr2 = trailing(a, 110 * sk.s, add(vel, v(20, 0)), t, 0.95, 0.6);
    out.push(`<path d="M${P(add(a, v(0, -10)))}Q${P(tr.ctrl)} ${P(tr.tip)}L${P(add(tr.tip, v(4, 18)))}Q${P(add(tr.ctrl, v(0, 16)))} ${P(add(a, v(4, 10)))}Z" fill="${css(c.scarf)}" stroke="${css(shade(c.scarf, 2.4))}" stroke-width="2.5"/>
      <path d="M${P(add(a, v(0, -4)))}Q${P(tr2.ctrl)} ${P(tr2.tip)}L${P(add(tr2.tip, v(4, 16)))}Q${P(add(tr2.ctrl, v(0, 14)))} ${P(add(a, v(4, 12)))}Z" fill="${css(shade(c.scarf, 1.2))}" stroke="${css(shade(c.scarf, 2.4))}" stroke-width="2.5"/>`);
  }
  return out.join('');
}

function frontScarf(p, c, J, sk) {
  if (!c.scarf) return '';
  const k = sk.k;
  const a = tf(J, -sk.sw * 0.55, sk.spine - 2), b = tf(J, sk.sw * 0.55, sk.spine - 2);
  return `<path d="M${P(a)}Q${P(tf(J, 0, sk.spine - 26 * k))} ${P(b)}L${P(tf(J, sk.sw * 0.5, sk.spine + 14))}Q${P(tf(J, 0, sk.spine - 4))} ${P(tf(J, -sk.sw * 0.5, sk.spine + 14))}Z" fill="${css(c.scarf)}" stroke="${css(shade(c.scarf, 2.4))}" stroke-width="2.5"/>`;
}

/** Sheathed weapons are drawn behind the body; held ones by the action. */
function sheathed(p, traits, J, sk, drawn) {
  const w = traits.weapon?.id ?? 'none';
  if (w === 'katana' && !drawn) {
    const a = tf(J, -sk.hw * 1.3, 8), b = tf(J, sk.hw * 0.9, 60);
    const dir = norm(sub(a, b));
    const tip = add(a, mul(dir, 150));
    return `<path d="${capsule(b, tip, 7, 6)}" fill="#1d1b26" stroke="#000" stroke-width="2"/>
      <path d="${capsule(b, add(b, mul(dir, -48)), 6, 6)}" fill="${css(p.accent)}" stroke="#111" stroke-width="2"/>`;
  }
  if (w === 'bo-staff') {
    const a = tf(J, -sk.sw * 0.9, sk.spine + 70), b = tf(J, sk.sw * 0.9, -40);
    return `<path d="${capsule(a, b, 8, 8)}" fill="#7a4b2a" stroke="#2a160a" stroke-width="2.5"/>
      <path d="${capsule(lerpV(a, b, 0.02), lerpV(a, b, 0.1), 9, 9)}" fill="${css(p.accent)}"/><path d="${capsule(lerpV(a, b, 0.9), lerpV(a, b, 0.98), 9, 9)}" fill="${css(p.accent)}"/>`;
  }
  return '';
}

/** A katana held in the front hand at `ang` degrees (0 = pointing right). */
export function heldKatana(p, at, ang, glow = 0) {
  const r = ang * DEG;
  const d = v(Math.cos(r), Math.sin(r));
  const hiltEnd = add(at, mul(d, -42));
  const guard = add(at, mul(d, 14));
  const tip = add(at, mul(d, 250));
  const nrm = v(-d.y, d.x);
  const edge = `M${P(add(guard, mul(nrm, 6)))}L${P(add(tip, mul(nrm, 1)))}Q${P(add(tip, mul(d, 10)))} ${P(add(tip, mul(nrm, -5)))}L${P(add(guard, mul(nrm, -5)))}Z`;
  return `${glow ? `<path d="${edge}" fill="none" stroke="${css(p.aura.core)}" stroke-width="${n(10 + glow * 12)}" opacity="${n(0.25 + glow * 0.4)}" stroke-linejoin="round"/>` : ''}
    <path d="${edge}" fill="#e9eef7" stroke="#5b6478" stroke-width="2.5"/>
    <path d="M${P(add(guard, mul(nrm, 2)))}L${P(add(tip, mul(nrm, -1)))}" stroke="#fff" stroke-width="2" opacity=".9"/>
    <path d="${capsule(hiltEnd, guard, 7, 7)}" fill="#1d1b26" stroke="#000" stroke-width="2"/>
    <path d="M${P(hiltEnd)}L${P(guard)}" stroke="${css(p.accent)}" stroke-width="3" stroke-dasharray="6 5"/>
    <ellipse cx="${n(guard.x)}" cy="${n(guard.y)}" rx="7" ry="16" transform="rotate(${n(ang)} ${P(guard)})" fill="${css(p.accent)}" stroke="#222" stroke-width="2"/>`;
}

/**
 * Draw the whole figure for one resolved pose.
 *
 * @param {object} ctx { p, traits, character, seed, uid, sk, J, vel, t, face, opts }
 */
export function drawFigure(ctx) {
  const { p, traits, character, seed, uid, sk, J, vel, t, face, opts } = ctx;
  const c = costume(p, traits, seed);
  // Limbs read thicker than the torso maths implies at thumbnail size.
  const k = sk.k * 1.3;
  const build = character.build ?? 'average';
  const styleId = traits.hairStyle?.id ?? character.hairStyle;
  const sway = Math.max(-20, Math.min(20, -vel.x * 0.12 + (face.hairLift ?? 0) * 4));

  // Head assembly, in portrait head-space, hung on the neck.
  const hs = HEAD_K * (sk.s < 1 ? 1.03 : 1);
  const headT = `translate(${P(J.neck)}) rotate(${n(J.headAngle)}) scale(${n(hs)}) translate(${-HEAD_ANCHOR.x} ${-HEAD_ANCHOR.y})`;
  const hairBack = `<g transform="${headT}">${backHair(p, styleId, build, sway)}</g>`;
  const headFront = `<g transform="${headT}">
      ${head(p, build)}
      ${eyes(p, traits, { open: face.open ?? 1, gaze: face.gaze ?? 0.35 })}
      ${nose(p)}
      ${mouth(p, traits, { talk: face.talk ?? 0 })}
      ${markings(p, traits)}
      ${face.eyeGlow ? `<g opacity="${n(face.eyeGlow)}"><ellipse cx="440" cy="490" rx="70" ry="44" fill="${css(p.aura.core)}" opacity=".55"/><ellipse cx="560" cy="490" rx="70" ry="44" fill="${css(p.aura.core)}" opacity=".55"/></g>` : ''}
      ${frontHair(p, styleId, sway)}
      ${headwear(p, traits, sway)}
      ${eyewear(p, traits)}
    </g>`;

  const behindArm = opts.armBehind ?? '';
  const katanaHeld = opts.katana != null;
  const parts = [
    backCloth(p, c, J, sk, vel, t),
    sheathed(p, traits, J, sk, katanaHeld),
    hairBack,
    behindArm.includes('B') ? arm(p, c, J, 'B', k, vel, t, opts) : '',
    behindArm.includes('F') ? arm(p, c, J, 'F', k, vel, t, opts) : '',
    leg(p, c, J, 'B', k, vel),
    leg(p, c, J, 'F', k, vel),
    lowerGarment(p, c, J, sk, vel, t),
    torso(p, c, J, sk, vel, t, uid),
    frontScarf(p, c, J, sk),
    headFront,
    !behindArm.includes('B') ? arm(p, c, J, 'B', k, vel, t, opts) : '',
    katanaHeld ? heldKatana(p, lerpV(J.handF, J.handB, 0.5), opts.katana, opts.katanaGlow ?? 0) : '',
    !behindArm.includes('F') ? arm(p, c, J, 'F', k, vel, t, opts) : '',
  ];
  return parts.join('');
}

export function bodyDefs(p, uid) {
  return `<linearGradient id="body-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${css(tint(p.outfit, 1.08))}"/>
      <stop offset=".55" stop-color="${css(p.outfit)}"/>
      <stop offset="1" stop-color="${css(p.outfitShade)}"/>
    </linearGradient>`;
}

export const vec = { v, add, sub, mul, len, norm, lerpV };
