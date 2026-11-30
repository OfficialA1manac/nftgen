// Action effects: impacts, trails, beams, shockwaves, dust, auras.
//
// Every effect is a pure function of the loop phase, positioned from the rig's
// joints (sampled at the current and earlier phases for trails), so effects are
// always glued to the limb that causes them.

import { n } from './geometry.js';
import { css, tint, hsl } from '../util/color.js';
import { GROUND } from './rig.js';

const TAU = Math.PI * 2;
const P = (pt) => `${n(pt.x)} ${n(pt.y)}`;

/** Deterministic hash -> [0,1). */
function rnd(seed, i) {
  let x = (seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** Local progress of a timed event (0..1) or null when inactive. Wraps the loop. */
export function window(t, ev) {
  const from = ev.at ?? ev.from;
  const to = ev.at != null ? ev.at + (ev.dur ?? 0.1) : ev.to;
  let d = t - from;
  if (d < 0 && to > 1) d += 1;
  if (d < 0 || from + d > to) return null;
  return d / Math.max(1e-6, to - from);
}

export function fxDefs(p, uid) {
  const a = p.aura;
  return `<radialGradient id="fx-orb-${uid}" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${css(tint(a.core, 1.3))}"/>
      <stop offset=".7" stop-color="${css(a.core)}" stop-opacity=".7"/><stop offset="1" stop-color="${css(a.halo)}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="fx-beam-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${css(a.halo)}" stop-opacity="0"/><stop offset=".22" stop-color="${css(a.core)}" stop-opacity=".9"/>
      <stop offset=".5" stop-color="#fff"/><stop offset=".78" stop-color="${css(a.core)}" stop-opacity=".9"/>
      <stop offset="1" stop-color="${css(a.halo)}" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="fx-pillar-${uid}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${css(a.core)}" stop-opacity="0"/><stop offset=".35" stop-color="${css(a.core)}" stop-opacity=".55"/>
      <stop offset=".5" stop-color="#fff" stop-opacity=".9"/><stop offset=".65" stop-color="${css(a.core)}" stop-opacity=".55"/>
      <stop offset="1" stop-color="${css(a.core)}" stop-opacity="0"/>
    </linearGradient>
    <filter id="fx-blur-${uid}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>`;
}

function star(c, r, inner, points, rot) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 ? inner : r;
    const a = rot + (i / (points * 2)) * TAU;
    pts.push(`${n(c.x + Math.cos(a) * rr)},${n(c.y + Math.sin(a) * rr)}`);
  }
  return `<polygon points="${pts.join(' ')}"/>`;
}

function impact(p, c, u, size, seed) {
  const s = size * (0.55 + 0.75 * Math.pow(u, 0.5));
  const o = 1 - Math.pow(u, 1.6);
  const out = [];
  out.push(`<g fill="${css(p.aura.core)}" opacity="${n(o * 0.9)}">${star(c, 92 * s, 30 * s, 8, seed % 7)}</g>`);
  out.push(`<g fill="#fff" opacity="${n(o)}">${star(c, 56 * s, 18 * s, 8, (seed % 7) + 0.2)}</g>`);
  out.push(`<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(40 + 120 * u * size)}" fill="none" stroke="${css(p.aura.spark)}" stroke-width="${n(10 * (1 - u) + 1)}" opacity="${n(o)}"/>`);
  for (let i = 0; i < 10; i++) {
    const a = rnd(seed, i) * TAU;
    const r0 = (30 + 110 * u) * size, r1 = r0 + (40 + 50 * rnd(seed, i + 40)) * size * (1 - u * 0.5);
    out.push(`<path d="M${n(c.x + Math.cos(a) * r0)} ${n(c.y + Math.sin(a) * r0)}L${n(c.x + Math.cos(a) * r1)} ${n(c.y + Math.sin(a) * r1)}" stroke="${i % 2 ? '#fff' : css(p.aura.spark)}" stroke-width="${n(5 * (1 - u) + 1)}" stroke-linecap="round" opacity="${n(o)}"/>`);
  }
  return out.join('');
}

/** Tapered ribbon through a list of points (oldest first). */
function ribbon(pts, w0, w1) {
  if (pts.length < 2) return '';
  const L = [], R = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    const w = w0 + (w1 - w0) * (i / (pts.length - 1));
    L.push({ x: pts[i].x - (dy / l) * w, y: pts[i].y + (dx / l) * w });
    R.push({ x: pts[i].x + (dy / l) * w, y: pts[i].y - (dx / l) * w });
  }
  return `M${L.map(P).join('L')}L${R.reverse().map(P).join('L')}Z`;
}

function speedLines(p, t, u, dir, seed) {
  const o = Math.sin(Math.PI * u);
  const out = [];
  const rad = (dir * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  for (let i = 0; i < 26; i++) {
    const across = rnd(seed, i) * 1000;
    const along = ((rnd(seed, i + 99) + t * 6) % 1) * 1600 - 300;
    const L = 120 + rnd(seed, i + 7) * 260;
    // Lines run opposite the motion direction.
    const x0 = cos ? 1000 - along : across, y0 = cos ? across : 1000 - along;
    const x1 = x0 - cos * -L, y1 = y0 - sin * -L;
    out.push(`<path d="M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}" stroke="${i % 3 ? '#fff' : css(p.aura.core)}" stroke-width="${n(2 + rnd(seed, i + 3) * 5)}" stroke-linecap="round" opacity="${n(o * (0.25 + rnd(seed, i + 5) * 0.45))}"/>`);
  }
  return out.join('');
}

function dust(c, u, seed) {
  const o = 1 - u;
  const out = [];
  for (let i = 0; i < 7; i++) {
    const side = i % 2 ? 1 : -1;
    const dx = side * (18 + i * 16) * (0.3 + u);
    const r = (10 + rnd(seed, i) * 14) * (0.5 + u);
    out.push(`<circle cx="${n(c.x + dx)}" cy="${n(GROUND - r * 0.6 - u * 18 * rnd(seed, i + 3))}" r="${n(r)}" fill="${css(hsl(30, 12, 82))}" opacity="${n(o * 0.7)}"/>`);
  }
  return out.join('');
}

function shockwave(p, x, u, size) {
  const rx = (60 + 420 * u) * size, ry = rx * 0.18;
  const o = 1 - u;
  return `<ellipse cx="${n(x)}" cy="${GROUND + 2}" rx="${n(rx)}" ry="${n(ry)}" fill="none" stroke="${css(p.aura.core)}" stroke-width="${n(16 * o + 2)}" opacity="${n(o * 0.9)}"/>
    <ellipse cx="${n(x)}" cy="${GROUND + 2}" rx="${n(rx * 0.8)}" ry="${n(ry * 0.8)}" fill="none" stroke="#fff" stroke-width="${n(6 * o + 1)}" opacity="${n(o * 0.8)}"/>`;
}

function auraFlames(p, J, t, strength, seed) {
  const cx = J.pelvis.x, top = J.neck.y - 150, bottom = Math.max(J.ankleF.y, J.ankleB.y) + 10;
  const cy = (top + bottom) / 2, h = (bottom - top) / 2;
  const out = [`<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(170 * strength)}" ry="${n(h * 1.1)}" fill="${css(p.aura.halo)}" opacity="${n(0.32 * Math.min(1, strength))}" filter="url(#fx-blur-${p.uid})"/>`];
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    const ph = (t * 3 + rnd(seed, i)) % 1;
    const y0 = bottom - (i / 14) * h * 2;
    const x0 = cx + side * (70 + 50 * Math.sin(i)) * strength;
    const tipY = y0 - (80 + 120 * ph) * strength;
    const tipX = x0 + side * 20 * Math.sin(ph * TAU);
    out.push(`<path d="M${n(x0 - side * 26)} ${n(y0)}Q${n(x0 + side * 30)} ${n((y0 + tipY) / 2)} ${n(tipX)} ${n(tipY)}Q${n(x0 - side * 6)} ${n((y0 + tipY) / 2)} ${n(x0 - side * 26)} ${n(y0)}Z" fill="${i % 3 ? css(p.aura.core) : '#ffffff'}" opacity="${n((1 - ph) * 0.55 * Math.min(1, strength))}"/>`);
  }
  return out.join('');
}

function rocks(p, J, t, u, seed) {
  const out = [];
  const lift = Math.sin(Math.PI * u);
  for (let i = 0; i < 9; i++) {
    const x = J.pelvis.x + (rnd(seed, i) - 0.5) * 520;
    const y = GROUND - 10 - lift * (60 + rnd(seed, i + 9) * 260) - Math.sin((t * 2 + rnd(seed, i + 2)) * TAU) * 10;
    const r = 8 + rnd(seed, i + 4) * 14;
    const rot = t * 360 * (rnd(seed, i + 6) - 0.5);
    out.push(`<polygon points="${n(-r)},${n(-r * 0.4)} ${n(-r * 0.2)},${n(-r)} ${n(r)},${n(-r * 0.5)} ${n(r * 0.7)},${n(r * 0.7)} ${n(-r * 0.6)},${n(r * 0.8)}" transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)})" fill="${css(hsl(28, 14, 34))}" stroke="${css(hsl(28, 20, 16))}" stroke-width="2"/>`);
  }
  return out.join('');
}

function bolts(p, J, t, u, seed) {
  const frame = Math.floor(t * 40);
  if (frame % 3 === 2) return '';
  const out = [];
  for (let b = 0; b < 3; b++) {
    const s = seed + frame * 13 + b * 101;
    let x = J.pelvis.x + (rnd(s, 0) - 0.5) * 300, y = J.neck.y - 200 - rnd(s, 1) * 80;
    const pts = [[x, y]];
    for (let i = 0; i < 6; i++) { x += (rnd(s, i + 2) - 0.5) * 70; y += 40 + rnd(s, i + 9) * 30; pts.push([x, y]); }
    const d = `M${pts.map(([a, c]) => `${n(a)} ${n(c)}`).join('L')}`;
    out.push(`<path d="${d}" fill="none" stroke="${css(p.aura.core)}" stroke-width="9" opacity=".45" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>`);
  }
  return out.join('');
}

function sparkle(p, c, t, seed) {
  const out = [];
  for (let i = 0; i < 5; i++) {
    const ph = (t * 4 + rnd(seed, i)) % 1;
    const a = rnd(seed, i + 5) * TAU;
    const r = 20 + 50 * rnd(seed, i + 8);
    const at = { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r };
    const s = 12 * Math.sin(Math.PI * ph);
    out.push(`<g fill="${i % 2 ? '#fff' : css(p.aura.spark)}">${star(at, s, s * 0.25, 4, 0)}</g>`);
  }
  return out.join('');
}

function sigil(p, J, t, u) {
  const o = Math.sin(Math.PI * u);
  const cx = J.pelvis.x, cy = GROUND + 4;
  const rot = t * 120;
  const marks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * TAU;
    return `<rect x="${n(Math.cos(a) * 200 - 6)}" y="${n(Math.sin(a) * 200 - 6)}" width="12" height="12" transform="rotate(45 ${n(Math.cos(a) * 200)} ${n(Math.sin(a) * 200)})"/>`;
  }).join('');
  return `<g transform="translate(${n(cx)} ${n(cy)}) scale(1 0.24)" opacity="${n(o * 0.9)}">
      <g transform="rotate(${n(rot)})" fill="${css(p.aura.core)}" stroke="${css(p.aura.core)}">
        <circle r="230" fill="none" stroke-width="6"/><circle r="170" fill="none" stroke-width="3" stroke-dasharray="20 12"/>${marks}
        <polygon points="0,-170 147,85 -147,85" fill="none" stroke-width="4"/><polygon points="0,170 147,-85 -147,-85" fill="none" stroke-width="4"/>
      </g>
    </g>`;
}

/**
 * Render effects for one frame.
 * @param {object} c { p, action, t, seed, J, jointAt(name, t), uid }
 * @returns {{ back: string, front: string, top: string, shake: {x,y}, auraBoost: number }}
 */
export function renderFx({ p, action, t, seed, J, jointAt }) {
  const back = [], front = [], top = [];
  let sx = 0, sy = 0, auraBoost = 0;
  (action.fx ?? []).forEach((ev, idx) => {
    const u = window(t, ev);
    if (u == null) return;
    const es = seed + idx * 977;
    switch (ev.type) {
      case 'impact': front.push(impact(p, jointAt(ev.joint, ev.at), u, ev.size ?? 1, es)); break;
      case 'shake': {
        const a = (ev.amp ?? 8) * Math.pow(1 - u, 1.5);
        sx += Math.sin(u * 47 + es) * a; sy += Math.cos(u * 61 + es) * a * 0.6;
        break;
      }
      case 'flash': top.push(`<rect width="1000" height="1000" fill="#fff" opacity="${n(0.55 * (1 - u))}"/>`); break;
      case 'speed': back.push(speedLines(p, t, u, ev.dir ?? 0, es)); break;
      case 'dust': front.push(dust(jointAt(ev.joint, ev.at), u, es)); break;
      case 'shockwave': back.push(shockwave(p, J.pelvis.x, u, ev.size ?? 1)); break;
      case 'rocks': back.push(rocks(p, J, t, u, es)); break;
      case 'bolts': front.push(bolts(p, J, t, u, es)); break;
      case 'sigil': back.push(sigil(p, J, t, u)); break;
      case 'aura': {
        const peak = ev.peak ?? 0.5;
        const g = u < (peak - ev.from) / (ev.to - ev.from) ? u / ((peak - ev.from) / (ev.to - ev.from)) : 1 - (u - (peak - ev.from) / (ev.to - ev.from)) * 0.6;
        auraBoost = Math.max(auraBoost, g);
        back.push(auraFlames(p, J, t, (ev.size ?? 1) * (0.4 + 0.6 * g), es));
        break;
      }
      case 'charge': {
        const c = jointAt('chest', t);
        const out = [`<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(40 + 120 * u)}" fill="url(#fx-orb-${p.uid})" opacity="${n(0.25 + 0.35 * u)}"/>`];
        for (let i = 0; i < 12; i++) {
          const a = rnd(es, i) * TAU, ph = (t * 3 + rnd(es, i + 20)) % 1;
          const r = 260 * (1 - ph);
          out.push(`<circle cx="${n(c.x + Math.cos(a) * r)}" cy="${n(c.y + Math.sin(a) * r)}" r="${n(3 + 5 * ph)}" fill="${css(p.aura.spark)}" opacity="${n(ph)}"/>`);
        }
        front.push(out.join(''));
        break;
      }
      case 'orb': {
        const c = jointAt('hands', t);
        const r = 14 + 70 * Math.pow(u, 0.7);
        const crackle = Array.from({ length: 6 }, (_, i) => {
          const a = rnd(es + Math.floor(t * 30), i) * TAU;
          return `<path d="M${n(c.x)} ${n(c.y)}L${n(c.x + Math.cos(a) * r * 1.5)} ${n(c.y + Math.sin(a) * r * 1.5)}" stroke="#fff" stroke-width="2.5" opacity=".8"/>`;
        }).join('');
        front.push(`<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r * 1.8)}" fill="url(#fx-orb-${p.uid})" opacity=".55"/>
          <circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r)}" fill="url(#fx-orb-${p.uid})"/>${crackle}`);
        break;
      }
      case 'beam': {
        const c = jointAt('hands', t);
        const env = u < 0.12 ? u / 0.12 : u > 0.75 ? (1 - u) / 0.25 : 1;
        const w = 130 * env + Math.sin(t * TAU * 12) * 8 * env;
        const x1 = 1100;
        const wob = (i) => Math.sin(t * TAU * 9 + i) * 10 * env;
        front.push(`<g opacity="${n(Math.min(1, env * 1.4))}">
          <path d="M${n(c.x)} ${n(c.y - w * 0.4)}C${n(c.x + 200)} ${n(c.y - w / 2 + wob(1))} ${n(x1 - 200)} ${n(c.y - w / 2 + wob(2))} ${x1} ${n(c.y - w / 2)}L${x1} ${n(c.y + w / 2)}C${n(x1 - 200)} ${n(c.y + w / 2 + wob(3))} ${n(c.x + 200)} ${n(c.y + w / 2 + wob(4))} ${n(c.x)} ${n(c.y + w * 0.4)}Z" fill="url(#fx-beam-${p.uid})"/>
          <circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(w * 0.75)}" fill="url(#fx-orb-${p.uid})"/>
        </g>`);
        back.push(speedLines(p, t, 0.5 * env, 0, es));
        break;
      }
      case 'flame': case 'arc': case 'slash': {
        const joint = ev.type === 'slash' ? 'tip' : ev.joint;
        const pts = [];
        const span = ev.type === 'slash' ? 0.14 : 0.1;
        const steps = 10;
        for (let i = 0; i <= steps; i++) {
          const tt = Math.max(ev.from, t - span + (span * i) / steps);
          pts.push(jointAt(joint, tt));
        }
        const o = Math.sin(Math.PI * Math.min(1, u * 1.2));
        if (ev.type === 'slash') {
          front.push(`<path d="${ribbon(pts, 1, 34)}" fill="${css(p.aura.core)}" opacity="${n(o * 0.6)}"/><path d="${ribbon(pts, 0.5, 14)}" fill="#fff" opacity="${n(o)}"/>`);
        } else if (ev.type === 'flame') {
          front.push(`<path d="${ribbon(pts, 4, 40)}" fill="${css(p.aura.halo)}" opacity="${n(o * 0.7)}"/><path d="${ribbon(pts, 2, 22)}" fill="${css(p.aura.core)}" opacity="${n(o)}"/><path d="${ribbon(pts, 1, 9)}" fill="#fff" opacity="${n(o)}"/>`);
        } else {
          front.push(`<path d="${ribbon(pts, 1, ev.width ?? 24)}" fill="${css(p.aura.core)}" opacity="${n(o * 0.55)}"/><path d="${ribbon(pts, 0.5, (ev.width ?? 24) * 0.35)}" fill="#fff" opacity="${n(o * 0.9)}"/>`);
        }
        break;
      }
      case 'sparkle': front.push(sparkle(p, jointAt(ev.joint, t), t, es)); break;
      case 'pillar': {
        const env = Math.sin(Math.PI * u);
        const w = 260 * env;
        back.push(`<rect x="${n(J.pelvis.x - w / 2)}" y="-20" width="${n(w)}" height="${GROUND + 20}" fill="url(#fx-pillar-${p.uid})" opacity="${n(env)}"/>`);
        break;
      }
      default: break;
    }
  });
  return { back: back.join(''), front: front.join(''), top: top.join(''), shake: { x: sx, y: sy }, auraBoost };
}
