// Multi-actor fight scenes.
//
// A scene = arena + actors (stick fighters, each with its own keyframed pose
// track, world position and facing) + a camera track + a timeline of effects.
// Everything is a pure function of loop phase t, so stills, GIF and MP4 frames
// are always the same picture.

import { n } from './geometry.js';
import { css, hsl, shade, tint } from '../util/color.js';
import { solvePose, vec } from './rig.js';
import { buildTrack, sampleTrack } from './track.js';
import { drawStick, stickSkeleton, stickJoint, GROUND } from './stick.js';
import { renderFx, fxDefs, window as win } from './fx.js';

const { v, add, sub, mul, lerpV, norm, len } = vec;
const TAU = Math.PI * 2;
const W = 1000, H = 1000;
// High horizon: fighters are always read against the plain ground colour.
export const HORIZON = 300;

function rnd(seed, i) {
  let x = (seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const lerp = (a, b, u) => a + (b - a) * u;

// ------------------------------------------------------------------ arenas
// Each arena returns { sky, far, ground } SVG; `far` is parallaxed by the camera.
/** The stage: flat ground, dark sky, soft horizon. Nothing competes with the fighters. */
function flatStage(pal, t, seed) {
  const g = pal.ground, hz = HORIZON;
  const patches = [];
  for (let i = 0; i < 14; i++) {
    const y = hz + 60 + Math.pow(rnd(seed, i), 1.3) * 900, x = -900 + rnd(seed, i + 3) * 2800;
    patches.push(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(260 + rnd(seed, i + 6) * 420)}" ry="${n(18 + (y - hz) * 0.05)}" fill="${css(rnd(seed, i + 9) > 0.5 ? tint(g, 1.04) : shade(g, 1.05))}" fill-opacity=".4"/>`);
  }
  return `<rect x="-3000" y="-3000" width="7000" height="${3000 + hz}" fill="${css(pal.sky0)}"/>
    <rect x="-3000" y="${hz}" width="7000" height="4000" fill="url(#ground)"/>
    ${patches.join('')}
    <rect x="-3000" y="${hz - 70}" width="7000" height="140" fill="url(#haze)"/>
    <rect x="-3000" y="${hz - 6}" width="7000" height="12" fill="${css(tint(g, 1.5))}" fill-opacity=".35" filter="url(#glow-soft)"/>`;
}

const ARENAS = {
  // Green highlands - the painted look of the reference fights.
  highlands(pal, t, seed) {
    return {
      sky: skyGrad(pal) + clouds(pal, t, seed, 6, 60, 360) + windStreaks(t, seed + 5, 9, pal.cloud ?? hsl(0, 0, 100), 0.5),
      far: range(seed + 1, { baseY: HORIZON - 40, amp: 360, peaks: 6, lit: pal.farLit, mid: pal.far, dark: pal.farDark, rim: pal.cloud })
        + range(seed + 2, { baseY: HORIZON + 10, amp: 200, peaks: 8, lit: pal.midLit, mid: pal.mid, dark: pal.midDark, sharp: 0.8 })
        + haze(pal),
      ground: paintedGround(pal, t, seed),
      front: foregroundRocks(pal, seed),
    };
  },
  wasteland(pal, t, seed) {
    return {
      sky: skyGrad(pal) + clouds(pal, t, seed, 4, 80, 300) + windStreaks(t, seed + 5, 6, pal.cloud ?? hsl(30, 40, 90), 0.35),
      far: range(seed + 1, { baseY: HORIZON - 20, amp: 300, peaks: 5, lit: pal.farLit, mid: pal.far, dark: pal.farDark, sharp: 0.3 })
        + range(seed + 2, { baseY: HORIZON + 10, amp: 160, peaks: 9, lit: pal.midLit, mid: pal.mid, dark: pal.midDark, sharp: 0.9 })
        + haze(pal),
      ground: paintedGround(pal, t, seed) + dustMotes(pal, t, seed, 26),
      front: foregroundRocks(pal, seed),
    };
  },
  city(pal, t, seed) {
    const far = [];
    for (let i = 0; i < 16; i++) {
      const x = -320 + i * 110, w = 70 + rnd(seed, i) * 60, h = 120 + rnd(seed, i + 5) * 300;
      const broken = rnd(seed, i + 40) > 0.5;
      const top = broken ? `L${n(x + w * 0.4)} ${n(HORIZON - h + 40)}L${n(x + w * 0.7)} ${n(HORIZON - h + 10)}` : '';
      far.push(`<path d="M${n(x)} ${HORIZON + 4}V${n(HORIZON - h)}${top}H${n(x + w)}V${HORIZON + 4}Z" fill="${css(pal.far)}"/>`);
      // Cel light: lit left face strip.
      far.push(`<path d="M${n(x)} ${HORIZON + 4}V${n(HORIZON - h)}H${n(x + w * 0.28)}V${HORIZON + 4}Z" fill="${css(pal.farLit ?? tint(pal.far, 1.3))}"/>`);
      for (let k = 0; k < 6; k++) {
        if (rnd(seed, i * 13 + k) > 0.45) continue;
        far.push(`<rect x="${n(x + 12 + (k % 3) * 20)}" y="${n(HORIZON - h + 40 + Math.floor(k / 3) * 46)}" width="8" height="14" fill="${css(pal.windows ?? pal.glow)}" opacity=".6"/>`);
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = -100 + i * 380 + rnd(seed, i + 70) * 100;
      far.push(`<path d="M${n(x)} ${HORIZON}C${n(x - 40)} ${HORIZON - 200} ${n(x + 60)} ${HORIZON - 300} ${n(x + 10 + Math.sin(t * TAU + i) * 20)} ${HORIZON - 520}" stroke="${css(pal.smoke ?? pal.far)}" stroke-width="${70 + i * 10}" stroke-linecap="round" fill="none" opacity=".35"/>`);
    }
    return {
      sky: skyGrad(pal) + clouds({ ...pal, cloud: pal.cloudLit ?? tint(pal.sky2, 1.25), cloudShade: pal.sky1 }, t, seed, 4, 60, 300),
      far: range(seed + 4, { baseY: HORIZON - 60, amp: 220, peaks: 5, lit: pal.farLit ?? tint(pal.far, 1.4), mid: tint(pal.far, 1.15), dark: pal.far, sharp: 0.4 }) + far.join('') + haze(pal),
      ground: paintedGround(pal, t, seed) + dustMotes(pal, t, seed, 24),
      front: foregroundRocks(pal, seed),
    };
  },
  forest(pal, t, seed) {
    const far = [`<circle cx="760" cy="230" r="120" fill="${css(pal.moon ?? hsl(48, 60, 88))}"/><circle cx="760" cy="230" r="200" fill="${css(pal.moon ?? hsl(48, 60, 88))}" opacity=".12"/>`];
    far.push(range(seed + 3, { baseY: HORIZON - 30, amp: 260, peaks: 5, lit: tint(pal.far, 1.6), mid: tint(pal.far, 1.25), dark: pal.far, sharp: 0.5 }));
    for (let i = 0; i < 14; i++) {
      const x = -300 + i * 120 + rnd(seed, i) * 60, w = 26 + rnd(seed, i + 3) * 30;
      far.push(`<rect x="${n(x)}" y="-300" width="${n(w)}" height="${HORIZON + 310}" fill="${css(pal.far)}"/>`);
      far.push(`<rect x="${n(x)}" y="-300" width="${n(w * 0.25)}" height="${HORIZON + 310}" fill="${css(pal.moon ?? hsl(48, 60, 88))}" opacity=".12"/>`);
      far.push(`<path d="M${n(x - 90)} ${n(-40 + rnd(seed, i + 8) * 260)}q${n(90 + w / 2)} -80 ${n(180 + w)} 0z" fill="${css(pal.far)}"/>`);
    }
    return { sky: skyGrad(pal) + clouds({ ...pal, cloud: tint(pal.sky2, 1.3), cloudShade: pal.sky1 }, t, seed, 3, 80, 260), far: far.join('') + haze(pal) + fireflies(pal, t, seed), ground: paintedGround(pal, t, seed), front: foregroundRocks(pal, seed) };
  },
  courtyard(pal, t, seed) {
    const far = [
      `<circle cx="300" cy="420" r="90" fill="${css(pal.sun ?? hsl(30, 90, 70))}"/><circle cx="300" cy="420" r="190" fill="${css(pal.sun ?? hsl(30, 90, 70))}" opacity=".18"/>`,
      range(seed + 1, { baseY: HORIZON - 80, amp: 260, peaks: 6, lit: pal.farLit ?? tint(pal.far, 1.35), mid: pal.far, dark: pal.farDark ?? shade(pal.far, 1.3), rim: pal.sun }),
      `<rect x="-300" y="${HORIZON - 70}" width="1600" height="70" fill="${css(shade(pal.ground, 1.5))}"/>`,
    ];
    for (let i = 0; i < 18; i++) far.push(`<rect x="${-300 + i * 92}" y="${HORIZON - 110}" width="12" height="110" fill="${css(shade(pal.ground, 1.8))}"/>`);
    const planks = [];
    for (let i = -12; i <= 12; i++) planks.push(`<path d="M${500 + i * 40} ${HORIZON}L${500 + i * 160} 1300" stroke="#000" stroke-opacity=".18" stroke-width="3"/>`);
    return {
      sky: skyGrad(pal) + clouds(pal, t, seed, 5, 60, 320) + windStreaks(t, seed + 5, 6, hsl(0, 0, 100), 0.4),
      far: far.join('') + haze(pal),
      ground: `<rect x="-400" y="${HORIZON}" width="1800" height="800" fill="url(#ground)"/>${planks.join('')}` + dustMotes(pal, t, seed, 14),
      front: '',
    };
  },
  void(pal, t, seed) {
    return { sky: `<rect x="-600" y="-600" width="2200" height="2200" fill="${css(hsl(250, 60, 4))}"/>${starfield(t, seed, 140, pal)}`, far: '', ground: `<ellipse cx="500" cy="${GROUND + 6}" rx="900" ry="60" fill="${css(pal.glow)}" opacity=".08"/>`, front: '' };
  },
};

// ------------------------------------------------- painted (cel-shaded) layers
/**
 * A mountain range with flat cel shading: base silhouette, a lit face on the
 * light side of every peak, a shadow face on the other, and rim highlights.
 */
function range(seed, { baseY, amp, peaks, x0 = -500, x1 = 1500, lit, mid, dark, rim = null, sharp = 0.5 }) {
  const pts = [];
  const step = (x1 - x0) / peaks;
  for (let i = 0; i <= peaks; i++) {
    const px = x0 + i * step + (rnd(seed, i) - 0.5) * step * 0.5;
    const ph = baseY - amp * (0.45 + rnd(seed, i + 50) * 0.55);
    const vx = px + step * (0.4 + rnd(seed, i + 90) * 0.2);
    const vy = baseY - amp * (0.08 + rnd(seed, i + 130) * 0.3 * sharp);
    pts.push({ px, ph, vx, vy });
  }
  const sil = [`M${x0} ${baseY + 400}`];
  pts.forEach((q, i) => { sil.push(`L${n(q.px)} ${n(q.ph)}`); if (i < pts.length - 1) sil.push(`L${n(q.vx)} ${n(q.vy)}`); });
  sil.push(`L${x1} ${baseY + 400}Z`);
  const out = [`<path d="${sil.join('')}" fill="${css(mid)}"/>`];
  pts.forEach((q, i) => {
    const vl = i > 0 ? { x: pts[i - 1].vx, y: pts[i - 1].vy } : { x: q.px - step * 0.5, y: baseY };
    const vr = { x: q.vx, y: q.vy };
    const crease = { x: q.px + (vr.x - q.px) * 0.18 + (rnd(seed, i + 200) - 0.5) * 20, y: q.ph + (baseY - q.ph) * 0.5 };
    out.push(`<path d="M${n(vl.x)} ${n(vl.y)}L${n(q.px)} ${n(q.ph)}L${n(crease.x)} ${n(crease.y)}L${n(crease.x - 30)} ${n(baseY + 400)}L${n(vl.x)} ${n(baseY + 400)}Z" fill="${css(lit)}"/>`);
    out.push(`<path d="M${n(q.px)} ${n(q.ph)}L${n(vr.x)} ${n(vr.y)}L${n(vr.x)} ${n(baseY + 400)}L${n(crease.x - 10)} ${n(baseY + 400)}L${n(crease.x)} ${n(crease.y)}Z" fill="${css(dark)}"/>`);
    if (rim) out.push(`<path d="M${n(vl.x + (q.px - vl.x) * 0.55)} ${n(vl.y + (q.ph - vl.y) * 0.55)}L${n(q.px)} ${n(q.ph)}L${n(q.px + 10)} ${n(q.ph + 26)}" fill="none" stroke="${css(rim)}" stroke-width="5" stroke-linejoin="round" opacity=".8"/>`);
  });
  return out.join('');
}

/** Cel-shaded cumulus: shadow lobes under lit lobes, flat base. */
function cloud(x, y, w, seed, lit, shadow) {
  const lobes = 5 + Math.floor(rnd(seed, 1) * 3);
  const sh = [], li = [];
  for (let i = 0; i < lobes; i++) {
    const cx = x + (i / (lobes - 1) - 0.5) * w;
    const r = w * (0.16 + rnd(seed, i + 3) * 0.12) * (1 - Math.abs(i / (lobes - 1) - 0.5));
    sh.push(`<circle cx="${n(cx)}" cy="${n(y)}" r="${n(r + w * 0.05)}"/>`);
    li.push(`<circle cx="${n(cx - r * 0.18)}" cy="${n(y - r * 0.28)}" r="${n(r)}"/>`);
  }
  return `<g fill="${css(shadow)}">${sh.join('')}<rect x="${n(x - w * 0.55)}" y="${n(y - w * 0.02)}" width="${n(w * 1.1)}" height="${n(w * 0.09)}" rx="${n(w * 0.045)}"/></g><g fill="${css(lit)}">${li.join('')}</g>`;
}

function clouds(pal, t, seed, count, yMin, yMax) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const w = 160 + rnd(seed, i) * 260;
    const x = ((rnd(seed, i + 10) * 1900 + t * (40 + rnd(seed, i + 20) * 60)) % 1900) - 450;
    const y = yMin + rnd(seed, i + 30) * (yMax - yMin);
    out.push(cloud(x, y, w, seed + i * 17, pal.cloud ?? hsl(0, 0, 98), pal.cloudShade ?? tint(pal.sky1, 1.1)));
  }
  return out.join('');
}

/** Long tapered white brush strokes - the wind lines of painted skies. */
function windStreaks(t, seed, count, col, alpha = 0.55) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const y = 80 + rnd(seed, i) * 520, L = 300 + rnd(seed, i + 5) * 600;
    const x = ((rnd(seed, i + 9) * 2000 + t * 900 * (0.6 + rnd(seed, i + 11))) % 2200) - 600;
    const w = 3 + rnd(seed, i + 13) * 7;
    out.push(`<path d="M${n(x)} ${n(y)}Q${n(x + L / 2)} ${n(y - 12)} ${n(x + L)} ${n(y + 4)}L${n(x + L)} ${n(y + 4 + w * 0.2)}Q${n(x + L / 2)} ${n(y - 12 + w)} ${n(x)} ${n(y + w * 0.3)}Z" fill="${css(col)}" opacity="${n(alpha * (0.4 + rnd(seed, i + 15) * 0.6))}"/>`);
  }
  return out.join('');
}

/** Ground with painted light/shadow patches and grass tufts. */
function paintedGround(pal, t, seed) {
  const out = [`<rect x="-600" y="${HORIZON - 40}" width="2200" height="1040" fill="url(#groundCam)"/>`];
  for (let i = 0; i < 16; i++) {
    const y = HORIZON + 10 + Math.pow(rnd(seed, i), 1.4) * 400, x = -400 + rnd(seed, i + 3) * 1800;
    const w = 120 + rnd(seed, i + 6) * 380, h = 10 + (y - HORIZON) * 0.08;
    const lit = rnd(seed, i + 9) > 0.45;
    out.push(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(w)}" ry="${n(h)}" fill="${css(lit ? tint(pal.ground, 1.22) : shade(pal.ground, 1.3))}" opacity=".7"/>`);
  }
  for (let i = 0; i < 26; i++) {
    const y = HORIZON + 30 + rnd(seed, i + 40) * 380, x = -400 + rnd(seed, i + 41) * 1800, s = 0.6 + (y - HORIZON) / 260;
    const sway = Math.sin((t * 2 + rnd(seed, i + 43)) * TAU) * 4 * s;
    out.push(`<path d="M${n(x - 12 * s)} ${n(y)}Q${n(x - 8 * s + sway)} ${n(y - 22 * s)} ${n(x - 2 * s + sway * 1.4)} ${n(y - 34 * s)}Q${n(x)} ${n(y - 14 * s)} ${n(x + 4 * s)} ${n(y)}Q${n(x + 10 * s + sway)} ${n(y - 26 * s)} ${n(x + 16 * s + sway * 1.3)} ${n(y - 30 * s)}Q${n(x + 12 * s)} ${n(y - 10 * s)} ${n(x + 14 * s)} ${n(y)}Z" fill="${css(shade(pal.ground, 1.35))}"/>`);
  }
  return out.join('');
}

/** Foreground framing rocks (in front of everything, strongest parallax). */
function foregroundRocks(pal, seed) {
  const col = css(shade(pal.ground, 2.6));
  const a = `<path d="M-200 1100L-200 860Q-120 800 -40 830L40 790Q110 800 140 880L170 1100Z" fill="${col}"/>`;
  const b = `<path d="M860 1100L880 900Q930 850 990 880L1080 850Q1160 870 1200 960L1200 1100Z" fill="${col}"/>`;
  return rnd(seed, 3) > 0.5 ? a + b : a;
}

function skyGrad() { return `<rect x="-600" y="-600" width="2200" height="${HORIZON + 620}" fill="url(#sky)"/>`; }
function haze(pal) {
  // Far-layer ground band: the camera-layer floor parallaxes differently, so this
  // fills whatever it uncovers instead of showing a dark seam.
  return `<rect x="-600" y="${HORIZON - 2}" width="2200" height="1400" fill="url(#ground)"/><rect x="-600" y="${HORIZON - 160}" width="2200" height="200" fill="url(#haze)"/>`;
}
function groundPlane(pal, t, seed) {
  const streaks = [];
  for (let i = 0; i < 18; i++) {
    const y = HORIZON + 20 + Math.pow(rnd(seed, i), 1.6) * 520, x = -300 + rnd(seed, i + 30) * 1600, w = 60 + rnd(seed, i + 60) * 260;
    streaks.push(`<path d="M${n(x)} ${n(y)}h${n(w)}" stroke="${css(tint(pal.ground, 1.25))}" stroke-width="${n(2 + (y - HORIZON) / 120)}" stroke-linecap="round" opacity=".35"/>`);
  }
  return `<rect x="-600" y="${HORIZON - 40}" width="2200" height="1040" fill="url(#groundCam)"/>${streaks.join('')}`;
}
function dustMotes(pal, t, seed, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const x = ((rnd(seed, i) * 1600 + t * 160 * (0.5 + rnd(seed, i + 3))) % 1600) - 300;
    const y = 200 + rnd(seed, i + 7) * 700 + Math.sin((t + rnd(seed, i + 9)) * TAU) * 14;
    out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(1.5 + rnd(seed, i + 11) * 3)}" fill="${css(tint(pal.ground, 1.5))}" opacity="${n(0.25 + rnd(seed, i + 13) * 0.35)}"/>`);
  }
  return out.join('');
}
function fireflies(pal, t, seed) {
  const out = [];
  for (let i = 0; i < 18; i++) {
    const x = rnd(seed, i) * 1400 - 200, y = 300 + rnd(seed, i + 2) * 450 + Math.sin((t * 2 + rnd(seed, i + 4)) * TAU) * 20;
    out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="3" fill="${css(pal.glow)}" opacity="${n(0.3 + 0.5 * Math.abs(Math.sin((t * 3 + rnd(seed, i + 6)) * TAU)))}"/>`);
  }
  return out.join('');
}
function starfield(t, seed, count, pal) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const x = rnd(seed, i) * 1600 - 300, y = rnd(seed, i + 500) * 1600 - 300;
    out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(0.8 + rnd(seed, i + 900) * 2.6)}" fill="#fff" opacity="${n(0.3 + 0.7 * Math.abs(Math.sin((t * 2 + rnd(seed, i + 77)) * TAU)))}"/>`);
  }
  return out.join('');
}

// ---------------------------------------------------- scene-scale effects
function realm(ev, u, t, centre, seed) {
  // Manually clipped to the expanding circle (resvg can panic on clipPath with
  // fully-clipped children, which would kill a whole render batch).
  const r = 40 + ease(Math.min(1, u * 1.6)) * 1500;
  const hue = ev.hue ?? 230;
  const inside = (x, y, pad = 0) => Math.hypot(x - centre.x, y - centre.y) < r - pad;
  const out = [`<circle cx="${n(centre.x)}" cy="${n(centre.y)}" r="${n(r)}" fill="${css(hsl(hue, 70, 5))}"/>`,
    `<circle cx="${n(centre.x)}" cy="${n(centre.y)}" r="${n(Math.min(r, 700))}" fill="url(#realm-core)"/>`];
  for (let i = 0; i < 240; i++) {
    const x = rnd(seed, i) * 1800 - 400, y = rnd(seed, i + 500) * 1800 - 400;
    if (!inside(x, y, 3)) continue;
    out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(0.8 + rnd(seed, i + 900) * 2.6)}" fill="#fff" opacity="${n(0.3 + 0.7 * Math.abs(Math.sin((t * 2 + rnd(seed, i + 77)) * TAU)))}"/>`);
  }
  for (let a = 0; a < 4; a++) {
    const pts = [];
    for (let i = 0; i < 40; i++) {
      const ang = a * (TAU / 4) + i * 0.16 + t * TAU * 0.25, rr = i * 22;
      const x = centre.x + Math.cos(ang) * rr, y = centre.y + Math.sin(ang) * rr * 0.6;
      if (!inside(x, y, 6)) break;
      pts.push(`${n(x)},${n(y)}`);
    }
    if (pts.length > 1) out.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${css(hsl(hue + 20 * a, 80, 70))}" stroke-width="${10 - a}" opacity=".35" stroke-linecap="round"/>`);
  }
  for (let i = 0; i < 7; i++) {
    const rr = 1 + ((t * 0.6 + i / 7) % 1) * 900;
    if (rr < r - 4) out.push(`<circle cx="${n(centre.x)}" cy="${n(centre.y)}" r="${n(rr)}" fill="none" stroke="${css(hsl(hue + 40, 90, 75))}" stroke-width="2" opacity="${n(0.5 * (1 - rr / 900))}"/>`);
  }
  out.push(`<circle cx="${n(centre.x)}" cy="${n(centre.y)}" r="${n(r)}" fill="none" stroke="#fff" stroke-width="${n(Math.max(2, 14 * (1 - u)))}" opacity=".85"/>`);
  return out.join('');
}

function redMoon(u, t, ev) {
  const o = Math.min(1, u * 5, (1 - u) * 5);
  const hue = ev.hue ?? 356;
  const clouds = [];
  for (let i = 0; i < 6; i++) {
    const y = 120 + i * 70, x = ((i * 230 + t * 200 * (i % 2 ? 1 : -1)) % 1600) - 300;
    clouds.push(`<ellipse cx="${n(x)}" cy="${y}" rx="${220 + i * 20}" ry="22" fill="#000" opacity=".35"/>`);
  }
  return `<g opacity="${n(o)}">
    <rect x="-600" y="-600" width="2200" height="2200" fill="${css(hsl(hue, 85, 30))}" style="mix-blend-mode:multiply"/>
    <rect x="-600" y="-600" width="2200" height="${HORIZON + 600}" fill="${css(hsl(hue, 80, 24))}" opacity=".85"/>
    <circle cx="500" cy="300" r="230" fill="${css(hsl(hue, 90, 52))}"/>
    <circle cx="500" cy="300" r="230" fill="none" stroke="#000" stroke-width="10" opacity=".4"/>
    <circle cx="500" cy="300" r="330" fill="${css(hsl(hue, 90, 50))}" opacity=".18"/>
    ${clouds.join('')}
    <rect x="-600" y="${HORIZON}" width="2200" height="1000" fill="#000" opacity=".55"/>
  </g>`;
}

function slashStorm(u, t, seed, ev) {
  const out = [];
  const count = ev.count ?? 16;
  const frame = Math.floor(t * 48);
  for (let i = 0; i < count; i++) {
    const born = rnd(seed, i) * 0.85;
    const age = (u - born) * 6;
    if (age < 0 || age > 1) continue;
    const cx = rnd(seed, i + 40) * 1000, cy = 100 + rnd(seed, i + 80) * 780;
    const ang = (rnd(seed, i + 120) - 0.5) * 1.4 + (i % 2 ? 0.6 : -0.6);
    const L = 260 + rnd(seed, i + 160) * 420;
    const d = v(Math.cos(ang), Math.sin(ang));
    const a = sub(v(cx, cy), mul(d, L / 2)), b = add(a, mul(d, L * Math.min(1, age * 3)));
    const w = 10 * (1 - age);
    out.push(`<path d="M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}" stroke="${css(hsl(ev.hue ?? 0, 90, 50))}" stroke-width="${n(w * 2.4)}" stroke-linecap="round" opacity="${n(0.6 * (1 - age))}"/>
      <path d="M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}" stroke="#fff" stroke-width="${n(w)}" stroke-linecap="round" opacity="${n(1 - age)}"/>`);
  }
  if (frame % 6 === 0 && u > 0.1) out.push(`<rect x="-600" y="-600" width="2200" height="2200" fill="${css(hsl(ev.hue ?? 0, 90, 50))}" opacity=".08"/>`);
  return out.join('');
}

function explosion(c, u, size, hue, seed) {
  const r = (60 + 260 * Math.pow(u, 0.45)) * size;
  const o = 1 - Math.pow(u, 1.8);
  const puffs = [];
  for (let i = 0; i < 9; i++) {
    const a = rnd(seed, i) * TAU, d = r * (0.5 + rnd(seed, i + 9) * 0.6);
    puffs.push(`<circle cx="${n(c.x + Math.cos(a) * d)}" cy="${n(c.y + Math.sin(a) * d * 0.8)}" r="${n(r * (0.35 + rnd(seed, i + 18) * 0.25))}" fill="${css(hsl(hue - 10, 30, 22))}" opacity="${n(0.55 * o)}"/>`);
  }
  return `${puffs.join('')}
    <circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r)}" fill="${css(hsl(hue, 95, 52))}" opacity="${n(0.85 * o)}"/>
    <circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r * 0.66)}" fill="${css(hsl(hue + 20, 100, 64))}" opacity="${n(o)}"/>
    <circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r * 0.36)}" fill="#fff8e0" opacity="${n(o)}"/>
    <circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r * 1.35)}" fill="none" stroke="#fff" stroke-width="${n(8 * o)}" opacity="${n(o * 0.7)}"/>`;
}

function nuke(c, u, hue, seed) {
  // 0..0.45 implode: sphere shrinks, particles pulled in; 0.45..1 detonation.
  if (u < 0.45) {
    const k = u / 0.45;
    const r = 240 * (1 - k) + 30;
    const parts = [];
    for (let i = 0; i < 40; i++) {
      const a = rnd(seed, i) * TAU, d = (1 - ((k * 2 + rnd(seed, i + 3)) % 1)) * 600;
      parts.push(`<path d="M${n(c.x + Math.cos(a) * d)} ${n(c.y + Math.sin(a) * d)}L${n(c.x + Math.cos(a) * (d + 50))} ${n(c.y + Math.sin(a) * (d + 50))}" stroke="${css(hsl(hue, 90, 75))}" stroke-width="3" opacity=".8"/>`);
    }
    return `<rect x="-600" y="-600" width="2200" height="2200" fill="#000" opacity="${n(0.55 * k)}"/>${parts.join('')}
      <circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r * 1.6)}" fill="${css(hsl(hue, 90, 50))}" opacity=".35" filter="url(#glow-soft)"/>
      <circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r)}" fill="${css(hsl(hue, 85, 38))}" stroke="${css(hsl(hue + 20, 100, 80))}" stroke-width="6"/>
      <circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r * 0.4)}" fill="#fff"/>`;
  }
  const k = (u - 0.45) / 0.55;
  const r = 30 + 1500 * Math.pow(k, 0.5);
  const o = 1 - Math.pow(k, 2);
  return `<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r)}" fill="${css(hsl(hue, 90, 60))}" opacity="${n(0.9 * o)}"/>
    <circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r * 0.72)}" fill="${css(hsl(hue + 30, 100, 82))}" opacity="${n(o)}"/>
    <circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r * 0.42)}" fill="#fff" opacity="${n(o)}"/>
    <ellipse cx="${n(c.x)}" cy="${GROUND}" rx="${n(r * 1.2)}" ry="${n(r * 0.16)}" fill="none" stroke="#fff" stroke-width="${n(14 * o)}" opacity="${n(o)}"/>`;
}

function decay(c, u, seed) {
  const out = [];
  for (let b = 0; b < 7; b++) {
    let x = c.x, y = GROUND + 2;
    const dir = (b - 3) / 3;
    const pts = [[x, y]];
    const steps = Math.floor(2 + u * 14);
    for (let i = 0; i < steps; i++) {
      x += dir * 50 + (rnd(seed, b * 40 + i) - 0.5) * 50;
      y += (rnd(seed, b * 40 + i + 20) - 0.3) * 14;
      pts.push([x, y]);
    }
    out.push(`<polyline points="${pts.map(([a, bb]) => `${n(a)},${n(bb)}`).join(' ')}" fill="none" stroke="#120c08" stroke-width="${n(5 - b * 0.3)}" stroke-linejoin="round"/>`);
  }
  for (let i = 0; i < 22; i++) {
    const x = c.x + (rnd(seed, i + 300) - 0.5) * 700 * u, y = GROUND - rnd(seed, i + 330) * 260 * u;
    out.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(5 + rnd(seed, i) * 9)}" height="${n(5 + rnd(seed, i + 1) * 9)}" fill="#5a4c40" opacity="${n(1 - u * 0.6)}" transform="rotate(${n(rnd(seed, i + 2) * 90)} ${n(x)} ${n(y)})"/>`);
  }
  return out.join('');
}

function bodyLightning(J, u, t, seed, hue) {
  const frame = Math.floor(t * 48);
  const out = [];
  const anchors = ['neck', 'pelvis', 'handF', 'handB', 'kneeF', 'kneeB', 'elbowF', 'ankleF'];
  for (let i = 0; i < 6; i++) {
    const s = seed + frame * 31 + i * 7;
    const a = J[anchors[Math.floor(rnd(s, 1) * anchors.length)]];
    let x = a.x, y = a.y;
    const pts = [[x, y]];
    for (let k = 0; k < 5; k++) { x += (rnd(s, k + 2) - 0.5) * 60; y += (rnd(s, k + 9) - 0.5) * 60; pts.push([x, y]); }
    const d = `M${pts.map(([p, q]) => `${n(p)} ${n(q)}`).join('L')}`;
    out.push(`<path d="${d}" stroke="${css(hsl(hue, 100, 60))}" stroke-width="7" fill="none" opacity=".5" stroke-linejoin="round"/><path d="${d}" stroke="#fff" stroke-width="2.5" fill="none" stroke-linejoin="round"/>`);
  }
  return out.join('');
}

function soundRings(c, u, hue) {
  const out = [];
  for (let i = 0; i < 4; i++) {
    const k = (u * 1.6 - i * 0.18);
    if (k <= 0 || k >= 1) continue;
    out.push(`<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(30 + k * 320)}" fill="none" stroke="${css(hsl(hue, 90, 65))}" stroke-width="${n(14 * (1 - k))}" opacity="${n(1 - k)}"/>`);
  }
  return out.join('');
}

function ribbonPath(pts, w0, w1) {
  if (pts.length < 2) return '';
  const L = [], R = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const d = norm(sub(b, a)), w = w0 + (w1 - w0) * (i / (pts.length - 1));
    L.push(add(p, v(-d.y * w, d.x * w))); R.push(add(p, v(d.y * w, -d.x * w)));
  });
  return `M${L.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}L${R.reverse().map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}Z`;
}

// --------------------------------------------------------------- renderer
function interpCamera(keys, t) {
  if (!keys?.length) return { x: 500, y: 520, z: 1 };
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t <= t) i++;
  const a = keys[i], b = keys[i + 1] ?? a;
  const u = b === a ? 0 : ease(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))));
  return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), z: lerp(a.z, b.z, u), r: lerp(a.r ?? 0, b.r ?? 0, u) };
}

function placeJ(J, actor, dx = 0) {
  const dir = actor.dir ?? 1, ax = (actor.x ?? 500) + dx, BASE = 430;
  const T = (p) => v(ax + dir * (p.x - BASE), p.y);
  const out = {};
  for (const [k, val] of Object.entries(J)) out[k] = val && typeof val === 'object' && 'x' in val ? T(val) : val;
  return out;
}

/**
 * Render one frame of a scene.
 * @param {object} scene  scene definition (see scenes.js) with variant applied
 * @param {object} opts   { t, size, seed }
 */
/**
 * Hit-stop: time slows to a near-freeze for ~2 frames at every impact, then
 * catches up - the beat that makes anime hits land. Built as a monotonic warp
 * of the loop (g(0)=0, g(1)=1), so loops stay seamless.
 */
const warpCache = new WeakMap();
const camCache = new WeakMap();
export function hitStopWarp(scene) {
  if (warpCache.has(scene)) return warpCache.get(scene);
  const hits = (scene.fx ?? []).filter((e) => e.type === 'impact').map((e) => e.at);
  const N = 2000, w = 0.016, depth = 0.85;
  // Content-time playback rate: ~0.15x right at an impact, 1x elsewhere.
  // Display time spent per unit content is 1/rate; integrate and normalise,
  // then invert so each displayed frame maps to the content time to draw.
  const cum = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) {
    const c = (i + 0.5) / N;
    let slow = 0;
    for (const a of hits) { let d = Math.abs(c - a); d = Math.min(d, 1 - d); slow = Math.max(slow, Math.max(0, 1 - d / w)); }
    cum[i + 1] = cum[i] + 1 / (1 - depth * slow * slow * (3 - 2 * slow));
  }
  const total = cum[N];
  const fn = (y) => {
    const target = y * total;
    let lo = 0, hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < target) lo = m; else hi = m; }
    const seg = cum[hi] - cum[lo] || 1;
    return (lo + (target - cum[lo]) / seg) / N;
  };
  warpCache.set(scene, fn);
  return fn;
}

export function renderSceneSVG(scene, { t = 0, size = 1024, seed = 1, warp = true, cutIns = true } = {}) {
  const raw = ((t % 1) + 1) % 1;
  const phase = warp ? hitStopWarp(scene)(raw) : raw;
  const pal = scene.palette;
  const arena = { sky: '', far: '', front: '', ground: flatStage(pal, phase, seed) };

  // Resolve every actor at t (and a little earlier for velocity / smears).
  const actors = scene.actors.map((a) => {
    const sk = stickSkeleton(a.scale ?? 1);
    const track = buildTrack(a, sk, (scene.frames ?? 96) / (scene.fps ?? 24));
    const cache = new Map();
    const solveAt = (tt) => {
      const key = Math.round((((tt % 1) + 1) % 1) * 1e5);
      if (cache.has(key)) return cache.get(key);
      const pose = sampleTrack(track, tt);
      const J = solvePose(pose, sk);
      J.bend = pose.bend ?? 0;
      const r = { pose, J };
      cache.set(key, r);
      return r;
    };
    return { a, sk, solveAt };
  });
  // Personal space: bodies never interpenetrate. Pelvis-to-pelvis distance is
  // kept above a minimum by pushing both fighters apart (smoothly - it is a
  // continuous function of their positions); limbs and weapons still connect.
  const spaceCache = new Map();
  const shiftAt = (tt) => {
    const key = Math.round((((tt % 1) + 1) % 1) * 1e5);
    if (spaceCache.has(key)) return spaceCache.get(key);
    const xs = actors.map((act) => {
      const { J } = act.solveAt(tt);
      const wx = (p) => (act.a.x ?? 500) + (act.a.dir ?? 1) * (p.x - 430);
      // Body column sampled at pelvis, chest and neck (leaning bodies overlap up top).
      return { cols: [wx(J.pelvis), wx(lerpV(J.pelvis, J.neck, 0.6)), wx(J.neck)], x: wx(J.pelvis), y: J.pelvis.y, r: 100 * act.sk.s };
    });
    const dx = xs.map(() => 0);
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) {
        if (Math.abs(xs[i].y - xs[j].y) > 260) continue;   // one is far above the other
        const min = xs[i].r + xs[j].r;
        const s = Math.sign((xs[j].x + dx[j]) - (xs[i].x + dx[i]) || (actors[j].a.x - actors[i].a.x) || 1);
        // Worst overlap along the body column, measured in the push direction.
        let worst = 0;
        for (let k = 0; k < 3; k++) worst = Math.max(worst, min - s * ((xs[j].cols[k] + dx[j]) - (xs[i].cols[k] + dx[i])));
        if (worst <= 0) continue;
        const push = worst / 2;
        dx[i] -= s * push; dx[j] += s * push;
      }
    }
    spaceCache.set(key, dx);
    return dx;
  };

  const jointOf = (ai, name, tt) => {
    const act = actors[ai];
    const { J, pose } = act.solveAt(tt);
    let local;
    if (name === 'tip' || name === 'tipF') {
      const st = act.a.style;
      const hand = st.oneArm === 'F' ? J.handB : st.twoHand ? lerpV(J.handF, J.handB, 0.5) : J.handF;
      const ang = ((pose.katana ?? -60) * Math.PI) / 180;
      const L = st.weapon === 'cleaver' ? 230 : 226;
      local = add(hand, v(Math.cos(ang) * L, Math.sin(ang) * L));
    } else local = stickJoint(J, act.sk, name);
    return placeJ({ p: local }, act.a, shiftAt(tt)[ai]).p;
  };

  // Effects (world space) - collected per layer.
  const back = [], front = [], top = [], under = [];
  let shake = v(0, 0);
  const glowBy = new Map();
  (scene.fx ?? []).forEach((ev, idx) => {
    const u = win(phase, ev);
    if (u == null) return;
    const es = seed + idx * 1013;
    const ai = ev.actor ?? 0;
    const hue = ev.hue ?? scene.actors[ai]?.style?.auraHue ?? 200;
    const p = { uid: 's', aura: { core: hsl(hue, 92, 66), halo: hsl(hue + 18, 88, 52), spark: hsl(hue - 12, 96, 76) } };
    const at = ev.joint ? jointOf(ai, ev.joint, ev.at ?? phase) : null;
    switch (ev.type) {
      case 'realm': under.push(realm(ev, u, phase, at ?? v(500, 500), es)); break;
      case 'redmoon': under.push(redMoon(u, phase, ev)); break;
      case 'slashstorm': front.push(slashStorm(u, phase, es, ev)); break;
      case 'explosion': front.push(explosion(at, u, ev.size ?? 1, hue, es)); break;
      case 'nuke': top.push(nuke(at ?? v(500, 500), u, hue, es)); break;
      case 'decay': back.push(decay(at, u, es)); break;
      case 'lightning': {
        const { J } = actors[ai].solveAt(phase);
        front.push(bodyLightning(placeJ(J, actors[ai].a, shiftAt(phase)[ai]), u, phase, es, hue));
        break;
      }
      case 'rings': front.push(soundRings(at, u, hue)); break;
      case 'glow': glowBy.set(ai, Math.max(glowBy.get(ai) ?? 0, Math.sin(Math.PI * Math.min(1, u)))); break;
      case 'tint': top.push(`<rect x="-600" y="-600" width="2200" height="2200" fill="${css(hsl(hue, ev.sat ?? 80, ev.light ?? 40))}" opacity="${n((ev.amount ?? 0.3) * Math.sin(Math.PI * u))}"/>`); break;
      case 'ribbon': case 'wind': {
        const pts = [];
        const span = ev.span ?? 0.16;
        for (let i = 0; i <= 14; i++) pts.push(jointOf(ai, ev.joint, Math.max(ev.from, phase - span + (span * i) / 14)));
        const o = Math.sin(Math.PI * Math.min(1, u * 1.15));
        if (ev.type === 'ribbon') {
          front.push(`<path d="${ribbonPath(pts, 2, 46)}" fill="${css(hsl(hue, 85, 45))}" opacity="${n(o * 0.75)}"/><path d="${ribbonPath(pts, 1, 26)}" fill="${css(hsl(hue, 90, 70))}" opacity="${n(o * 0.9)}"/><path d="${ribbonPath(pts, 0.5, 8)}" fill="#fff" opacity="${n(o)}"/>`);
        } else {
          for (let k = 0; k < 3; k++) {
            const off = pts.map((q, i) => add(q, v(0, (k - 1) * 26 * (i / pts.length))));
            front.push(`<path d="${ribbonPath(off, 0.5, 10 - k * 2)}" fill="${css(hsl(hue, 60, 85))}" opacity="${n(o * (0.8 - k * 0.2))}"/>`);
          }
        }
        break;
      }
      case 'vortex': {        // wind funnel around a fighter
        const c = jointOf(ai, 'pelvis', phase), env = Math.sin(Math.PI * u);
        for (let i = 0; i < 12; i++) {
          const y = GROUND - 10 - i * 46, rx = (70 + i * 16) * (0.5 + 0.5 * env), a0 = phase * TAU * 4 + i * 1.3;
          const pts = [];
          for (let k = 0; k <= 10; k++) { const a = a0 + (k / 10) * 2.6; pts.push(`${n(c.x + Math.cos(a) * rx)},${n(y + Math.sin(a) * rx * 0.24)}`); }
          front.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${css(hsl(hue, 70, i % 2 ? 78 : 60))}" stroke-width="${n(9 - i * 0.4)}" stroke-linecap="round" stroke-opacity="${n(0.85 * env)}"/>`);
        }
        break;
      }
      case 'waterring': {     // looping rings of water
        const c = jointOf(ai, 'chest', phase), env = Math.sin(Math.PI * u);
        for (let k = 0; k < 3; k++) {
          const rot = phase * 720 + k * 60, rx = (130 + k * 45) * (0.4 + 0.6 * env), ry = rx * 0.34;
          front.push(`<g transform="translate(${n(c.x)} ${n(c.y)}) rotate(${n(rot)})"><ellipse rx="${n(rx)}" ry="${n(ry)}" fill="none" stroke="${css(hsl(hue, 85, 52))}" stroke-width="16" stroke-opacity="${n(0.8 * env)}"/><ellipse rx="${n(rx)}" ry="${n(ry)}" fill="none" stroke="#fff" stroke-width="4" stroke-opacity="${n(env)}" stroke-dasharray="60 40"/><circle cx="${n(rx)}" cy="0" r="12" fill="${css(hsl(hue, 90, 80))}" fill-opacity="${n(env)}"/></g>`);
        }
        break;
      }
      case 'embers': {
        for (let i = 0; i < 46; i++) {
          const x = rnd(es, i) * 1500 - 250 + Math.sin((phase * 2 + rnd(es, i + 5)) * TAU) * 20;
          const y = 980 - ((phase * (1 + (i % 3)) + rnd(es, i + 9)) % 1) * 1000;
          const sz = 6 + rnd(es, i + 13) * 12;
          front.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(sz)}" height="${n(sz)}" fill="${css(hsl(hue + rnd(es, i) * 30, 100, 60))}" fill-opacity="${n(0.5 + rnd(es, i + 2) * 0.5)}" transform="rotate(45 ${n(x)} ${n(y)})"/>`);
        }
        break;
      }
      case 'threads': {       // threads of light rising from the ground
        const c = jointOf(ai, 'pelvis', phase), env = Math.sin(Math.PI * Math.min(1, u * 1.1));
        for (let i = 0; i < 18; i++) {
          const x = c.x + (rnd(es, i) - 0.5) * 620, h = 200 + rnd(es, i + 4) * 800 * Math.min(1, u * 2);
          const wob = Math.sin((phase * 3 + rnd(es, i + 8)) * TAU) * 14;
          back.push(`<path d="M${n(x)} ${GROUND + 6}Q${n(x + wob)} ${n(GROUND - h / 2)} ${n(x - wob * 0.5)} ${n(GROUND - h)}" fill="none" stroke="${css(hsl(hue, 100, 78))}" stroke-width="${n(2 + rnd(es, i + 2) * 4)}" stroke-linecap="round" stroke-opacity="${n(env * 0.9)}"/>`);
        }
        break;
      }
      case 'halo': {
        const env = Math.sin(Math.PI * u);
        front.push(`<ellipse cx="${n(at.x)}" cy="${n(at.y - 30)}" rx="${n(190 * env)}" ry="${n(34 * env)}" fill="none" stroke="${css(hsl(hue, 100, 80))}" stroke-width="7" stroke-opacity="${n(env)}"/><ellipse cx="${n(at.x)}" cy="${n(at.y - 30)}" rx="${n(120 * env)}" ry="${n(20 * env)}" fill="none" stroke="#fff" stroke-width="3" stroke-opacity="${n(env)}"/>`);
        break;
      }
      case 'droplets': {      // glowing droplets that gather into the hands
        const c = jointOf(ai, 'chest', phase), hands = jointOf(ai, 'hands', phase);
        const pull = Math.max(0, (u - 0.75) / 0.25);
        for (let i = 0; i < 18; i++) {
          const fx0 = c.x + (rnd(es, i) - 0.5) * 620, fy0 = c.y - 120 + (rnd(es, i + 3) - 0.5) * 460 + Math.sin((phase * 2 + rnd(es, i + 6)) * TAU) * 14;
          const x = fx0 + (hands.x - fx0) * pull * pull, y = fy0 + (hands.y - fy0) * pull * pull;
          const r = (5 + rnd(es, i + 9) * 9) * Math.min(1, u * 4);
          front.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 2.2)}" fill="${css(hsl(hue, 100, 60))}" fill-opacity=".3"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${css(hsl(hue + 10, 100, 78))}"/><circle cx="${n(x - r * 0.3)}" cy="${n(y - r * 0.3)}" r="${n(r * 0.35)}" fill="#fff"/>`);
        }
        break;
      }
      case 'split': {         // two powers staring each other down
        const env = Math.sin(Math.PI * u);
        top.push(`<rect x="-10" y="-10" width="510" height="1020" fill="${css(hsl(hue, 90, 45))}" fill-opacity="${n(0.38 * env)}"/><rect x="500" y="-10" width="510" height="1020" fill="${css(hsl(ev.hue2 ?? 210, 90, 50))}" fill-opacity="${n(0.38 * env)}"/><rect x="494" y="-10" width="12" height="1020" fill="#fff" fill-opacity="${n(0.8 * env)}"/>`);
        break;
      }
      case 'tendrils': {      // dark whips lashing from the back
        const c = jointOf(ai, 'chest', phase), env = Math.sin(Math.PI * Math.min(1, u * 1.2));
        const dir = actors[ai].a.dir ?? 1;
        for (let i = 0; i < 5; i++) {
          const base = Math.PI + dir * (Math.PI / 2) * 0 - (0.5 + i * 0.5) * 1, len0 = (240 + i * 30) * env;
          const ang = -Math.PI / 2 - dir * (0.5 + i * 0.32);
          const pts = [];
          for (let j = 0; j <= 12; j++) {
            const q = j / 12, wave = Math.sin(phase * TAU * 3 + i * 1.7 + q * 5) * 34 * q;
            pts.push(`${n(c.x + Math.cos(ang) * len0 * q - Math.sin(ang) * wave)},${n(c.y + Math.sin(ang) * len0 * q + Math.cos(ang) * wave)}`);
          }
          back.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="#0b0714" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${pts.join(' ')}" fill="none" stroke="${css(hsl(hue, 100, 68))}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".8"/>`);
        }
        break;
      }
      case 'tunnel': {        // speed-streak tunnel bursting outward
        const env = Math.sin(Math.PI * u);
        for (let i = 0; i < 54; i++) {
          const a = rnd(es, i) * TAU, r0 = 120 + ((phase * 5 + rnd(es, i + 3)) % 1) * 900, L = 120 + rnd(es, i + 6) * 260;
          front.push(`<path d="M${n(at.x + Math.cos(a) * r0)} ${n(at.y + Math.sin(a) * r0)}L${n(at.x + Math.cos(a) * (r0 + L))} ${n(at.y + Math.sin(a) * (r0 + L))}" stroke="${i % 3 ? css(hsl(hue, 95, 70)) : '#ffffff'}" stroke-width="${n(2 + rnd(es, i + 9) * 6)}" stroke-linecap="round" stroke-opacity="${n(env * 0.85)}"/>`);
        }
        break;
      }
      case 'blackhole': {
        const env = Math.sin(Math.PI * Math.min(1, u * 1.3)), c = { x: at.x + (ev.dx ?? 0), y: at.y + (ev.dy ?? -150) };
        const r = 120 * env;
        under.push(`<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r * 1.5)}" fill="none" stroke="${css(hsl(hue, 90, 70))}" stroke-width="${n(18 * env)}" stroke-opacity=".35"/><ellipse cx="${n(c.x)}" cy="${n(c.y)}" rx="${n(r * 2.1)}" ry="${n(r * 0.3)}" fill="none" stroke="#fff" stroke-width="${n(5 * env)}" stroke-opacity=".8" transform="rotate(-18 ${n(c.x)} ${n(c.y)})"/><circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r)}" fill="#000" stroke="#fff" stroke-width="${n(6 * env)}"/>`);
        break;
      }
      case 'afterimage': break; // handled per actor below
      default: {
        // Reuse the single-character effect library for everything else.
        const { J } = actors[ai].solveAt(phase);
        const fx = renderFx({
          p, action: { fx: [ev] }, t: phase, seed: es, J: placeJ(J, actors[ai].a, shiftAt(phase)[ai]),
          jointAt: (name, tt) => jointOf(ai, name === 'hands' ? 'hands' : name, tt),
        });
        back.push(fx.back); front.push(fx.front); top.push(fx.top);
        shake = add(shake, fx.shake);
      }
    }
  });

  // Actors.
  const figures = actors.map((act, ai) => {
    const { a } = act;
    const { pose, J } = act.solveAt(phase);
    const prev = act.solveAt(phase - 0.012).J;
    const velLocal = v((J.pelvis.x - prev.pelvis.x) * 9 + (J.neck.x - prev.neck.x) * 3, (J.pelvis.y - prev.pelvis.y) * 6);
    const face = { ...(pose.face ?? {}), t: phase };
    const glow = Math.max(glowBy.get(ai) ?? 0, pose.glow ?? 0);
    if (glow) face.glow = Math.max(face.glow ?? 0, glow);
    const st = { ...a.style, ...(pose.style ?? {}) };
    const transform = `translate(${n((a.x ?? 500) + shiftAt(phase)[ai])} 0) scale(${a.dir ?? 1} 1) translate(-430 0)`;
    const draw = (J2, prevJ, extra = {}) => drawStick({ st: { ...st, ...extra }, sk: act.sk, J: J2, prevJ, pose, vel: velLocal, t: phase, face, glow });
    const parts = [];
    // Shadow.
    const hgt = GROUND - Math.max(J.ankleF.y, J.ankleB.y);
    parts.push(`<ellipse cx="${n(J.pelvis.x)}" cy="${GROUND + 4}" rx="${n(Math.max(36, 96 - hgt * 0.2) * act.sk.s)}" ry="${n(12 * act.sk.s)}" fill="#000" opacity="${n(Math.max(0.1, 0.35 - hgt * 0.001))}"/>`);
    // Afterimages.
    for (const ev of scene.fx ?? []) {
      if (ev.type !== 'afterimage' || (ev.actor ?? 0) !== ai || win(phase, ev) == null) continue;
      for (let k = 4; k >= 1; k--) {
        const g = act.solveAt(phase - k * 0.022).J;
        parts.push(`<g opacity="${n(0.32 - k * 0.06)}">${drawStick({ st: { ...st, color: tint(st.color, 1.2), coat: null, cape: null, scarf: null }, sk: act.sk, J: g, prevJ: null, pose, vel: v(0, 0), t: phase, face: {} })}</g>`);
      }
    }
    // Clear-sight / transparency: glowing outline copy + see-through body.
    if (pose.xray) {
      const col = css(hsl(st.auraHue ?? 180, 90, 70));
      parts.push(`<g opacity="${n(0.7 * pose.xray)}" filter="url(#glow-soft)">${draw(J, null, { color: hsl(st.auraHue ?? 180, 90, 70), coat: null, cape: null, scarf: null })}</g>`);
      parts.push(`<g opacity="${n(1 - 0.55 * pose.xray)}">${draw(J, prev)}</g>`);
      parts.push(`<g fill="none" stroke="${col}" stroke-width="3" opacity="${n(pose.xray)}"><path d="M${n(J.pelvis.x)} ${n(J.pelvis.y)}L${n(J.neck.x)} ${n(J.neck.y)}"/><circle cx="${n(J.neck.x)}" cy="${n(J.neck.y + 60)}" r="10"/></g>`);
    } else {
      // Element glow around a powered-up body.
      if (glow > 0.05 && st.auraHue != null) {
        parts.push(`<g opacity="${n(0.55 * glow)}" filter="url(#glow-big)">${draw(J, null, { color: hsl(st.auraHue, 95, 60), coat: null, cape: null, scarf: null })}</g>`);
      }
      parts.push(draw(J, prev));
    }
    return { z: a.z ?? ai, svg: `<g transform="${transform}">${parts.join('')}</g>` };
  }).sort((x, y) => x.z - y.z).map((f) => f.svg);

  // Camera. Variant 2 editions mirror the whole picture.
  const mirror = scene.mirror ? 'translate(1000 0) scale(-1 1)' : '';
  // Auto-framing: the camera always holds every fighter (head to feet, hands,
  // weapon tips) in frame with headroom, smoothed over time so it glides.
  if (!camCache.has(scene)) {
    const M = 96, raw = [];
    for (let i = 0; i < M; i++) {
      const tt = i / M;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9;
      actors.forEach((act, ai) => {
        const names = ['head', 'handF', 'handB', 'ankleF', 'ankleB', 'pelvis'];
        if (act.a.style.weapon) names.push('tipF');
        for (const nm of names) {
          const q = jointOf(ai, nm, tt);
          const pad = nm === 'head' ? act.sk.headR + 30 : 30;
          x0 = Math.min(x0, q.x - pad); x1 = Math.max(x1, q.x + pad); y0 = Math.min(y0, q.y - pad);
        }
      });
      // Effects that burst at a joint must be in frame too.
      for (const ev of scene.fx ?? []) {
        if (!ev.joint || !['explosion', 'impact', 'rings'].includes(ev.type)) continue;
        const from = ev.at ?? ev.from, to = ev.at != null ? ev.at + (ev.dur ?? 0.1) : ev.to;
        if (tt < from - 0.12 || tt > to + 0.04) continue;
        const q = jointOf(ev.actor ?? 0, ev.joint, from);
        const pad = (ev.type === 'explosion' ? 230 : 130) * (ev.size ?? 1);
        x0 = Math.min(x0, q.x - pad); x1 = Math.max(x1, q.x + pad); y0 = Math.min(y0, q.y - pad);
      }
      const y1 = GROUND + 40;
      const z = Math.max(0.72, Math.min(1.75, 1000 / Math.max((x1 - x0) * 1.22 + 110, (y1 - y0) * 1.16 + 80)));
      raw.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 - 20, z });
    }
    let cur = raw;
    for (let pass = 0; pass < 2; pass++) {
      cur = cur.map((_, i) => {
        const acc = { x: 0, y: 0, z: 0 }; const R = 9;
        for (let k = -R; k <= R; k++) { const q = cur[(i + k + M) % M]; acc.x += q.x; acc.y += q.y; acc.z += q.z; }
        return { x: acc.x / (2 * R + 1), y: acc.y / (2 * R + 1), z: acc.z / (2 * R + 1) };
      });
    }
    // Never zoom tighter than the widest moment nearby needs.
    cur = cur.map((c, i) => { let z = c.z; for (let k = -6; k <= 6; k++) z = Math.min(z, raw[(i + k + M) % M].z * 1.04); return { ...c, z }; });
    camCache.set(scene, cur);
  }
  const camArr = camCache.get(scene);
  const cf = phase * camArr.length, ci = Math.floor(cf) % camArr.length, cj = (ci + 1) % camArr.length, cu = cf - Math.floor(cf);
  const cam = { x: lerp(camArr[ci].x, camArr[cj].x, cu), y: lerp(camArr[ci].y, camArr[cj].y, cu), z: lerp(camArr[ci].z, camArr[cj].z, cu), r: 0 };
  // Handheld drift (integer frequencies keep the loop seamless).
  cam.x += Math.sin(phase * TAU) * 5 + Math.sin(phase * TAU * 3 + 1) * 2;
  cam.y += Math.sin(phase * TAU * 2 + 2) * 3;
  cam.r = (cam.r ?? 0) + Math.sin(phase * TAU * 2) * 0.5;
  const sx = shake.x, sy = shake.y;
  const camT = `translate(${n(500 + sx)} ${n(500 + sy)}) rotate(${n(cam.r ?? 0)}) scale(${n(cam.z)}) translate(${n(-cam.x)} ${n(-cam.y)})`;
  const farT = `translate(${n(500 + sx * 0.5)} ${n(500 + sy * 0.5)}) scale(${n(1 + (cam.z - 1) * 0.35)}) translate(${n(-(500 + (cam.x - 500) * 0.3))} ${n(-(520 + (cam.y - 520) * 0.3))})`;

  const frontT = `translate(${n(500 + sx * 1.4)} ${n(500 + sy * 1.4)}) scale(${n(1 + (cam.z - 1) * 1.3)}) translate(${n(-(500 + (cam.x - 500) * 1.5))} ${n(-(520 + (cam.y - 520) * 1.2))})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${W} ${H}">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${css(pal.sky0)}"/><stop offset=".7" stop-color="${css(pal.sky1)}"/><stop offset="1" stop-color="${css(pal.sky2 ?? pal.sky1)}"/></linearGradient>
  <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${css(tint(pal.ground, 1.12))}"/><stop offset=".25" stop-color="${css(pal.ground)}"/><stop offset="1" stop-color="${css(shade(pal.ground, 1.25))}"/></linearGradient>
  <linearGradient id="groundCam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${css(tint(pal.ground, 1.15))}" stop-opacity="0"/><stop offset=".05" stop-color="${css(tint(pal.ground, 1.15))}"/><stop offset="1" stop-color="${css(shade(pal.ground, 1.9))}"/></linearGradient>
  <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${css(pal.haze ?? pal.sky2 ?? pal.sky1)}" stop-opacity="0"/><stop offset=".5" stop-color="${css(pal.haze ?? pal.sky2 ?? pal.sky1)}" stop-opacity=".8"/><stop offset="1" stop-color="${css(pal.haze ?? pal.sky2 ?? pal.sky1)}" stop-opacity="0"/></linearGradient>
  <radialGradient id="vig" cx=".5" cy=".5" r=".72"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient>
  <radialGradient id="realm-core" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".2" stop-color="${css(hsl(230, 90, 70))}" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  <filter id="glow-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="glow-big" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>
  ${fxDefs({ uid: 's', aura: { core: hsl(scene.actors[0].style.auraHue ?? 200, 92, 66), halo: hsl((scene.actors[0].style.auraHue ?? 200) + 18, 88, 52), spark: hsl((scene.actors[0].style.auraHue ?? 200) - 12, 96, 76) } }, 's')}
</defs>
<rect width="${W}" height="${H}" fill="${css(pal.sky0)}"/>
<g transform="${mirror}"><g transform="${farT}">${arena.sky}${arena.far}</g>
<g transform="${camT}">
  ${arena.ground}
  ${under.join('')}
  ${back.join('')}
  ${figures.join('')}
  ${front.join('')}
</g>
<g transform="${frontT}">${arena.front ?? ''}</g>
<g transform="translate(${n(sx)} ${n(sy)})">${top.join('')}</g></g>
<rect width="${W}" height="${H}" fill="${css(pal.grade ?? hsl(0, 0, 0))}" opacity="${n(pal.gradeA ?? 0)}"/>
<rect width="${W}" height="${H}" fill="url(#vig)"/>
</svg>`;
}
