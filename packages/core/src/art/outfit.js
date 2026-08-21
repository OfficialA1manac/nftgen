// Outfits, headwear and eyewear.
//
// The torso is one silhouette per build; each outfit then paints its own
// collar, trim and shoulder treatment on top. The collar is doing most of the
// identification work at portrait crop, so that is where the detail goes.

import { CX, FACE, M, L, C, Q, torsoPath, BUILDS, n } from './geometry.js';
import { css, shade, tint, hsl } from '../util/color.js';

const SY = FACE.shoulderY;

export function outfitDefs(p, uid) {
  return `
    <linearGradient id="of-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${css(p.outfitLight)}"/>
      <stop offset=".4" stop-color="${css(p.outfit)}"/>
      <stop offset="1" stop-color="${css(p.outfitShade)}"/>
    </linearGradient>
    <linearGradient id="ofa-${uid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${css(p.accentLight)}"/>
      <stop offset="1" stop-color="${css(p.accent)}"/>
    </linearGradient>`;
}

export function body(p, traits, build, { breathe = 0 } = {}) {
  const b = BUILDS[build] ?? BUILDS.average;
  const id = traits.outfit?.id ?? 'academy';
  const line = css(p.outfitLine);
  const fill = `url(#of-${p.uid})`;
  const scale = 1 + breathe * 0.012;

  const parts = [
    `<path d="${torsoPath(build)}" fill="${fill}" stroke="${line}" stroke-width="3.5"/>`,
    `<path d="${collarShadow(b)}" fill="${css(p.outfitDeep)}" opacity=".5"/>`,
  ];

  parts.push(OUTFITS[id] ? OUTFITS[id](p, b, traits) : OUTFITS.academy(p, b, traits));

  return `<g transform="translate(${CX} ${SY}) scale(${n(scale)}) translate(${-CX} ${-SY})">${parts.join('')}</g>`;
}

function collarShadow(b) {
  return [
    M(CX - b.neckW - 8, SY - 26),
    C(CX - 30, SY + 34, CX + 30, SY + 34, CX + b.neckW + 8, SY - 26),
    L(CX + b.neckW + 16, SY + 6),
    C(CX + 30, SY + 62, CX - 30, SY + 62, CX - b.neckW - 16, SY + 6),
    'Z',
  ].join('');
}

/** V-neck lapels used by several outfits. */
function lapels(p, b, depth = 120, spread = 74) {
  const line = css(p.outfitLine);
  const l = [
    M(CX - b.neckW - 6, SY - 24),
    L(CX, SY + depth),
    L(CX - spread, SY + 40),
    'Z',
  ].join('');
  const r = [
    M(CX + b.neckW + 6, SY - 24),
    L(CX, SY + depth),
    L(CX + spread, SY + 40),
    'Z',
  ].join('');
  return `<path d="${l}" fill="${css(p.outfitLight)}" stroke="${line}" stroke-width="3"/>
          <path d="${r}" fill="${css(p.outfitShade)}" stroke="${line}" stroke-width="3"/>`;
}

/** Exposed chest/undershirt wedge below the collar. */
function chestWedge(p, depth = 118) {
  const d = M(CX - 52, SY + 2) + L(CX, SY + depth) + L(CX + 52, SY + 2) + 'Z';
  return `<path d="${d}" fill="${css(p.skinShade)}"/>`;
}

const OUTFITS = {
  academy: (p, b) => {
    const line = css(p.outfitLine);
    return `
      ${chestWedge(p, 96)}
      <path d="${M(CX - 70, SY - 16) + L(CX - 6, SY + 92) + L(CX - 96, SY + 46) + 'Z'}" fill="#f5f7fb" stroke="${line}" stroke-width="3"/>
      <path d="${M(CX + 70, SY - 16) + L(CX + 6, SY + 92) + L(CX + 96, SY + 46) + 'Z'}" fill="#e7ebf3" stroke="${line}" stroke-width="3"/>
      <path d="${M(CX - 26, SY + 78) + L(CX + 26, SY + 78) + L(CX + 16, SY + 116) + L(CX - 16, SY + 116) + 'Z'}" fill="${css(p.accent)}" stroke="${line}" stroke-width="3"/>
      <path d="${M(CX - 18, SY + 116) + L(CX + 18, SY + 116) + L(CX + 30, SY + 210) + L(CX, SY + 240) + L(CX - 30, SY + 210) + 'Z'}" fill="${css(p.accentShade)}" stroke="${line}" stroke-width="3"/>
      <path d="${M(CX - b.shoulder - 6, SY + 130) + L(CX - b.shoulder + 44, SY + 130)}" stroke="${css(p.accent)}" stroke-width="10" stroke-linecap="round"/>
      <path d="${M(CX + b.shoulder + 6, SY + 130) + L(CX + b.shoulder - 44, SY + 130)}" stroke="${css(p.accent)}" stroke-width="10" stroke-linecap="round"/>`;
  },

  street: (p, b) => {
    const line = css(p.outfitLine);
    const hoodie = css(shade(p.outfit, 0.5));
    return `
      <path d="${M(CX - 120, SY + 10) + C(CX - 60, SY + 96, CX + 60, SY + 96, CX + 120, SY + 10) + L(CX + 150, SY + 70) + C(CX + 60, SY + 176, CX - 60, SY + 176, CX - 150, SY + 70) + 'Z'}" fill="${hoodie}" stroke="${line}" stroke-width="3.5"/>
      ${chestWedge(p, 70)}
      <path d="${M(CX - 14, SY + 62) + L(CX - 26, SY + 220)}" stroke="${css(p.accentLight)}" stroke-width="8" stroke-linecap="round"/>
      <path d="${M(CX + 14, SY + 62) + L(CX + 26, SY + 220)}" stroke="${css(p.accentLight)}" stroke-width="8" stroke-linecap="round"/>
      <circle cx="${CX - 26}" cy="${SY + 226}" r="9" fill="${css(p.accent)}"/>
      <circle cx="${CX + 26}" cy="${SY + 226}" r="9" fill="${css(p.accent)}"/>
      <rect x="${CX - b.shoulder + 10}" y="${SY + 150}" width="70" height="26" rx="13" fill="${css(p.accent)}" opacity=".9"/>`;
  },

  kimono: (p, b) => {
    const line = css(p.outfitLine);
    return `
      ${lapels(p, b, 150, 96)}
      <path d="${M(CX - 96, SY + 40) + L(CX, SY + 152) + L(CX + 96, SY + 40) + L(CX + 108, SY + 66) + L(CX, SY + 184) + L(CX - 108, SY + 66) + 'Z'}" fill="#f4f1ea" stroke="${line}" stroke-width="3"/>
      <rect x="${CX - 150}" y="${SY + 214}" width="300" height="62" fill="${css(p.accent)}" stroke="${line}" stroke-width="3.5"/>
      <rect x="${CX - 150}" y="${SY + 234}" width="300" height="14" fill="${css(p.accentLight)}" opacity=".8"/>
      ${sakuraPrint(p, b)}`;
  },

  'battle-coat': (p, b) => {
    const line = css(p.outfitLine);
    return `
      <path d="${M(CX - b.shoulder - 20, SY + 60) + C(CX - b.shoulder - 44, SY + 150, CX - b.shoulder - 40, SY + 240, CX - b.shoulder - 10, SY + 300) + L(CX - b.shoulder + 60, SY + 280) + C(CX - b.shoulder + 30, SY + 200, CX - b.shoulder + 30, SY + 130, CX - b.shoulder + 44, SY + 74) + 'Z'}" fill="${css(p.outfitDeep)}" stroke="${line}" stroke-width="3"/>
      <path d="${M(CX + b.shoulder + 20, SY + 60) + C(CX + b.shoulder + 44, SY + 150, CX + b.shoulder + 40, SY + 240, CX + b.shoulder + 10, SY + 300) + L(CX + b.shoulder - 60, SY + 280) + C(CX + b.shoulder - 30, SY + 200, CX + b.shoulder - 30, SY + 130, CX + b.shoulder - 44, SY + 74) + 'Z'}" fill="${css(p.outfitDeep)}" stroke="${line}" stroke-width="3"/>
      ${lapels(p, b, 132, 88)}
      <path d="${M(CX - b.neckW - 20, SY - 34) + C(CX - 40, SY + 20, CX + 40, SY + 20, CX + b.neckW + 20, SY - 34) + L(CX + b.neckW + 30, SY - 76) + C(CX + 40, SY - 20, CX - 40, SY - 20, CX - b.neckW - 30, SY - 76) + 'Z'}" fill="${css(p.outfitShade)}" stroke="${line}" stroke-width="3.5"/>
      <rect x="${CX - 130}" y="${SY + 190}" width="260" height="30" rx="6" fill="${css(p.accentShade)}" stroke="${line}" stroke-width="3"/>
      <circle cx="${CX}" cy="${SY + 205}" r="18" fill="${css(p.accentLight)}" stroke="${line}" stroke-width="3"/>`;
  },

  'shrine-robes': (p, b) => {
    const line = css(p.outfitLine);
    return `
      <path d="${torsoPath(b === BUILDS.broad ? 'broad' : 'average')}" fill="#fbfbfb" stroke="${line}" stroke-width="3.5"/>
      ${lapels({ ...p, outfitLight: hsl(0, 0, 99), outfitShade: hsl(0, 0, 92), outfitLine: p.outfitLine }, b, 150, 92)}
      <path d="${M(CX - b.chest - 16, SY + 250) + L(CX + b.chest + 16, SY + 250) + L(CX + b.chest + 16, 1010) + L(CX - b.chest - 16, 1010) + 'Z'}" fill="${css(hsl(2, 78, 52))}" stroke="${line}" stroke-width="3"/>
      <path d="${M(CX - 46, SY + 30) + L(CX + 46, SY + 30) + L(CX + 30, SY + 250) + L(CX - 30, SY + 250) + 'Z'}" fill="${css(p.accent)}" opacity=".9"/>
      ${shideStrips(p)}`;
  },

  'idol-stage': (p, b) => {
    const line = css(p.outfitLine);
    return `
      <path d="${M(CX - 130, SY + 6) + C(CX - 60, SY + 82, CX + 60, SY + 82, CX + 130, SY + 6) + L(CX + 140, SY + 44) + C(CX + 60, SY + 128, CX - 60, SY + 128, CX - 140, SY + 44) + 'Z'}" fill="${css(p.accentLight)}" stroke="${line}" stroke-width="3"/>
      ${chestWedge(p, 60)}
      ${frills(p, SY + 120, b.chest * 0.9, 9)}
      ${frills(p, SY + 210, b.chest * 1.05, 11)}
      <path d="${M(CX - 60, SY + 96) + L(CX + 60, SY + 96) + L(CX + 40, SY + 190) + L(CX - 40, SY + 190) + 'Z'}" fill="${css(p.outfitLight)}" stroke="${line}" stroke-width="3"/>
      ${star(CX, SY + 140, 26, p)}
      <rect x="${CX - b.shoulder + 4}" y="${SY + 92}" width="46" height="18" rx="9" fill="${css(p.accent)}"/>
      <rect x="${CX + b.shoulder - 50}" y="${SY + 92}" width="46" height="18" rx="9" fill="${css(p.accent)}"/>`;
  },

  'mech-suit': (p, b) => {
    const line = css(p.outfitLine);
    const plate = css(shade(p.outfit, 0.4));
    return `
      <path d="${M(CX - b.shoulder - 16, SY + 54) + C(CX - b.shoulder - 40, SY + 120, CX - b.shoulder - 30, SY + 180, CX - b.shoulder + 6, SY + 210) + L(CX - b.shoulder + 78, SY + 178) + C(CX - b.shoulder + 50, SY + 130, CX - b.shoulder + 46, SY + 92, CX - b.shoulder + 40, SY + 66) + 'Z'}" fill="${plate}" stroke="${line}" stroke-width="3"/>
      <path d="${M(CX + b.shoulder + 16, SY + 54) + C(CX + b.shoulder + 40, SY + 120, CX + b.shoulder + 30, SY + 180, CX + b.shoulder - 6, SY + 210) + L(CX + b.shoulder - 78, SY + 178) + C(CX + b.shoulder - 50, SY + 130, CX + b.shoulder - 46, SY + 92, CX + b.shoulder - 40, SY + 66) + 'Z'}" fill="${plate}" stroke="${line}" stroke-width="3"/>
      <path d="${M(CX - 96, SY + 10) + L(CX + 96, SY + 10) + L(CX + 78, SY + 172) + L(CX, SY + 206) + L(CX - 78, SY + 172) + 'Z'}" fill="${css(p.outfitLight)}" stroke="${line}" stroke-width="3.5"/>
      <circle cx="${CX}" cy="${SY + 96}" r="34" fill="${css(p.accent)}" stroke="${line}" stroke-width="4"/>
      <circle cx="${CX}" cy="${SY + 96}" r="16" fill="${css(p.accentLight)}"/>
      ${[0, 1, 2].map((i) => `<rect x="${CX - 70}" y="${SY + 150 + i * 24}" width="140" height="8" rx="4" fill="${css(p.accentShade)}" opacity=".85"/>`).join('')}
      <path d="${M(CX - b.neckW - 24, SY - 40) + L(CX + b.neckW + 24, SY - 40) + L(CX + b.neckW + 34, SY + 6) + L(CX - b.neckW - 34, SY + 6) + 'Z'}" fill="${plate}" stroke="${line}" stroke-width="3"/>`;
  },

  ceremonial: (p, b) => {
    const line = css(p.outfitLine);
    const gold = css(hsl(44, 82, 60));
    return `
      <path d="${M(CX - b.shoulder - 26, SY + 40) + C(CX - b.shoulder - 60, SY + 120, CX - b.shoulder - 50, SY + 200, CX - b.shoulder - 2, SY + 240) + L(CX - b.shoulder + 76, SY + 200) + C(CX - b.shoulder + 40, SY + 140, CX - b.shoulder + 40, SY + 90, CX - b.shoulder + 44, SY + 56) + 'Z'}" fill="${gold}" stroke="${line}" stroke-width="3.5"/>
      <path d="${M(CX + b.shoulder + 26, SY + 40) + C(CX + b.shoulder + 60, SY + 120, CX + b.shoulder + 50, SY + 200, CX + b.shoulder + 2, SY + 240) + L(CX + b.shoulder - 76, SY + 200) + C(CX + b.shoulder - 40, SY + 140, CX + b.shoulder - 40, SY + 90, CX + b.shoulder - 44, SY + 56) + 'Z'}" fill="${gold}" stroke="${line}" stroke-width="3.5"/>
      <path d="${M(CX - 104, SY + 4) + L(CX + 104, SY + 4) + L(CX + 84, SY + 240) + L(CX - 84, SY + 240) + 'Z'}" fill="${css(p.outfitShade)}" stroke="${line}" stroke-width="3.5"/>
      <path d="${M(CX - 60, SY + 24) + L(CX + 60, SY + 24) + L(CX + 48, SY + 226) + L(CX - 48, SY + 226) + 'Z'}" fill="${gold}" opacity=".28"/>
      ${[0, 1, 2, 3].map((i) => `<circle cx="${CX}" cy="${SY + 56 + i * 48}" r="12" fill="${gold}" stroke="${line}" stroke-width="3"/>`).join('')}
      <path d="${M(CX - b.neckW - 30, SY - 60) + L(CX - b.neckW - 6, SY + 10) + L(CX + b.neckW + 6, SY + 10) + L(CX + b.neckW + 30, SY - 60) + C(CX + 40, SY - 10, CX - 40, SY - 10, CX - b.neckW - 30, SY - 60) + 'Z'}" fill="${gold}" stroke="${line}" stroke-width="3.5"/>`;
  },

  regalia: (p, b) => {
    const line = css(p.outfitLine);
    const gold = css(hsl(46, 92, 66));
    return `
      ${OUTFITS.ceremonial(p, b)}
      <path d="${M(CX - b.shoulder - 40, SY + 30) + C(CX - b.shoulder - 120, SY + 260, CX - b.shoulder - 80, SY + 620, CX - b.shoulder - 30, 1010) + L(CX - b.shoulder + 120, 1010) + C(CX - b.shoulder + 40, SY + 560, CX - b.shoulder + 30, SY + 240, CX - b.shoulder + 40, SY + 60) + 'Z'}" fill="${css(p.accentShade)}" opacity=".9" stroke="${line}" stroke-width="3"/>
      <path d="${M(CX + b.shoulder + 40, SY + 30) + C(CX + b.shoulder + 120, SY + 260, CX + b.shoulder + 80, SY + 620, CX + b.shoulder + 30, 1010) + L(CX + b.shoulder - 120, 1010) + C(CX + b.shoulder - 40, SY + 560, CX + b.shoulder - 30, SY + 240, CX + b.shoulder - 40, SY + 60) + 'Z'}" fill="${css(p.accentShade)}" opacity=".9" stroke="${line}" stroke-width="3"/>
      ${star(CX, SY + 96, 34, { ...p, accentLight: hsl(48, 96, 78) })}
      <path d="${M(CX - 150, SY + 260) + L(CX + 150, SY + 260)}" stroke="${gold}" stroke-width="6"/>`;
  },
};

function sakuraPrint(p, b) {
  const out = [];
  const pts = [[-110, 300], [-40, 380], [80, 320], [130, 420], [-90, 460], [30, 500]];
  for (const [dx, dy] of pts) {
    out.push(petalFlower(CX + dx, SY + dy, 16, css(tint(p.accent, 1.2))));
  }
  return out.join('');
}

function petalFlower(x, y, r, fill) {
  const petals = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    petals.push(`<ellipse cx="${n(x + Math.cos(a) * r * 0.7)}" cy="${n(y + Math.sin(a) * r * 0.7)}" rx="${n(r * 0.52)}" ry="${n(r * 0.72)}" fill="${fill}" transform="rotate(${n((a * 180) / Math.PI + 90)} ${n(x + Math.cos(a) * r * 0.7)} ${n(y + Math.sin(a) * r * 0.7)})"/>`);
  }
  return petals.join('');
}

function shideStrips(p) {
  const out = [];
  for (const side of [-1, 1]) {
    const x = CX + side * 120;
    out.push(`<path d="${M(x - 14, SY + 40) + L(x + 14, SY + 40) + L(x + 14, SY + 96) + L(x - 2, SY + 96) + L(x - 2, SY + 140) + L(x - 20, SY + 140) + 'Z'}" fill="#fff" stroke="${css(p.outfitLine)}" stroke-width="2.5"/>`);
  }
  return out.join('');
}

function frills(p, y, w, count) {
  const out = [];
  const step = (w * 2) / count;
  for (let i = 0; i < count; i++) {
    const x = CX - w + i * step + step / 2;
    out.push(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(step * 0.62)}" ry="26" fill="${i % 2 ? css(p.outfitLight) : '#ffffff'}" stroke="${css(p.outfitLine)}" stroke-width="2.5"/>`);
  }
  return out.join('');
}

function star(x, y, r, p) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.44 : r;
    pts.push(`${n(x + Math.cos(a) * rr)},${n(y + Math.sin(a) * rr)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${css(p.accentLight)}" stroke="${css(p.outfitLine)}" stroke-width="3"/>`;
}

/** Headwear sits above the bangs, so it is drawn after front hair. */
export function headwear(p, traits, sway) {
  const id = traits.headwear?.id ?? 'none';
  const line = css(p.outfitLine);
  const top = FACE.top;

  switch (id) {
    case 'ribbon': {
      const x = CX + 96, y = top + 26;
      return `<path d="${M(x, y) + L(x - 56, y - 30) + L(x - 50, y + 30) + 'Z'}" fill="${css(p.accent)}" stroke="${line}" stroke-width="3"/>
              <path d="${M(x, y) + L(x + 56, y - 32) + L(x + 50, y + 28) + 'Z'}" fill="${css(p.accentLight)}" stroke="${line}" stroke-width="3"/>
              <circle cx="${n(x)}" cy="${n(y)}" r="13" fill="${css(p.accentShade)}" stroke="${line}" stroke-width="3"/>`;
    }
    case 'hairpin': {
      const x = CX - 92, y = top + 62;
      return `<rect x="${n(x - 34)}" y="${n(y)}" width="68" height="10" rx="5" fill="${css(p.accent)}" stroke="${line}" stroke-width="2.5" transform="rotate(-14 ${n(x)} ${n(y)})"/>
              ${petalFlower(x + 30, y - 6, 18, css(p.accentLight))}`;
    }
    case 'fox-ears': {
      const out = [];
      for (const side of [-1, 1]) {
        const x = CX + side * 104, y = top - 34;
        out.push(`<path d="${M(x - side * 40, y + 76) + L(x + side * 6, y - 74) + L(x + side * 52, y + 52) + 'Z'}" fill="${css(p.hair)}" stroke="${css(p.hairLine)}" stroke-width="3.5"/>`);
        out.push(`<path d="${M(x - side * 18, y + 60) + L(x + side * 6, y - 34) + L(x + side * 32, y + 46) + 'Z'}" fill="${css(p.blush)}" opacity=".85"/>`);
      }
      return out.join('');
    }
    case 'circlet': {
      const y = top + 78;
      return `<path d="${M(CX - 132, y - 6) + Q(CX, y + 44, CX + 132, y - 6)}" fill="none" stroke="${css(hsl(46, 78, 62))}" stroke-width="9" stroke-linecap="round"/>
              <circle cx="${CX}" cy="${n(y + 26)}" r="14" fill="${css(p.accentLight)}" stroke="${line}" stroke-width="3"/>`;
    }
    case 'horns': {
      const out = [];
      for (const side of [-1, 1]) {
        const x = CX + side * 92, y = top + 6;
        out.push(`<path d="${M(x - side * 24, y + 20) + C(x + side * 6, y - 60, x + side * 62, y - 92, x + side * 84, y - 120) + C(x + side * 60, y - 60, x + side * 44, y - 20, x + side * 22, y + 30) + 'Z'}" fill="${css(shade(p.accent, 1.2))}" stroke="${line}" stroke-width="3.5"/>`);
      }
      return out.join('');
    }
    case 'halo': {
      const y = top - 96 - sway * 0.5;
      return `<ellipse cx="${CX}" cy="${n(y)}" rx="112" ry="26" fill="none" stroke="${css(hsl(48, 96, 72))}" stroke-width="12" opacity=".95"/>
              <ellipse cx="${CX}" cy="${n(y)}" rx="112" ry="26" fill="none" stroke="#fff" stroke-width="4" opacity=".7"/>`;
    }
    case 'oni-mask': {
      const y = top - 30;
      return `<path d="${M(CX - 116, y) + C(CX - 130, y - 96, CX + 130, y - 96, CX + 116, y) + C(CX + 60, y + 34, CX - 60, y + 34, CX - 116, y) + 'Z'}" fill="${css(hsl(2, 74, 46))}" stroke="${line}" stroke-width="4"/>
              <path d="${M(CX - 74, y - 40) + L(CX - 26, y - 22)}" stroke="#fff" stroke-width="9" stroke-linecap="round"/>
              <path d="${M(CX + 74, y - 40) + L(CX + 26, y - 22)}" stroke="#fff" stroke-width="9" stroke-linecap="round"/>
              <path d="${M(CX - 56, y + 6) + Q(CX, y + 30, CX + 56, y + 6)}" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
              <path d="${M(CX - 96, y - 70) + L(CX - 116, y - 124) + L(CX - 62, y - 92) + 'Z'}" fill="${css(hsl(40, 20, 92))}" stroke="${line}" stroke-width="3"/>
              <path d="${M(CX + 96, y - 70) + L(CX + 116, y - 124) + L(CX + 62, y - 92) + 'Z'}" fill="${css(hsl(40, 20, 92))}" stroke="${line}" stroke-width="3"/>`;
    }
    case 'crown': {
      const y = top - 6;
      const pts = [-120, -60, 0, 60, 120];
      const spikes = pts.map((dx, i) => `${n(CX + dx)},${n(y - (i % 2 ? 92 : 54))}`).join(' ');
      return `<polygon points="${n(CX - 140)},${n(y + 20)} ${spikes} ${n(CX + 140)},${n(y + 20)}" fill="${css(hsl(280, 20, 12))}" stroke="${css(p.accentLight)}" stroke-width="5"/>
              ${pts.map((dx, i) => `<circle cx="${n(CX + dx)}" cy="${n(y - (i % 2 ? 92 : 54))}" r="10" fill="${css(p.accentLight)}"/>`).join('')}`;
    }
    default:
      return '';
  }
}

export function eyewear(p, traits) {
  const id = traits.eyewear?.id ?? 'none';
  const line = css(p.outfitLine);
  const y = FACE.eyeY;
  const lensW = 108, lensH = 78;

  switch (id) {
    case 'glasses':
      return `<g fill="#ffffff" fill-opacity=".14" stroke="${css(shade(p.accent, 0.6))}" stroke-width="6">
                <rect x="${CX - 166}" y="${n(y - lensH / 2)}" width="${lensW}" height="${lensH}" rx="16"/>
                <rect x="${CX + 58}" y="${n(y - lensH / 2)}" width="${lensW}" height="${lensH}" rx="16"/>
                <path d="${M(CX - 58, y) + L(CX + 58, y)}"/>
                <path d="${M(CX - 166, y - 8) + L(CX - 204, y - 20)}"/>
                <path d="${M(CX + 166, y - 8) + L(CX + 204, y - 20)}"/>
              </g>
              <path d="${M(CX - 156, y + 22) + L(CX - 96, y - 26)}" stroke="#fff" stroke-width="7" opacity=".55" stroke-linecap="round"/>`;
    case 'visor':
      return `<path d="${M(CX - 190, y - 40) + L(CX + 190, y - 40) + L(CX + 172, y + 34) + L(CX - 172, y + 34) + 'Z'}" fill="${css(shade(p.accent, 2))}" fill-opacity=".82" stroke="${css(p.accentLight)}" stroke-width="5"/>
              <path d="${M(CX - 150, y + 12) + L(CX + 130, y - 24)}" stroke="${css(p.accentLight)}" stroke-width="5" opacity=".9"/>
              <path d="${M(CX - 150, y + 26) + L(CX - 30, y + 10)}" stroke="${css(p.accentLight)}" stroke-width="4" opacity=".6"/>`;
    case 'eyepatch': {
      const x = CX + 122;
      return `<path d="${M(x - 76, y - 56) + L(x + 62, y - 56) + L(x + 62, y + 58) + L(x - 76, y + 58) + 'Z'}" fill="${css(hsl(240, 12, 14))}" stroke="${line}" stroke-width="4" rx="10"/>
              <path d="${M(CX - 170, y - 74) + L(x + 66, y - 62)}" stroke="${css(hsl(240, 12, 14))}" stroke-width="10"/>
              <path d="${M(x - 40, y - 20) + L(x + 30, y + 26)}" stroke="${css(p.accentLight)}" stroke-width="5" opacity=".8"/>`;
    }
    case 'shades':
      return `<path d="${M(CX - 180, y - 44) + L(CX - 12, y - 44) + L(CX - 20, y + 40) + L(CX - 150, y + 46) + 'Z'}" fill="${css(hsl(260, 40, 10))}" stroke="${css(p.accentLight)}" stroke-width="4"/>
              <path d="${M(CX + 180, y - 44) + L(CX + 12, y - 44) + L(CX + 20, y + 40) + L(CX + 150, y + 46) + 'Z'}" fill="${css(hsl(260, 40, 10))}" stroke="${css(p.accentLight)}" stroke-width="4"/>
              <path d="${M(CX - 12, y - 40) + L(CX + 12, y - 40)}" stroke="${css(p.accentLight)}" stroke-width="8"/>
              <path d="${M(CX - 160, y + 20) + L(CX - 96, y - 30)}" stroke="#fff" stroke-width="8" opacity=".35" stroke-linecap="round"/>`;
    default:
      return '';
  }
}
