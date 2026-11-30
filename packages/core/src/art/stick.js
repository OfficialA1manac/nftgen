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
    build: 'stick', s, sw: 5 * s, hw: 7 * s, k: 1,
    thigh: 150 * s, shin: 146 * s, ankleH: 14 * s,
    spine: 172 * s, upper: 112 * s, fore: 106 * s,
    headR: 52 * s, limbW: 18 * s,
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
export function drawStick(ctx) {
  const { st, sk, J, prevJ, pose, vel, t, face = {} } = ctx;
  const W = sk.limbW;
  const body = st.color;
  const back = shade(body, 1.35);
  const c = css(body), cb = css(back);
  const hc = headCentre(J, sk);
  const out = [];
  const limb = (a, b, w0, w1, col) => `<path d="${capsule(a, b, w0, w1)}" fill="${col}"/>`;

  // Motion smears behind fast hands/feet.
  const smear = (cur, prev, col, w) => {
    if (!prevJ) return '';
    const d = len(sub(cur, prev));
    if (d < 34) return '';
    return `<path d="${capsule(prev, cur, w * 0.2, w)}" fill="${col}" opacity="${n(Math.min(0.5, d / 260))}"/>`;
  };

  // --- behind the body
  if (st.cape) {
    const a = add(J.neck, v(-4, 6));
    out.push(`<path d="${cloth(a, 230 * sk.s, vel, t, 0.1, { w0: 26, w1: 52, droop: 1 })}" fill="${css(st.cape)}"/>`);
  }
  if (st.coat) {
    const coatC = css(st.coat), coatB = css(shade(st.coat, 1.25));
    const waist = lerpV(J.pelvis, J.neck, 0.15);
    out.push(`<path d="${cloth(add(waist, v(-10, -4)), 150 * sk.s, vel, t, 0.3, { w0: 22, w1: 34, droop: 1.1 })}" fill="${coatB}"/>`);
    ctx._coatFront = `<path d="${cloth(add(waist, v(8, 0)), 140 * sk.s, vel, t, 0.62, { w0: 18, w1: 30, droop: 1.15 })}" fill="${coatC}"/>`;
  }
  if (st.scarf) {
    const a = add(J.neck, v(0, 4));
    out.push(`<path d="${cloth(a, 170 * sk.s, vel, t, 0.5, { w0: 9, w1: 5, droop: 0.25 })}" fill="${css(st.scarf)}"/>`);
    out.push(`<path d="${cloth(add(a, v(0, 6)), 120 * sk.s, vel, t, 0.85, { w0: 8, w1: 4, droop: 0.35 })}" fill="${css(shade(st.scarf, 1.2))}"/>`);
  }
  if (st.hood) out.push(`<circle cx="${n(hc.x - sk.headR * 0.25)}" cy="${n(hc.y + sk.headR * 0.1)}" r="${n(sk.headR * 1.12)}" fill="${css(st.hood)}"/>`);

  // Back arm + leg (darker = depth).
  out.push(smear(J.ankleB, prevJ?.ankleB ?? J.ankleB, cb, W));
  out.push(limb(J.hipB, J.kneeB, W, W * 0.95, cb), limb(J.kneeB, J.ankleB, W * 0.95, W * 0.85, cb));
  out.push(`<ellipse cx="${n(J.ankleB.x + 10)}" cy="${n(J.ankleB.y + 4)}" rx="${n(W * 1.25)}" ry="${n(W * 0.7)}" fill="${cb}"/>`);
  if (!st.oneArm || st.oneArm === 'F') {
    out.push(smear(J.handB, prevJ?.handB ?? J.handB, cb, W));
    out.push(limb(J.shB, J.elbowB, W * 0.92, W * 0.86, cb), limb(J.elbowB, J.handB, W * 0.86, W * 0.8, cb));
    out.push(`<circle cx="${n(J.handB.x)}" cy="${n(J.handB.y)}" r="${n(W * 1.15)}" fill="${cb}"/>`);
  }

  // Torso.
  out.push(limb(J.pelvis, J.neck, W * 1.15, W * 1.2, c));
  if (st.coat) out.push(limb(lerpV(J.pelvis, J.neck, -0.05), lerpV(J.pelvis, J.neck, 0.98), W * 1.45, W * 1.5, css(st.coat)));
  if (st.shirt) out.push(`<path d="${capsule(lerpV(J.pelvis, J.neck, 0.25), lerpV(J.pelvis, J.neck, 0.96), W * 0.5, W * 0.6)}" fill="${css(st.shirt)}"/>`);
  if (st.belt) out.push(`<path d="${capsule(lerpV(J.pelvis, J.neck, 0.08), lerpV(J.pelvis, J.neck, 0.16), W * 1.5, W * 1.5)}" fill="${css(st.belt)}"/>`);

  // Front leg.
  out.push(smear(J.ankleF, prevJ?.ankleF ?? J.ankleF, c, W));
  out.push(limb(J.hipF, J.kneeF, W, W * 0.95, c), limb(J.kneeF, J.ankleF, W * 0.95, W * 0.85, c));
  out.push(`<ellipse cx="${n(J.ankleF.x + 10)}" cy="${n(J.ankleF.y + 4)}" rx="${n(W * 1.25)}" ry="${n(W * 0.7)}" fill="${c}"/>`);
  if (st.pants) {
    out.push(limb(J.hipF, J.kneeF, W * 1.15, W * 1.1, css(st.pants)), limb(J.kneeF, lerpV(J.kneeF, J.ankleF, 0.82), W * 1.1, W * 1.05, css(st.pants)));
  }
  if (st.bandages) {
    for (const u of [0.45, 0.62, 0.79]) {
      const a = lerpV(J.kneeF, J.ankleF, u), b = lerpV(J.kneeF, J.ankleF, u + 0.07);
      out.push(`<path d="${capsule(a, b, W * 1.02, W * 1.02)}" fill="${css(st.bandages)}"/>`);
    }
  }
  if (ctx._coatFront) out.push(ctx._coatFront);

  // Head.
  out.push(`<circle cx="${n(hc.x)}" cy="${n(hc.y)}" r="${n(sk.headR)}" fill="${c}"/>`);
  out.push(`<circle cx="${n(hc.x + sk.headR * 0.28)}" cy="${n(hc.y - sk.headR * 0.32)}" r="${n(sk.headR * 0.42)}" fill="#fff" opacity=".07"/>`);
  if (st.hair) out.push(`<path d="M${n(hc.x - sk.headR * 1.02)} ${n(hc.y + 4)}Q${n(hc.x - sk.headR * 1.2)} ${n(hc.y - sk.headR * 1.3)} ${n(hc.x + sk.headR * 0.2)} ${n(hc.y - sk.headR * 1.08)}L${n(hc.x - sk.headR * 0.1)} ${n(hc.y - sk.headR * 0.72)}L${n(hc.x + sk.headR * 0.62)} ${n(hc.y - sk.headR * 0.95)}Q${n(hc.x + sk.headR * 0.2)} ${n(hc.y - sk.headR * 0.4)} ${n(hc.x - sk.headR * 0.4)} ${n(hc.y - sk.headR * 0.5)}Z" fill="${css(st.hair)}"/>`);
  if (st.headband) {
    out.push(`<path d="${capsule(v(hc.x - sk.headR * 0.98, hc.y - sk.headR * 0.22), v(hc.x + sk.headR * 0.98, hc.y - sk.headR * 0.32), 7, 7)}" fill="${css(st.headband)}"/>`);
    out.push(`<path d="${cloth(v(hc.x - sk.headR * 0.95, hc.y - sk.headR * 0.22), 90 * sk.s, vel, t, 0.2, { w0: 7, w1: 3, droop: 0.1 })}" fill="${css(st.headband)}"/>`);
  }
  if (st.mask) out.push(`<path d="M${n(hc.x - sk.headR * 0.2)} ${n(hc.y + sk.headR * 0.08)}L${n(hc.x + sk.headR * 1.0)} ${n(hc.y + sk.headR * 0.02)}A${n(sk.headR)} ${n(sk.headR)} 0 0 1 ${n(hc.x - sk.headR * 0.2)} ${n(hc.y + sk.headR * 0.98)}Z" fill="${css(st.mask)}"/>`);
  out.push(mouth(st, hc, sk, face));
  out.push(eyes(st, hc, sk, face));
  if (st.glasses) out.push(`<g fill="none" stroke="${css(st.glasses)}" stroke-width="4"><rect x="${n(hc.x + sk.headR * 0.12)}" y="${n(hc.y - sk.headR * 0.28)}" width="${n(sk.headR * 0.38)}" height="${n(sk.headR * 0.3)}" rx="4"/><rect x="${n(hc.x + sk.headR * 0.58)}" y="${n(hc.y - sk.headR * 0.3)}" width="${n(sk.headR * 0.32)}" height="${n(sk.headR * 0.28)}" rx="4"/></g>`);
  if (st.scarf) out.push(`<path d="${capsule(add(J.neck, v(-14, 2)), add(J.neck, v(16, 0)), 11, 11)}" fill="${css(st.scarf)}"/>`);

  // Front arm on top.
  if (!st.oneArm || st.oneArm === 'B') {
    out.push(smear(J.handF, prevJ?.handF ?? J.handF, c, W));
    if (st.weaponBehind) out.push(weapon(st, J, pose, ctx.glow ?? 0));
    const sleeve = st.coat ? css(st.coat) : c;
    out.push(limb(J.shF, J.elbowF, W * 1.0, W * 0.95, sleeve), limb(J.elbowF, J.handF, W * 0.95, W * 0.85, st.coat && !st.shortSleeve ? sleeve : c));
    if (st.bandages) {
      for (const u of [0.5, 0.7]) {
        const a = lerpV(J.elbowF, J.handF, u), b = lerpV(J.elbowF, J.handF, u + 0.1);
        out.push(`<path d="${capsule(a, b, W * 0.98, W * 0.98)}" fill="${css(st.bandages)}"/>`);
      }
    }
    if (!st.weaponBehind) out.push(weapon(st, J, pose, ctx.glow ?? 0));
    out.push(`<circle cx="${n(J.handF.x)}" cy="${n(J.handF.y)}" r="${n(W * 1.18)}" fill="${css(st.gloves ?? body)}"/>`);
  } else {
    // Empty sleeve where the arm was.
    const a = J.shF;
    out.push(`<path d="${cloth(a, 70 * sk.s, vel, t, 0.4, { w0: W * 1.05, w1: W * 0.7, droop: 1.2 })}" fill="${st.coat ? css(st.coat) : cb}"/>`);
    out.push(weapon({ ...st, weapon: null }, J, pose, 0));
  }
  if (st.oneArm === 'F' && st.weapon) {
    // Weapon held in the remaining (back) arm.
    const swapJ = { ...J, handF: J.handB, elbowF: J.elbowB };
    out.push(weapon(st, swapJ, pose, ctx.glow ?? 0));
    out.push(`<circle cx="${n(J.handB.x)}" cy="${n(J.handB.y)}" r="${n(W * 1.15)}" fill="${cb}"/>`);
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
