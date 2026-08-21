// Backgrounds, aura, particles, companions and frames.
//
// Every function takes `t` (0..1 loop phase). For still renders t is 0 and the
// motion terms collapse to their resting values, so the same code draws both.

import { W, H, CX, FACE, M, L, C, Q, blob, n } from './geometry.js';
import { css, shade, tint, hsl, rotate } from '../util/color.js';
import { Rng } from '../util/rng.js';

const TAU = Math.PI * 2;

/** Deterministic scatter used by every particle system. */
function scatter(seed, count) {
  const rng = new Rng(seed);
  return Array.from({ length: count }, () => ({
    x: rng.float(0, W),
    y: rng.float(0, H),
    r: rng.float(0.3, 1),
    p: rng.float(0, 1),
    s: rng.float(0.4, 1.6),
  }));
}

export function backgroundDefs(p, uid, traits) {
  const bg = traits.background?.id ?? 'neon-alley';
  const a = p.aura;
  const sky = SKY[bg] ?? SKY['neon-alley'];
  const [c0, c1, c2] = sky(p);
  return `
    <linearGradient id="bg-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${css(c0)}"/>
      <stop offset=".55" stop-color="${css(c1)}"/>
      <stop offset="1" stop-color="${css(c2)}"/>
    </linearGradient>
    <radialGradient id="glow-${uid}" cx=".5" cy=".42" r=".62">
      <stop offset="0" stop-color="${css(a.core)}" stop-opacity=".85"/>
      <stop offset=".55" stop-color="${css(a.halo)}" stop-opacity=".35"/>
      <stop offset="1" stop-color="${css(a.halo)}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vig-${uid}" cx=".5" cy=".46" r=".78">
      <stop offset=".55" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity=".42"/>
    </radialGradient>`;
}

/** Three-stop sky ramp per scene. */
const SKY = {
  'neon-alley':     (p) => [hsl(258, 62, 18), hsl(280, 54, 26), hsl(196, 70, 34)],
  'sakura-court':   (p) => [hsl(206, 72, 78), hsl(330, 62, 84), hsl(38, 74, 88)],
  'moonlit-shrine': (p) => [hsl(232, 64, 20), hsl(224, 56, 32), hsl(190, 44, 46)],
  'skyfall-bridge': (p) => [hsl(200, 84, 62), hsl(210, 70, 78), hsl(40, 86, 84)],
  'ember-dusk':     (p) => [hsl(268, 56, 26), hsl(16, 78, 48), hsl(38, 92, 70)],
  'frozen-terrace': (p) => [hsl(202, 58, 74), hsl(190, 48, 86), hsl(214, 40, 94)],
  'deep-static':    (p) => [hsl(174, 72, 14), hsl(168, 66, 24), hsl(150, 60, 36)],
  'void-rift':      (p) => [hsl(276, 62, 10), hsl(288, 68, 20), hsl(300, 72, 32)],
  'gilded-hall':    (p) => [hsl(30, 46, 22), hsl(38, 62, 40), hsl(46, 86, 66)],
  'origin-null':    (p) => [hsl(0, 0, 4), hsl(0, 0, 9), hsl(0, 0, 16)],
};

/** Full background stack for one scene. */
export function background(p, traits, t, seed) {
  const id = traits.background?.id ?? 'neon-alley';
  const uid = p.uid;
  const layers = [`<rect width="${W}" height="${H}" fill="url(#bg-${uid})"/>`];
  layers.push((SCENES[id] ?? SCENES['neon-alley'])(p, t, seed));
  layers.push(`<ellipse cx="${CX}" cy="440" rx="380" ry="400" fill="url(#glow-${uid})" opacity="${n(0.35 + 0.1 * Math.sin(t * TAU))}"/>`);
  return layers.join('');
}

const SCENES = {
  'neon-alley': (p, t, seed) => {
    const out = [];
    // Receding building slabs.
    for (let i = 0; i < 7; i++) {
      const x = (i * 151) % W;
      const w = 90 + (i % 3) * 46;
      const h = 320 + ((i * 97) % 260);
      out.push(`<rect x="${n(x)}" y="${n(H - h)}" width="${n(w)}" height="${n(h)}" fill="${css(hsl(258, 48, 12 + (i % 3) * 4))}" opacity=".9"/>`);
      for (let k = 0; k < 6; k++) {
        const wy = H - h + 30 + k * 46;
        if (wy > H - 40) break;
        const lit = ((i * 7 + k * 13 + Math.floor(t * 4)) % 5) < 3;
        out.push(`<rect x="${n(x + 14)}" y="${n(wy)}" width="${n(w - 28)}" height="16" fill="${lit ? css(hsl(46, 94, 68)) : css(hsl(200, 40, 26))}" opacity="${lit ? 0.9 : 0.5}"/>`);
      }
    }
    // Neon signage.
    const signs = [[110, 300, 150], [800, 250, 120], [250, 520, 96]];
    signs.forEach(([x, y, w2], i) => {
      const c = [hsl(330, 92, 62), hsl(190, 92, 60), hsl(52, 96, 64)][i];
      const flick = 0.65 + 0.35 * Math.sin(t * TAU * (2 + i) + i);
      out.push(`<rect x="${x}" y="${y}" width="${w2}" height="${n(w2 * 0.42)}" rx="8" fill="none" stroke="${css(c)}" stroke-width="7" opacity="${n(flick)}"/>`);
      out.push(`<rect x="${x + 16}" y="${n(y + w2 * 0.14)}" width="${n(w2 - 32)}" height="8" rx="4" fill="${css(c)}" opacity="${n(flick * 0.8)}"/>`);
    });
    out.push(rainStreaks(p, t, seed, 40));
    return out.join('');
  },

  'sakura-court': (p, t, seed) => {
    const out = [];
    out.push(`<circle cx="800" cy="200" r="86" fill="${css(hsl(48, 96, 92))}" opacity=".8"/>`);
    // Branch across the top.
    out.push(`<path d="${M(-20, 120) + C(220, 60, 420, 190, 700, 96) + C(840, 56, 940, 110, 1020, 70)}" fill="none" stroke="${css(hsl(20, 34, 26))}" stroke-width="16" stroke-linecap="round"/>`);
    const rng = new Rng(seed ^ 0x5a);
    for (let i = 0; i < 46; i++) {
      const bx = rng.float(0, W), by = rng.float(40, 260);
      out.push(petal(bx, by, rng.float(10, 20), hsl(336, 78, rng.float(74, 90)), rng.float(0, 360)));
    }
    out.push(`<rect y="${H - 200}" width="${W}" height="200" fill="${css(hsl(150, 34, 52))}" opacity=".55"/>`);
    out.push(fallingPetals(p, t, seed, 26));
    return out.join('');
  },

  'moonlit-shrine': (p, t, seed) => {
    const out = [];
    out.push(`<circle cx="740" cy="180" r="104" fill="${css(hsl(52, 30, 94))}" opacity=".92"/>`);
    out.push(`<circle cx="712" cy="164" r="94" fill="${css(hsl(224, 52, 30))}" opacity=".35"/>`);
    // Torii gate.
    const tx = 190, ty = 300;
    out.push(`<rect x="${tx - 150}" y="${ty}" width="300" height="26" rx="8" fill="${css(hsl(2, 68, 44))}"/>`);
    out.push(`<rect x="${tx - 120}" y="${ty + 54}" width="240" height="18" rx="6" fill="${css(hsl(2, 68, 44))}"/>`);
    out.push(`<rect x="${tx - 96}" y="${ty + 20}" width="26" height="${H - ty - 180}" fill="${css(hsl(2, 62, 38))}"/>`);
    out.push(`<rect x="${tx + 70}" y="${ty + 20}" width="26" height="${H - ty - 180}" fill="${css(hsl(2, 62, 38))}"/>`);
    out.push(lanterns(p, t, [[840, 340], [900, 460], [120, 520]]));
    out.push(fireflies(p, t, seed, 22));
    return out.join('');
  },

  'skyfall-bridge': (p, t, seed) => {
    const out = [];
    for (let i = 0; i < 5; i++) {
      const y = 120 + i * 60;
      out.push(`<ellipse cx="${n(((i * 260 + t * 60) % (W + 400)) - 200)}" cy="${n(y)}" rx="${n(150 - i * 12)}" ry="${n(42 - i * 4)}" fill="#fff" opacity="${n(0.5 - i * 0.06)}"/>`);
    }
    // Suspension cables receding.
    for (let i = 0; i < 9; i++) {
      const x = i * 125;
      out.push(`<path d="${M(x, H) + Q(x + 60, 520, 500, 300)}" fill="none" stroke="${css(hsl(210, 30, 88))}" stroke-width="3" opacity=".5"/>`);
    }
    out.push(`<path d="${M(0, H) + L(0, 720) + L(W, 720) + L(W, H) + 'Z'}" fill="${css(hsl(212, 24, 62))}" opacity=".6"/>`);
    out.push(speedLines(p, t, seed, 22, hsl(0, 0, 100)));
    return out.join('');
  },

  'ember-dusk': (p, t, seed) => {
    const out = [];
    out.push(`<circle cx="${CX}" cy="620" r="240" fill="${css(hsl(38, 96, 64))}" opacity=".7"/>`);
    for (let i = 0; i < 4; i++) {
      const y = 640 + i * 40;
      out.push(`<rect y="${n(y)}" width="${W}" height="14" fill="${css(hsl(30, 90, 40))}" opacity="${n(0.5 - i * 0.1)}"/>`);
    }
    out.push(`<path d="${M(0, 700) + L(200, 560) + L(340, 660) + L(520, 470) + L(720, 640) + L(880, 540) + L(W, 660) + L(W, H) + L(0, H) + 'Z'}" fill="${css(hsl(276, 44, 16))}"/>`);
    out.push(embers(p, t, seed, 34));
    return out.join('');
  },

  'frozen-terrace': (p, t, seed) => {
    const out = [];
    for (let i = 0; i < 8; i++) {
      const x = i * 140 - 40;
      const h = 180 + ((i * 83) % 200);
      out.push(`<path d="${M(x, H) + L(x + 60, H - h) + L(x + 120, H) + 'Z'}" fill="${css(hsl(198, 44, 82 - (i % 3) * 8))}" opacity=".85"/>`);
    }
    out.push(`<rect y="${H - 140}" width="${W}" height="140" fill="${css(hsl(200, 30, 92))}" opacity=".7"/>`);
    out.push(snow(p, t, seed, 44));
    return out.join('');
  },

  'deep-static': (p, t, seed) => {
    const out = [];
    // Terminal grid.
    for (let i = 0; i <= 20; i++) {
      out.push(`<line x1="0" y1="${n(i * 50)}" x2="${W}" y2="${n(i * 50)}" stroke="${css(hsl(150, 80, 52))}" stroke-width="1" opacity=".2"/>`);
      out.push(`<line x1="${n(i * 50)}" y1="0" x2="${n(i * 50)}" y2="${H}" stroke="${css(hsl(150, 80, 52))}" stroke-width="1" opacity=".14"/>`);
    }
    const rng = new Rng(seed ^ 0x1d);
    for (let i = 0; i < 26; i++) {
      const x = rng.float(0, W);
      const y0 = rng.float(-200, H);
      const len = rng.float(90, 320);
      const y = (y0 + t * 420 * rng.float(0.6, 1.5)) % (H + 300) - 150;
      out.push(`<rect x="${n(x)}" y="${n(y)}" width="3" height="${n(len)}" fill="${css(hsl(148, 90, 62))}" opacity="${n(rng.float(0.2, 0.6))}"/>`);
    }
    // Scanline band sweeping down.
    out.push(`<rect y="${n(((t * 1.3) % 1) * H - 60)}" width="${W}" height="60" fill="${css(hsl(150, 90, 70))}" opacity=".10"/>`);
    return out.join('');
  },

  'void-rift': (p, t, seed) => {
    const out = [];
    for (let i = 6; i > 0; i--) {
      const r = i * 78 + Math.sin(t * TAU + i) * 10;
      out.push(`<ellipse cx="${CX}" cy="440" rx="${n(r * 0.7)}" ry="${n(r)}" fill="none" stroke="${css(hsl(292, 84, 40 + i * 6))}" stroke-width="${n(9 - i)}" opacity="${n(0.16 + i * 0.06)}" transform="rotate(${n(t * 30 + i * 8)} ${CX} 440)"/>`);
    }
    out.push(`<ellipse cx="${CX}" cy="440" rx="120" ry="240" fill="#000" opacity=".72"/>`);
    out.push(riftShards(p, t, seed, 18));
    return out.join('');
  },

  'gilded-hall': (p, t, seed) => {
    const out = [];
    for (let i = 0; i < 5; i++) {
      const x = 60 + i * 220;
      out.push(`<rect x="${n(x)}" y="120" width="52" height="${H - 120}" fill="${css(hsl(38, 32, 34))}"/>`);
      out.push(`<rect x="${n(x - 10)}" y="120" width="72" height="26" fill="${css(hsl(44, 72, 58))}"/>`);
      out.push(`<rect x="${n(x - 10)}" y="${H - 60}" width="72" height="26" fill="${css(hsl(44, 72, 58))}"/>`);
    }
    out.push(`<path d="${M(0, 120) + Q(CX, -60, W, 120)}" fill="${css(hsl(40, 60, 46))}" opacity=".9"/>`);
    for (let i = 0; i < 3; i++) {
      out.push(`<circle cx="${n(200 + i * 300)}" cy="${n(200 + Math.sin(t * TAU + i) * 8)}" r="18" fill="${css(hsl(48, 96, 74))}" opacity=".9"/>`);
    }
    out.push(motes(p, t, seed, 28, hsl(46, 94, 76)));
    return out.join('');
  },

  'origin-null': (p, t, seed) => {
    const out = [];
    const rng = new Rng(seed ^ 0x77);
    for (let i = 0; i < 120; i++) {
      const x = rng.float(0, W), y = rng.float(0, H);
      const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * TAU * rng.float(0.5, 2) + i));
      out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(rng.float(0.8, 2.4))}" fill="#fff" opacity="${n(tw * 0.9)}"/>`);
    }
    for (let i = 0; i < 3; i++) {
      const r = 300 + i * 90;
      out.push(`<circle cx="${CX}" cy="440" r="${n(r)}" fill="none" stroke="#fff" stroke-width="1" opacity=".12" stroke-dasharray="14 26" transform="rotate(${n(t * 40 * (i % 2 ? -1 : 1))} ${CX} 440)"/>`);
    }
    return out.join('');
  },
};

// ---------------------------------------------------------------- particles

function petal(x, y, r, color, rot) {
  return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r * 0.56)}" ry="${n(r)}" fill="${css(color)}" transform="rotate(${n(rot)} ${n(x)} ${n(y)})"/>`;
}

function fallingPetals(p, t, seed, count) {
  const pts = scatter(seed ^ 0x11, count);
  return pts.map((s, i) => {
    const y = (s.y + t * 520 * s.s) % (H + 120) - 60;
    const x = s.x + Math.sin(t * TAU * s.s + i) * 40;
    return petal(x, y, 9 + s.r * 9, hsl(334, 80, 78 + s.r * 10), t * 360 * s.s + i * 40);
  }).join('');
}

function snow(p, t, seed, count) {
  const pts = scatter(seed ^ 0x22, count);
  return pts.map((s, i) => {
    const y = (s.y + t * 340 * s.s) % (H + 60) - 30;
    const x = s.x + Math.sin(t * TAU * s.s * 0.7 + i) * 26;
    return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(2 + s.r * 5)}" fill="#fff" opacity="${n(0.4 + s.r * 0.5)}"/>`;
  }).join('');
}

function embers(p, t, seed, count) {
  const pts = scatter(seed ^ 0x33, count);
  return pts.map((s, i) => {
    const y = H - ((H - s.y + t * 620 * s.s) % (H + 100));
    const x = s.x + Math.sin(t * TAU * s.s * 1.4 + i) * 34;
    return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(2 + s.r * 5)}" fill="${css(hsl(30 + s.r * 24, 96, 62))}" opacity="${n(0.5 + s.r * 0.5)}"/>`;
  }).join('');
}

function fireflies(p, t, seed, count) {
  const pts = scatter(seed ^ 0x44, count);
  return pts.map((s, i) => {
    const x = s.x + Math.sin(t * TAU * s.s + i) * 60;
    const y = s.y + Math.cos(t * TAU * s.s * 0.8 + i * 1.7) * 44;
    const a = 0.3 + 0.7 * Math.abs(Math.sin(t * TAU * (1 + s.r * 2) + i));
    return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(3 + s.r * 4)}" fill="${css(hsl(62, 96, 72))}" opacity="${n(a)}"/>`;
  }).join('');
}

function motes(p, t, seed, count, color) {
  const pts = scatter(seed ^ 0x55, count);
  return pts.map((s, i) => {
    const y = (s.y - t * 180 * s.s + H) % H;
    const x = s.x + Math.sin(t * TAU * s.s + i) * 20;
    return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(1.5 + s.r * 4)}" fill="${css(color)}" opacity="${n(0.3 + s.r * 0.6)}"/>`;
  }).join('');
}

function rainStreaks(p, t, seed, count) {
  const pts = scatter(seed ^ 0x66, count);
  return pts.map((s) => {
    const y = (s.y + t * 1400 * s.s) % (H + 200) - 100;
    return `<line x1="${n(s.x)}" y1="${n(y)}" x2="${n(s.x - 10)}" y2="${n(y + 46)}" stroke="${css(hsl(196, 80, 78))}" stroke-width="2" opacity="${n(0.18 + s.r * 0.3)}"/>`;
  }).join('');
}

function speedLines(p, t, seed, count, color) {
  const pts = scatter(seed ^ 0x88, count);
  return pts.map((s) => {
    const x = (s.x + t * 900 * s.s) % (W + 300) - 150;
    return `<rect x="${n(x)}" y="${n(s.y)}" width="${n(60 + s.r * 180)}" height="${n(1 + s.r * 3)}" fill="${css(color)}" opacity="${n(0.12 + s.r * 0.28)}"/>`;
  }).join('');
}

function riftShards(p, t, seed, count) {
  const rng = new Rng(seed ^ 0x99);
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = rng.float(0, TAU);
    const d = 260 + rng.float(0, 300);
    const wob = Math.sin(t * TAU + i) * 18;
    const x = CX + Math.cos(a) * (d + wob) * 0.7;
    const y = 440 + Math.sin(a) * (d + wob);
    const sz = rng.float(10, 30);
    out.push(`<path d="${M(x, y - sz) + L(x + sz * 0.5, y) + L(x, y + sz) + L(x - sz * 0.5, y) + 'Z'}" fill="${css(hsl(296, 90, 66))}" opacity="${n(rng.float(0.3, 0.85))}" transform="rotate(${n(t * 180 + i * 24)} ${n(x)} ${n(y)})"/>`);
  }
  return out.join('');
}

function lanterns(p, t, coords) {
  return coords.map(([x, y], i) => {
    const bob = Math.sin(t * TAU + i) * 6;
    return `<g transform="translate(0 ${n(bob)})">
      <line x1="${x}" y1="${y - 90}" x2="${x}" y2="${y - 40}" stroke="${css(hsl(30, 30, 30))}" stroke-width="3"/>
      <ellipse cx="${x}" cy="${y}" rx="30" ry="40" fill="${css(hsl(14, 84, 56))}" stroke="${css(hsl(0, 0, 12))}" stroke-width="3"/>
      <ellipse cx="${x}" cy="${y}" rx="30" ry="40" fill="${css(hsl(46, 96, 76))}" opacity=".45"/>
      <line x1="${x - 30}" y1="${y}" x2="${x + 30}" y2="${y}" stroke="${css(hsl(0, 0, 12))}" stroke-width="2.5"/>
    </g>`;
  }).join('');
}

// ------------------------------------------------------------------- aura

/** Character aura behind the figure; intensity from the Aura trait. */
export function auraBack(p, traits, t) {
  const id = traits.aura?.id ?? 'none';
  if (id === 'none') return '';
  const strength = { faint: 0.35, radiant: 0.6, surging: 0.85, overload: 1.0 }[id] ?? 0.4;
  const pulse = 1 + 0.06 * Math.sin(t * TAU * 2);
  const a = p.aura;
  const out = [];

  out.push(`<ellipse cx="${CX}" cy="470" rx="${n(330 * pulse)}" ry="${n(360 * pulse)}" fill="url(#glow-${p.uid})" opacity="${n(strength * 0.8)}"/>`);

  const rays = id === 'overload' ? 18 : id === 'surging' ? 12 : 8;
  for (let i = 0; i < rays; i++) {
    const ang = (i / rays) * 360 + t * 40;
    const len = 240 + 90 * Math.abs(Math.sin(t * TAU + i));
    out.push(`<path d="${M(CX - 12, 470) + L(CX, 470 - len) + L(CX + 12, 470) + 'Z'}" fill="${css(a.spark)}" opacity="${n(strength * 0.35)}" transform="rotate(${n(ang)} ${CX} 470)"/>`);
  }

  if (id === 'overload' || id === 'surging') {
    for (let i = 0; i < 3; i++) {
      const r = 300 + i * 46 + Math.sin(t * TAU * 2 + i) * 14;
      out.push(`<circle cx="${CX}" cy="470" r="${n(r)}" fill="none" stroke="${css(a.core)}" stroke-width="${n(4 - i)}" opacity="${n(strength * (0.5 - i * 0.12))}" stroke-dasharray="24 18" transform="rotate(${n(t * 90 * (i % 2 ? -1 : 1))} ${CX} 470)"/>`);
    }
  }
  return out.join('');
}

/** Element particles in front of the figure. */
export function auraFront(p, traits, t, seed) {
  const id = traits.aura?.id ?? 'none';
  if (id === 'none' || id === 'faint') return '';
  const count = { radiant: 14, surging: 24, overload: 40 }[id] ?? 10;
  const kind = p.element.particle;
  const rng = new Rng(seed ^ 0xabc);
  const a = p.aura;
  const out = [];

  for (let i = 0; i < count; i++) {
    const baseA = rng.float(0, TAU);
    const rad = rng.float(180, 420);
    const speed = rng.float(0.4, 1.4);
    const phase = (t * speed + rng.float(0, 1)) % 1;
    const x = CX + Math.cos(baseA) * rad;
    const y = 500 + Math.sin(baseA) * rad * 0.8 - phase * 220;
    const op = (1 - phase) * 0.9;
    const sz = rng.float(6, 20);

    switch (kind) {
      case 'crystal':
        out.push(`<path d="${M(x, y - sz) + L(x + sz * 0.5, y) + L(x, y + sz) + L(x - sz * 0.5, y) + 'Z'}" fill="${css(a.spark)}" opacity="${n(op)}"/>`);
        break;
      case 'petal':
        out.push(petal(x, y, sz, a.spark, phase * 360));
        break;
      case 'bolt':
        out.push(`<path d="${M(x, y - sz) + L(x + sz * 0.4, y) + L(x - sz * 0.2, y) + L(x + sz * 0.3, y + sz)}" fill="none" stroke="${css(a.spark)}" stroke-width="3" opacity="${n(op)}"/>`);
        break;
      case 'droplet':
        out.push(`<path d="${M(x, y - sz) + Q(x + sz * 0.7, y + sz * 0.3, x, y + sz * 0.7) + Q(x - sz * 0.7, y + sz * 0.3, x, y - sz) + 'Z'}" fill="${css(a.spark)}" opacity="${n(op)}"/>`);
        break;
      case 'shard':
        out.push(`<polygon points="${n(x)},${n(y - sz)} ${n(x + sz * 0.7)},${n(y + sz * 0.6)} ${n(x - sz * 0.7)},${n(y + sz * 0.4)}" fill="${css(a.spark)}" opacity="${n(op)}"/>`);
        break;
      case 'bubble':
        out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(sz * 0.6)}" fill="none" stroke="${css(a.spark)}" stroke-width="3" opacity="${n(op)}"/>`);
        break;
      case 'rift':
        out.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(sz * 0.3)}" height="${n(sz * 1.6)}" fill="${css(a.spark)}" opacity="${n(op)}" transform="rotate(${n(phase * 180)} ${n(x)} ${n(y)})"/>`);
        break;
      case 'wisp':
        out.push(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(sz * 0.4)}" ry="${n(sz)}" fill="${css(a.spark)}" opacity="${n(op * 0.8)}"/>`);
        break;
      default:
        out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(sz * 0.4)}" fill="${css(a.spark)}" opacity="${n(op)}"/>`);
    }
  }
  return out.join('');
}

// -------------------------------------------------------------- companion

export function companion(p, traits, t, seed) {
  const id = traits.companion?.id ?? 'none';
  if (id === 'none') return '';
  const bob = Math.sin(t * TAU) * 14;
  const x = 806, y = 300 + bob;
  const line = css(p.outfitLine);

  switch (id) {
    case 'paper-crane':
      return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(Math.sin(t * TAU) * 8)})">
        <path d="${M(0, 0) + L(-58, -34) + L(-16, 6) + L(-52, 40) + L(6, 18) + L(48, 46) + L(24, -2) + L(62, -30) + 'Z'}" fill="#fff" stroke="${line}" stroke-width="3"/>
        <path d="${M(6, 18) + L(48, 46) + L(24, -2) + 'Z'}" fill="${css(p.accentLight)}" opacity=".7"/>
      </g>`;
    case 'rune-cube': {
      const rot = t * 360;
      return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)})">
        <rect x="-38" y="-38" width="76" height="76" rx="8" fill="${css(p.accentShade)}" stroke="${css(p.accentLight)}" stroke-width="4"/>
        <rect x="-20" y="-20" width="40" height="40" rx="4" fill="none" stroke="${css(p.accentLight)}" stroke-width="3"/>
        <circle cx="0" cy="0" r="8" fill="${css(p.accentLight)}"/>
      </g>`;
    }
    case 'chibi-spirit':
      return `<g transform="translate(${n(x)} ${n(y)})">
        <path d="${blob(0, 0, 46, 52)}" fill="${css(p.aura.core)}" opacity=".92" stroke="${line}" stroke-width="3"/>
        <ellipse cx="-16" cy="-6" rx="7" ry="10" fill="${css(hsl(0, 0, 10))}"/>
        <ellipse cx="16" cy="-6" rx="7" ry="10" fill="${css(hsl(0, 0, 10))}"/>
        <path d="${M(-9, 16) + Q(0, 26, 9, 16)}" fill="none" stroke="${css(hsl(0, 0, 10))}" stroke-width="3" stroke-linecap="round"/>
        <path d="${M(-46, 30) + Q(0, 76, 46, 30)}" fill="${css(p.aura.halo)}" opacity=".6"/>
      </g>`;
    case 'nine-wisp': {
      const tails = [];
      for (let i = 0; i < 9; i++) {
        const a = -1.9 + (i / 8) * 2.2 + Math.sin(t * TAU + i) * 0.12;
        tails.push(`<path d="${M(0, 0) + Q(Math.cos(a) * 70, Math.sin(a) * 70, Math.cos(a) * 130, Math.sin(a) * 130) + Q(Math.cos(a + 0.16) * 70, Math.sin(a + 0.16) * 70, 0, 0) + 'Z'}" fill="${css(p.aura.spark)}" opacity="${n(0.35 + 0.06 * i)}"/>`);
      }
      return `<g transform="translate(${n(x)} ${n(y)})">${tails.join('')}
        <circle cx="0" cy="0" r="34" fill="${css(p.aura.core)}"/>
        <circle cx="0" cy="0" r="18" fill="#fff" opacity=".85"/>
      </g>`;
    }
    default:
      return '';
  }
}

// ------------------------------------------------------------------ frame

export function frame(p, traits, t) {
  const id = traits.frame?.id ?? 'none';
  if (id === 'none') return '';
  const inset = 22;
  const box = `x="${inset}" y="${inset}" width="${W - inset * 2}" height="${H - inset * 2}"`;

  switch (id) {
    case 'thin-line':
      return `<rect ${box} rx="10" fill="none" stroke="${css(p.accentLight)}" stroke-width="6" opacity=".85"/>`;
    case 'rune-etch': {
      const marks = [];
      for (let i = 0; i < 24; i++) {
        const u = i / 24;
        const per = u * 4;
        let x, y;
        if (per < 1) { x = inset + per * (W - inset * 2); y = inset; }
        else if (per < 2) { x = W - inset; y = inset + (per - 1) * (H - inset * 2); }
        else if (per < 3) { x = W - inset - (per - 2) * (W - inset * 2); y = H - inset; }
        else { x = inset; y = H - inset - (per - 3) * (H - inset * 2); }
        marks.push(`<circle cx="${n(x)}" cy="${n(y)}" r="5" fill="${css(p.accentLight)}" opacity="${n(0.4 + 0.6 * Math.abs(Math.sin(t * TAU + i * 0.6)))}"/>`);
      }
      return `<rect ${box} rx="6" fill="none" stroke="${css(p.accent)}" stroke-width="5" opacity=".8"/>${marks.join('')}`;
    }
    case 'gilded':
      return `<rect ${box} rx="4" fill="none" stroke="${css(hsl(44, 82, 58))}" stroke-width="16"/>
              <rect x="${inset + 12}" y="${inset + 12}" width="${W - (inset + 12) * 2}" height="${H - (inset + 12) * 2}" rx="2" fill="none" stroke="${css(hsl(48, 96, 80))}" stroke-width="4" opacity=".9"/>
              ${[[inset, inset], [W - inset, inset], [inset, H - inset], [W - inset, H - inset]].map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="20" fill="${css(hsl(46, 90, 68))}" stroke="${css(hsl(34, 60, 34))}" stroke-width="4"/>`).join('')}`;
    case 'holo': {
      const shift = (t * 360) % 360;
      return `<defs><linearGradient id="holo-${p.uid}" x1="0" y1="0" x2="1" y2="1" gradientTransform="rotate(${n(shift)} .5 .5)">
                <stop offset="0" stop-color="${css(hsl(shift % 360, 96, 68))}"/>
                <stop offset=".33" stop-color="${css(hsl((shift + 120) % 360, 96, 68))}"/>
                <stop offset=".66" stop-color="${css(hsl((shift + 240) % 360, 96, 68))}"/>
                <stop offset="1" stop-color="${css(hsl(shift % 360, 96, 68))}"/>
              </linearGradient></defs>
              <rect ${box} rx="14" fill="none" stroke="url(#holo-${p.uid})" stroke-width="14"/>
              <rect ${box} rx="14" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/>`;
    }
    default:
      return '';
  }
}

/** Lighting wash + vignette applied over everything. */
export function grade(p, uid) {
  return `<rect width="${W}" height="${H}" fill="${css(p.ambient)}" opacity="${n(p.ambientA)}"/>
          <rect width="${W}" height="${H}" fill="url(#vig-${uid})"/>`;
}

/**
 * Rim light down one edge of the face.
 * Clipped to the face silhouette - unclipped it reads as a grey smear across
 * the cheek rather than light catching an edge.
 */
export function rimLight(p, build) {
  const d = M(CX - FACE.half + 6, FACE.top + 90)
    + C(CX - FACE.half - 6, FACE.cheekY, CX - FACE.half + 20, FACE.cheekY + 110, CX - 70, FACE.chin - 10);
  return `<g clip-path="url(#face-clip-${p.uid})" opacity="${n(p.rimA * 0.85)}">
    <path d="${d}" fill="none" stroke="${css(p.rim)}" stroke-width="30" stroke-linecap="round" filter="url(#soft-${p.uid})"/>
  </g>`;
}
