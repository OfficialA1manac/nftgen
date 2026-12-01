// Stick fighters - the thick-limbed, solid-colour style of stick-fight
// animation, driven by the same IK rig as the full-body characters.
//
// A fighter is drawn in actor-local space (the rig's coordinates: ground at
// GROUND, facing +x) and placed in the world by the scene renderer, which
// mirrors it for fighters facing left. Accessories are cloth that reacts to
// velocity; fast limbs leave smears, the way hand-drawn stick fights read.

import { n } from './geometry.js';
import { css, shade, tint, hsl } from '../util/color.js';
import { GROUND, capsule, vec } from './rig.js';

const { v, add, sub, mul, len, norm, lerpV } = vec;
const P = (pt) => `${n(pt.x)} ${n(pt.y)}`;
const DEG = Math.PI / 180;

/** Stick proportions: long limbs, single shoulder point, big round head. */
export function stickSkeleton(scale = 1) {
  const s = scale;
  return {
    build: 'stick', s, sw: 17 * s, hw: 9 * s, k: 1,
    thigh: 150 * s, shin: 146 * s, ankleH: 14 * s,
    spine: 172 * s, upper: 112 * s, fore: 106 * s,
    headR: 50 * s, limbW: 17 * s,
    // Stand tall: legs ~straight at rest (0.955 read as permanently half-crouched).
    stand: 0.988,
    // Side-view fighter: both knees bend toward the facing direction, elbows
    // hang down and slightly back - never the bow-legged / reversed-knee look.
    kneeF: [1, -0.1], kneeB: [1, -0.1], elbowF: [-0.35, 1], elbowB: [-0.35, 1],
  };
}

/**
 * Trailing cloth: anchor -> tip, pushed back by velocity, fluttering.
 * Returns a filled ribbon path that tapers from w0 to w1.
 */
function cloth(anchor, length, vel, t, phase, { w0 = 10, w1 = 3, droop = 0.6, lift = 0 } = {}) {
  const dir = norm(v(-vel.x * 0.9 - 14, -vel.y * 0.5 + length * droop - lift));
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    const wave = Math.sin((t * 3 + phase - u * 0.9) * Math.PI * 2) * (4 + 16 * u) * (0.4 + Math.min(1.4, len(vel) / 80));
    pts.push(add(add(anchor, mul(dir, length * u)), v(-dir.y * wave, dir.x * wave)));
  }
  const L = [], R = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(8, i + 1)];
    const d = norm(sub(b, a)), w = w0 + (w1 - w0) * (i / 8);
    L.push(add(p, v(-d.y * w, d.x * w)));
    R.push(add(p, v(d.y * w, -d.x * w)));
  });
  return `M${L.map(P).join('L')}L${R.reverse().map(P).join('L')}Z`;
}

/** Head centre for a solved pose. */
export function headCentre(J, sk) {
  const a = (J.headAngle ?? 0) * DEG;
  const up = v(Math.sin(a + J.lean * DEG * 0.3), -Math.cos(a + J.lean * DEG * 0.3));
  return add(J.neck, mul(up, sk.headR + 4 * sk.s));
}

function eyes(st, hc, sk, face) {
  if (st.eyes === 'none') return '';
  const r = sk.headR;
  const look = face.look ?? 0;
  const glow = face.glow ?? st.glowEyes ?? 0;
  const col = css(st.eyeColor ?? hsl(0, 0, 98));
  const open = face.open ?? 1;
  const ex = hc.x + r * (0.32 + look * 0.08), ey = hc.y - r * 0.1;
  const tilt = st.eyes === 'angry' || face.angry ? -14 : 0;
  const one = (x, y, w, h, rot) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(w)}" ry="${n(Math.max(0.6, h * open))}" transform="rotate(${n(rot)} ${n(x)} ${n(y)})"/>`;
  const shapes = st.eyes === 'single'
    ? one(ex + r * 0.12, ey, r * 0.22, r * 0.1, tilt)
    : one(ex, ey, r * 0.14, r * 0.11, tilt) + one(ex + r * 0.36, ey - r * 0.02, r * 0.12, r * 0.1, tilt);
  const halo = glow > 0 ? `<g fill="${col}" opacity="${n(0.35 * glow)}" filter="url(#glow-soft)">${shapes.replace(/rx="([\d.]+)" ry="([\d.]+)"/g, (m, a, b) => `rx="${n(a * 2.6)}" ry="${n(b * 2.6)}"`)}</g>` : '';
  const streak = glow > 0.6 && face.streak
    ? `<path d="M${n(ex + r * 0.2)} ${n(ey)}L${n(ex - r * 1.8 - face.streak * 40)} ${n(ey + 4)}" stroke="${col}" stroke-width="${n(r * 0.09)}" stroke-linecap="round" opacity="${n(0.7 * glow)}"/>`
    : '';
  return `${halo}${streak}<g fill="${col}">${shapes}</g>`;
}

function mouth(st, hc, sk, face) {
  if (!face.laugh && !face.shout) return '';
  const r = sk.headR;
  const amt = face.laugh ? 0.55 + 0.45 * Math.abs(Math.sin((face.t ?? 0) * Math.PI * 16)) : face.shout;
  const mx = hc.x + r * 0.5, my = hc.y + r * 0.32;
  const w = r * 0.42, h = r * 0.26 * amt;
  const teeth = face.laugh ? `<path d="M${n(mx - w * 0.8)} ${n(my - h * 0.2)}L${n(mx + w * 0.7)} ${n(my - h * 0.35)}" stroke="#fff" stroke-width="${n(r * 0.07)}"/>` : '';
  return `<path d="M${n(mx - w)} ${n(my - h * 0.3)}Q${n(mx)} ${n(my + h * 1.6)} ${n(mx + w * 0.9)} ${n(my - h * 0.5)}Z" fill="${css(st.mouthColor ?? hsl(0, 0, 6))}"/>${teeth}`;
}

function weapon(st, J, pose, glow) {
  if (!st.weapon || st.weapon === 'none' || pose.sheathe) return '';
  const hand = st.weapon === 'cleaver' || !st.twoHand ? J.handF : lerpV(J.handF, J.handB, 0.5);
  let ang = pose.katana;
  if (ang == null) { const d = norm(sub(J.handF, J.elbowF)); ang = Math.atan2(d.y, d.x) / DEG - 70; }
  const r = ang * DEG, d = v(Math.cos(r), Math.sin(r)), nr = v(-d.y, d.x);
  const col = css(st.bladeColor ?? hsl(210, 20, 92));
  const edge = st.bladeGlow ? css(st.bladeGlow) : '#ffffff';
  if (st.weapon === 'cleaver') {
    // Broad, flat cleaver: spine on one side, wide cutting edge on the other.
    const a = add(hand, mul(d, 22)), b = add(hand, mul(d, 250));
    const blade = `M${P(add(a, mul(nr, 12)))}L${P(add(b, mul(nr, 16)))}L${P(add(add(b, mul(d, 22)), mul(nr, -8)))}L${P(add(b, mul(nr, -52)))}L${P(add(a, mul(nr, -40)))}Z`;
    return `${glow ? `<path d="${blade}" fill="${edge}" opacity="${n(0.4 * glow)}" filter="url(#glow-soft)"/>` : ''}
      <path d="${capsule(add(hand, mul(d, -40)), a, 8, 8)}" fill="#2a1d14"/>
      <path d="${blade}" fill="${col}"/>
      <path d="M${P(add(a, mul(nr, -38)))}L${P(add(b, mul(nr, -50)))}" stroke="${edge}" stroke-width="6" stroke-linecap="round"/>
      <path d="M${P(add(a, mul(nr, 8)))}L${P(add(b, mul(nr, 12)))}" stroke="#000" stroke-opacity=".35" stroke-width="4"/>
      <circle cx="${n(add(a, mul(d, 40)).x)}" cy="${n(add(a, mul(d, 40)).y)}" r="7" fill="${css(st.accent ?? hsl(40, 80, 50))}"/>`;
  }
  // katana
  const guard = add(hand, mul(d, 14)), tip = add(hand, mul(d, 236)), pommel = add(hand, mul(d, -40));
  const blade = `M${P(add(guard, mul(nr, 5)))}L${P(add(tip, mul(nr, 1)))}Q${P(add(tip, mul(d, 9)))} ${P(add(tip, mul(nr, -4)))}L${P(add(guard, mul(nr, -5)))}Z`;
  return `${glow ? `<path d="${blade}" fill="none" stroke="${edge}" stroke-width="${n(16 * glow)}" opacity="${n(0.45 * glow)}" filter="url(#glow-soft)"/>` : ''}
    <path d="${capsule(pommel, guard, 6.5, 6.5)}" fill="${css(st.hiltColor ?? hsl(0, 0, 8))}"/>
    <path d="${blade}" fill="${col}"/>
    <path d="M${P(add(guard, mul(nr, -2)))}L${P(add(tip, mul(nr, -2)))}" stroke="${edge}" stroke-width="2.5" opacity=".9"/>
    <ellipse cx="${n(guard.x)}" cy="${n(guard.y)}" rx="6" ry="15" transform="rotate(${n(ang)} ${P(guard)})" fill="${css(st.accent ?? hsl(40, 70, 46))}"/>`;
}

/**
 * Draw one stick fighter in actor-local space.
 *
 * @param {object} ctx { st: style, sk, J, prevJ, pose, vel, t, face, glow }
 *   st = { color, accent, eyes:'glow'|'angry'|'single'|'none', eyeColor, glowEyes,
 *          coat, scarf, headband, hood, cape, belt, bandages, glasses, oneArm,
 *          weapon:'katana'|'cleaver', twoHand, ghost }
 */
/** One continuous limb: a single stroked polyline, round joins, slight taper. */
function limbPath(a, b, c, w, col, taper = 0.86) {
  // Two overlapping strokes give a subtle taper toward the extremity without seams.
  return `<path d="M${P(a)}L${P(b)}L${P(c)}" fill="none" stroke="${col}" stroke-width="${n(w * 2 * taper)}" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<path d="M${P(a)}L${P(lerpV(b, c, 0.35))}" fill="none" stroke="${col}" stroke-width="${n(w * 2)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** Hand shapes oriented along the forearm - no more circles. */
function handShape(at, from, shape, W, col) {
  const d = norm(sub(at, from));
  const ang = Math.atan2(d.y, d.x) / DEG;
  const L = W * 1.35, T = W * 1.02;
  let g;
  switch (shape) {
    case 'open':  // flat palm with fingers together + thumb
      g = `<path d="M${n(-W * 0.3)} ${n(-T * 0.9)}L${n(L * 1.25)} ${n(-T * 0.7)}Q${n(L * 1.55)} 0 ${n(L * 1.25)} ${n(T * 0.55)}L${n(-W * 0.3)} ${n(T * 0.85)}Z" fill="${col}"/>
        <path d="M${n(W * 0.2)} ${n(-T * 0.7)}L${n(W * 0.9)} ${n(-T * 1.55)}" stroke="${col}" stroke-width="${n(W * 0.62)}" stroke-linecap="round"/>`;
      break;
    case 'peace':
      g = `<rect x="${n(-W * 0.3)}" y="${n(-T)}" width="${n(L)}" height="${n(T * 2)}" rx="${n(T * 0.7)}" fill="${col}"/>
        <path d="M${n(L * 0.5)} ${n(-T * 0.5)}L${n(L * 1.7)} ${n(-T * 1.3)}M${n(L * 0.5)} ${n(T * 0.1)}L${n(L * 1.75)} ${n(-T * 0.2)}" stroke="${col}" stroke-width="${n(W * 0.55)}" stroke-linecap="round"/>`;
      break;
    default:      // fist: squared knuckles, thumb wrapped
      g = `<path d="M${n(-W * 0.35)} ${n(-T)}L${n(L * 0.95)} ${n(-T * 1.05)}Q${n(L * 1.18)} ${n(-T * 0.95)} ${n(L * 1.18)} ${n(-T * 0.5)}L${n(L * 1.18)} ${n(T * 0.6)}Q${n(L * 1.15)} ${n(T)} ${n(L * 0.8)} ${n(T)}L${n(-W * 0.35)} ${n(T * 0.95)}Z" fill="${col}"/>
        <path d="M${n(L * 0.45)} ${n(-T * 0.25)}L${n(L * 0.9)} ${n(T * 0.15)}" stroke="#000" stroke-opacity=".22" stroke-width="${n(W * 0.18)}" stroke-linecap="round"/>`;
  }
  return `<g transform="translate(${P(at)}) rotate(${n(ang)})">${g}</g>`;
}

/** Boot: flat on the ground when planted, pointed with the shin when airborne. */
function footShape(ankle, knee, W, col, planted) {
  const shin = norm(sub(ankle, knee));
  let d = norm(v(-shin.y, shin.x)); if (d.x < 0) d = mul(d, -1);
  if (planted) d = v(1, 0);
  const ang = Math.atan2(d.y, d.x) / DEG;
  const L = W * 2.5, H = W * 1.05;
  return `<g transform="translate(${P(ankle)}) rotate(${n(ang)})"><path d="M${n(-W * 0.8)} ${n(-H * 0.9)}L${n(L * 0.55)} ${n(-H * 0.7)}Q${n(L)} ${n(-H * 0.3)} ${n(L)} ${n(H * 0.55)}L${n(-W * 0.85)} ${n(H * 0.7)}Z" fill="${col}"/></g>`;
}

/**
 * Draw one stick fighter in actor-local space.
 *
 * @param {object} ctx { st: style, sk, J, prevJ, pose, vel, t, face, glow }
 *   st = { color, accent, eyes:'glow'|'angry'|'single'|'none', eyeColor, glowEyes,
 *          coat, scarf, headband, hood, cape, belt, bandages, glasses, oneArm,
 *          weapon:'katana'|'cleaver', twoHand, ghost }
 */
export function drawStick(ctx) {
  const { st, sk, J, prevJ, pose, vel, t, face = {} } = ctx;
  const W = sk.limbW;
  const body = st.color;
  const back = shade(body, 1.3);
  const c = css(body), cb = css(back);
  const hc = headCentre(J, sk);
  const out = [];
  const planted = (ankle) => ankle.y > GROUND - sk.ankleH - 3;

  // Motion smears behind fast hands/feet (drawn as a tapered streak).
  const smear = (cur, prev, col) => {
    if (!prevJ) return '';
    const d = len(sub(cur, prev));
    if (d < 30) return '';
    return `<path d="${capsule(prev, cur, W * 0.15, W * 0.95)}" fill="${col}" opacity="${n(Math.min(0.45, d / 280))}"/>`;
  };

  // --- behind the body
  if (st.cape) out.push(`<path d="${cloth(add(J.neck, v(-4, 6)), 230 * sk.s, vel, t, 0.1, { w0: 26, w1: 52, droop: 1 })}" fill="${css(st.cape)}"/>`);
  if (st.coat) {
    const waist = lerpV(J.pelvis, J.neck, 0.15);
    const Lc = (st.coatLong ? 250 : 150) * sk.s, wk = st.coatLong ? 1.35 : 1;
    out.push(`<path d="${cloth(add(waist, v(-10, -4)), Lc, vel, t, 0.3, { w0: 22 * wk, w1: 40 * wk, droop: 1.1 })}" fill="${css(shade(st.coat, 1.3))}"/>`);
    ctx._coatFront = `<path d="${cloth(add(waist, v(10, 0)), Lc * 0.95, vel, t, 0.62, { w0: 18 * wk, w1: 32 * wk, droop: 1.15 })}" fill="${css(st.coat)}"/>`
      + (st.coatLong ? `<path d="${cloth(add(waist, v(10, 0)), Lc * 0.95, vel, t, 0.62, { w0: 3, w1: 3, droop: 1.15 })}" fill="${css(tint(st.coat, 1.6))}" opacity=".5"/>` : '');
  }
  if (st.scarf) {
    const a = add(J.neck, v(0, 4));
    out.push(`<path d="${cloth(a, 170 * sk.s, vel, t, 0.5, { w0: 9, w1: 5, droop: 0.25 })}" fill="${css(st.scarf)}"/>`);
    out.push(`<path d="${cloth(add(a, v(0, 6)), 120 * sk.s, vel, t, 0.85, { w0: 8, w1: 4, droop: 0.35 })}" fill="${css(shade(st.scarf, 1.2))}"/>`);
  }
  if (st.hood) out.push(`<circle cx="${n(hc.x - sk.headR * 0.25)}" cy="${n(hc.y + sk.headR * 0.1)}" r="${n(sk.headR * 1.12)}" fill="${css(st.hood)}"/>`);

  const armB = !st.oneArm || st.oneArm === 'F';
  const armF = !st.oneArm || st.oneArm === 'B';

  // Back leg + back arm (darker = depth).
  out.push(smear(J.ankleB, prevJ?.ankleB ?? J.ankleB, cb));
  out.push(limbPath(J.hipB, J.kneeB, J.ankleB, W, cb));
  if (st.pants) {
    out.push(limbPath(J.hipB, J.kneeB, lerpV(J.kneeB, J.ankleB, 0.85), W * 1.14, css(shade(st.pants, 1.25)), 0.95));
    if (st.cuffs) out.push(`<path d="M${P(lerpV(J.kneeB, J.ankleB, 0.74))}L${P(lerpV(J.kneeB, J.ankleB, 0.86))}" stroke="${css(st.pants)}" stroke-width="${n(W * 2.4)}"/>`);
  }
  out.push(footShape(J.ankleB, J.kneeB, W * (st.boots ? 1.15 : 1), st.boots ? css(shade(st.boots, 1.2)) : cb, planted(J.ankleB)));
  if (armB) {
    out.push(smear(J.handB, prevJ?.handB ?? J.handB, cb));
    out.push(limbPath(J.shB, J.elbowB, J.handB, W * (st.coat ? 0.98 : 0.92), st.coat ? css(shade(st.coat, 1.35)) : cb));
    out.push(handShape(J.handB, J.elbowB, pose.handB, W * 0.92, st.gloves ? css(shade(st.gloves, 1.2)) : css(shade(body, 1.12))));
  }

  // Torso: curved spine (line of action) with real shoulder mass.
  const sdir = norm(sub(J.neck, J.pelvis)), sn = v(-sdir.y, sdir.x);
  const bendPx = Math.max(-30, Math.min(30, (J.bend ?? 0) * 0.9)) * sk.s;
  const spineC = add(lerpV(J.pelvis, J.neck, 0.5), mul(sn, bendPx * 2));
  const spine = `M${P(J.pelvis)}Q${P(spineC)} ${P(J.neck)}`;
  const chestPt = add(lerpV(J.pelvis, J.neck, 0.72), mul(sn, bendPx * 0.8));
  out.push(`<path d="${spine}" fill="none" stroke="${c}" stroke-width="${n(W * 2.5)}" stroke-linecap="round"/>`);
  out.push(`<path d="M${P(add(chestPt, mul(sdir, -W * 0.9)))}L${P(lerpV(chestPt, J.neck, 0.7))}" fill="none" stroke="${c}" stroke-width="${n(W * 3.3)}" stroke-linecap="round"/>`);
  out.push(`<path d="M${P(J.shB)}L${P(J.shF)}" fill="none" stroke="${c}" stroke-width="${n(W * 2.3)}" stroke-linecap="round"/>`);
  out.push(`<path d="M${P(J.neck)}L${P(lerpV(J.neck, hc, 0.5))}" fill="none" stroke="${c}" stroke-width="${n(W * 1.5)}" stroke-linecap="round"/>`);
  const spineAt = (u) => { const q = 1 - u; return v(q * q * J.pelvis.x + 2 * q * u * spineC.x + u * u * J.neck.x, q * q * J.pelvis.y + 2 * q * u * spineC.y + u * u * J.neck.y); };
  if (st.coat) out.push(`<path d="${spine}" fill="none" stroke="${css(st.coat)}" stroke-width="${n(W * 3.1)}" stroke-linecap="round"/><path d="M${P(J.shB)}L${P(J.shF)}" fill="none" stroke="${css(st.coat)}" stroke-width="${n(W * 2.6)}" stroke-linecap="round"/>`);
  if (st.shirt) {
    const sw = st.coat ? 1.5 : 2.3;
    out.push(`<path d="M${P(spineAt(0.16))}L${P(spineAt(0.6))}L${P(spineAt(0.95))}" fill="none" stroke="${css(st.shirt)}" stroke-width="${n(W * sw)}" stroke-linecap="round" stroke-linejoin="round"/>`);
    out.push(`<path d="M${P(spineAt(0.62))}L${P(spineAt(0.9))}" stroke="${css(shade(st.shirt, 1.18))}" stroke-width="2.5" stroke-linecap="round"/>`);
    if (st.collar) out.push(`<path d="M${P(J.neck)}L${P(lerpV(J.neck, hc, 0.42))}" fill="none" stroke="${css(st.shirt)}" stroke-width="${n(W * 1.9)}" stroke-linecap="round"/><path d="M${P(lerpV(J.neck, hc, 0.1))}L${P(lerpV(J.neck, hc, 0.35))}" stroke="${css(shade(st.shirt, 1.2))}" stroke-width="2"/>`);
  }
  if (st.coat && st.lapels) {
    const l0 = spineAt(0.97), l1 = spineAt(0.55);
    out.push(`<path d="M${P(add(l0, mul(sn, -W * 1.4)))}L${P(add(l0, mul(sn, -W * 2.2)))}L${P(add(lerpV(l0, l1, 0.4), mul(sn, -W * 1.2)))}Z" fill="${css(tint(st.coat, 1.35))}"/>`);
    out.push(`<path d="M${P(add(l0, mul(sn, W * 1.3)))}L${P(add(l0, mul(sn, W * 2.1)))}L${P(add(lerpV(l0, l1, 0.45), mul(sn, W * 1.1)))}Z" fill="${css(tint(st.coat, 1.35))}"/>`);
  }
  if (st.belt) {
    out.push(`<path d="M${P(spineAt(0.06))}L${P(spineAt(0.14))}" fill="none" stroke="${css(st.belt)}" stroke-width="${n(W * 2.7)}"/>`);
    const bk = add(spineAt(0.1), mul(sn, W * 0.6));
    out.push(`<rect x="${n(bk.x - 7)}" y="${n(bk.y - 7)}" width="14" height="14" rx="2" fill="none" stroke="${css(st.buckle ?? hsl(0, 0, 62))}" stroke-width="3"/>`);
  }

  // Front leg.
  out.push(smear(J.ankleF, prevJ?.ankleF ?? J.ankleF, c));
  out.push(limbPath(J.hipF, J.kneeF, J.ankleF, W, c));
  if (st.pants) {
    out.push(limbPath(J.hipF, J.kneeF, lerpV(J.kneeF, J.ankleF, 0.85), W * 1.14, css(st.pants), 0.95));
    if (st.cuffs) out.push(`<path d="M${P(lerpV(J.kneeF, J.ankleF, 0.74))}L${P(lerpV(J.kneeF, J.ankleF, 0.86))}" stroke="${css(tint(st.pants, 1.25))}" stroke-width="${n(W * 2.4)}"/>`);
  }
  out.push(footShape(J.ankleF, J.kneeF, W * (st.boots ? 1.15 : 1), st.boots ? css(st.boots) : st.pants ? css(shade(st.pants, 1.2)) : c, planted(J.ankleF)));
  if (st.bandages) {
    for (const u of [0.5, 0.66, 0.82]) {
      out.push(`<path d="M${P(lerpV(J.kneeF, J.ankleF, u))}L${P(lerpV(J.kneeF, J.ankleF, u + 0.06))}" stroke="${css(st.bandages)}" stroke-width="${n(W * 2.05)}"/>`);
    }
  }
  if (ctx._coatFront) out.push(ctx._coatFront);

  // Head.
  out.push(`<circle cx="${n(hc.x)}" cy="${n(hc.y)}" r="${n(sk.headR)}" fill="${c}"/>`);
  out.push(`<path d="M${n(hc.x - sk.headR * 0.2)} ${n(hc.y - sk.headR * 0.95)}A${n(sk.headR)} ${n(sk.headR)} 0 0 1 ${n(hc.x + sk.headR * 0.95)} ${n(hc.y + sk.headR * 0.1)}" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="${n(sk.headR * 0.12)}" stroke-linecap="round"/>`);
  if (st.hair) {
    const R = sk.headR, spikes = st.hairStyle === 'messy' ? 9 : 5;
    if (st.hairStyle === 'swept') {
      const sw = Math.sin(((t ?? 0) * 2) * Math.PI * 2) * R * 0.05;
      out.push(`<path d="M${n(hc.x + R * 0.75)} ${n(hc.y - R * 0.55)}Q${n(hc.x + R * 0.2)} ${n(hc.y - R * 1.35)} ${n(hc.x - R * 0.7)} ${n(hc.y - R * 0.95)}Q${n(hc.x - R * 1.5 + sw)} ${n(hc.y - R * 0.5)} ${n(hc.x - R * 1.45 + sw)} ${n(hc.y + R * 0.45)}L${n(hc.x - R * 1.05)} ${n(hc.y + R * 0.15)}L${n(hc.x - R * 1.2 + sw)} ${n(hc.y + R * 0.75)}L${n(hc.x - R * 0.75)} ${n(hc.y + R * 0.3)}Q${n(hc.x - R * 0.35)} ${n(hc.y - R * 0.45)} ${n(hc.x + R * 0.1)} ${n(hc.y - R * 0.5)}L${n(hc.x + R * 0.95)} ${n(hc.y - R * 0.05)}Z" fill="${css(st.hair)}"/>`);
    } else {
    const pts = [];
    for (let i = 0; i <= spikes; i++) {
      const a0 = Math.PI * (1.05 + (i / spikes) * 0.95);
      const out0 = i % 2 ? 1.08 : 1.34 + ((i * 37) % 7) * 0.03;
      const sway = Math.sin(((t ?? 0) * 2 + i * 0.3) * Math.PI * 2) * 0.03;
      pts.push(`${n(hc.x + Math.cos(a0 + sway) * R * out0)},${n(hc.y + Math.sin(a0 + sway) * R * out0)}`);
    }
    pts.push(`${n(hc.x + R * 0.55)},${n(hc.y - R * 0.35)}`, `${n(hc.x + R * 0.15)},${n(hc.y - R * 0.55)}`, `${n(hc.x - R * 0.35)},${n(hc.y - R * 0.2)}`, `${n(hc.x - R * 0.9)},${n(hc.y + R * 0.25)}`);
    out.push(`<polygon points="${pts.join(' ')}" fill="${css(st.hair)}"/>`);
    out.push(`<path d="M${n(hc.x + R * 0.62)} ${n(hc.y - R * 0.55)}L${n(hc.x + R * 0.92)} ${n(hc.y - R * 0.12)}L${n(hc.x + R * 0.52)} ${n(hc.y - R * 0.32)}Z" fill="${css(st.hair)}"/>`);
    }
  }
  if (st.headband) {
    out.push(`<path d="M${n(hc.x - sk.headR * 0.98)} ${n(hc.y - sk.headR * 0.22)}L${n(hc.x + sk.headR * 0.98)} ${n(hc.y - sk.headR * 0.32)}" stroke="${css(st.headband)}" stroke-width="14" stroke-linecap="round"/>`);
    out.push(`<path d="${cloth(v(hc.x - sk.headR * 0.95, hc.y - sk.headR * 0.22), 90 * sk.s, vel, t, 0.2, { w0: 7, w1: 3, droop: 0.1 })}" fill="${css(st.headband)}"/>`);
  }
  if (st.mask) out.push(`<path d="M${n(hc.x - sk.headR * 0.2)} ${n(hc.y + sk.headR * 0.08)}L${n(hc.x + sk.headR * 1.0)} ${n(hc.y + sk.headR * 0.02)}A${n(sk.headR)} ${n(sk.headR)} 0 0 1 ${n(hc.x - sk.headR * 0.2)} ${n(hc.y + sk.headR * 0.98)}Z" fill="${css(st.mask)}"/>`);
  out.push(mouth(st, hc, sk, face));
  out.push(eyes(st, hc, sk, face));
  if (st.glasses) out.push(`<g fill="none" stroke="${css(st.glasses)}" stroke-width="4"><rect x="${n(hc.x + sk.headR * 0.12)}" y="${n(hc.y - sk.headR * 0.28)}" width="${n(sk.headR * 0.38)}" height="${n(sk.headR * 0.3)}" rx="4"/><rect x="${n(hc.x + sk.headR * 0.58)}" y="${n(hc.y - sk.headR * 0.3)}" width="${n(sk.headR * 0.32)}" height="${n(sk.headR * 0.28)}" rx="4"/></g>`);
  if (st.scarf) out.push(`<path d="M${P(add(J.neck, v(-14, 2)))}L${P(add(J.neck, v(16, 0)))}" stroke="${css(st.scarf)}" stroke-width="22" stroke-linecap="round"/>`);

  // Front arm on top.
  if (armF) {
    out.push(smear(J.handF, prevJ?.handF ?? J.handF, c));
    if (st.weaponBehind) out.push(weapon(st, J, pose, ctx.glow ?? 0));
    const sleeve = st.coat ? css(st.coat) : c;
    if (st.coat && !st.shortSleeve) out.push(limbPath(J.shF, J.elbowF, J.handF, W * 1.06, sleeve, 0.92));
    else { out.push(limbPath(J.shF, J.elbowF, J.handF, W, c)); if (st.coat) out.push(`<path d="M${P(J.shF)}L${P(J.elbowF)}" stroke="${sleeve}" stroke-width="${n(W * 2.15)}" stroke-linecap="round"/>`); }
    if (st.bandages) for (const u of [0.55, 0.75]) out.push(`<path d="M${P(lerpV(J.elbowF, J.handF, u))}L${P(lerpV(J.elbowF, J.handF, u + 0.1))}" stroke="${css(st.bandages)}" stroke-width="${n(W * 1.95)}"/>`);
    if (!st.weaponBehind) out.push(weapon(st, J, pose, ctx.glow ?? 0));
    out.push(handShape(J.handF, J.elbowF, pose.handF, W, css(st.gloves ?? body)));
  } else {
    // Empty sleeve where the arm was.
    out.push(`<path d="${cloth(J.shF, 70 * sk.s, vel, t, 0.4, { w0: W * 1.05, w1: W * 0.7, droop: 1.2 })}" fill="${st.coat ? css(st.coat) : cb}"/>`);
  }
  if (st.oneArm === 'F' && st.weapon) {
    // Weapon held in the remaining (back) arm.
    out.push(weapon(st, { ...J, handF: J.handB, elbowF: J.elbowB }, pose, ctx.glow ?? 0));
    out.push(handShape(J.handB, J.elbowB, 'fist', W * 0.92, cb));
  }

  if (st.ghost) return `<g opacity="${n(st.ghost)}">${out.join('')}</g>`;
  return out.join('');
}

/** World-space position of a stick joint (or 'head'), given an actor placement. */
export function stickJoint(J, sk, name) {
  if (name === 'head') return headCentre(J, sk);
  if (name === 'hands') return lerpV(J.handF, J.handB, 0.5);
  if (name === 'chest') return lerpV(J.pelvis, J.neck, 0.7);
  return J[name] ?? J.pelvis;
}

export { GROUND };
