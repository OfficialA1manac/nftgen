// Face, eyes, brows, mouth, markings.
//
// The eyes carry the whole style, so they get the most structure: sclera with a
// soft top shadow, a two-stop iris, a pupil, a reflected-light crescent, two
// specular highlights, thick lash line and a lower lid.

import { CX, FACE, M, L, C, Q, facePath, eyeShape, lashPath, neckPath, n } from './geometry.js';
import { css, shade, tint, hsl } from '../util/color.js';

/** Per-style eye geometry and lash character. */
const EYE_STYLES = {
  gentle:    { h: 1.00, w: 1.00, tilt: -2, lash: 1.00, lower: 0.9, pupil: 0.46, gloss: 1.0 },
  sharp:     { h: 0.82, w: 1.08, tilt: -9, lash: 1.15, lower: 0.5, pupil: 0.40, gloss: 0.8 },
  bright:    { h: 1.10, w: 1.02, tilt: -1, lash: 0.95, lower: 1.0, pupil: 0.50, gloss: 1.25 },
  steady:    { h: 0.94, w: 1.00, tilt: -4, lash: 1.05, lower: 0.7, pupil: 0.44, gloss: 0.9 },
  sly:       { h: 0.70, w: 1.10, tilt: -12, lash: 1.10, lower: 0.4, pupil: 0.38, gloss: 0.85 },
  cold:      { h: 0.86, w: 0.98, tilt: -6, lash: 0.90, lower: 0.6, pupil: 0.34, gloss: 0.7 },
  blazing:   { h: 1.06, w: 1.06, tilt: -7, lash: 1.30, lower: 0.8, pupil: 0.42, gloss: 1.4 },
  void:      { h: 1.02, w: 1.00, tilt: -3, lash: 1.20, lower: 0.6, pupil: 0.62, gloss: 0.5 },
};

/** Expression drives brow angle, mouth shape and eye openness. */
const EXPRESSIONS = {
  calm:       { brow: 0, browY: 0, mouth: 'soft', open: 1.00, blushBoost: 0 },
  smirk:      { brow: -6, browY: -4, mouth: 'smirk', open: 0.94, blushBoost: 0 },
  determined: { brow: -14, browY: 8, mouth: 'firm', open: 1.04, blushBoost: 0 },
  joyful:     { brow: 6, browY: -8, mouth: 'open-smile', open: 0.88, blushBoost: 0.35 },
  shy:        { brow: 10, browY: 2, mouth: 'small', open: 0.86, blushBoost: 0.7 },
  deadpan:    { brow: 0, browY: 10, mouth: 'flat', open: 0.72, blushBoost: 0 },
  fierce:     { brow: -20, browY: 12, mouth: 'grit', open: 1.08, blushBoost: 0 },
  sleepy:     { brow: 8, browY: 6, mouth: 'small', open: 0.52, blushBoost: 0.2 },
  tearful:    { brow: 16, browY: -2, mouth: 'wobble', open: 1.02, blushBoost: 0.5 },
};

export function expressionConfig(id) { return EXPRESSIONS[id] ?? EXPRESSIONS.calm; }
export function eyeStyleConfig(id) { return EYE_STYLES[id] ?? EYE_STYLES.gentle; }

export function faceDefs(p, uid, traits) {
  const irisTop = shade(p.eyeL, 1.5);
  const irisBot = tint(p.eyeL, 0.9);
  const irisTopR = shade(p.eyeR, 1.5);
  const irisBotR = tint(p.eyeR, 0.9);
  return `
    <linearGradient id="iris-l-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${css(irisTop)}"/>
      <stop offset=".55" stop-color="${css(p.eyeL)}"/>
      <stop offset="1" stop-color="${css(irisBot)}"/>
    </linearGradient>
    <linearGradient id="iris-r-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${css(irisTopR)}"/>
      <stop offset=".55" stop-color="${css(p.eyeR)}"/>
      <stop offset="1" stop-color="${css(irisBotR)}"/>
    </linearGradient>
    <radialGradient id="skin-${uid}" cx=".42" cy=".34" r=".8">
      <stop offset="0" stop-color="${css(tint(p.skin, 0.22))}"/>
      <stop offset="1" stop-color="${css(p.skin)}"/>
    </radialGradient>
    <clipPath id="face-clip-${uid}"><path d="${facePath()}"/></clipPath>`;
}

/** Head, ears, neck and the shadow the bangs cast on the forehead. */
export function head(p, build) {
  const line = css(p.skinLine);
  return `
    <path d="${neckPath(build)}" fill="${css(p.skinShade)}" stroke="${line}" stroke-width="3"/>
    <path d="${neckShadow(build)}" fill="${css(p.skinDeep)}" opacity=".55"/>
    ${ear(-1, p)}${ear(1, p)}
    <path d="${facePath()}" fill="url(#skin-${p.uid})" stroke="${line}" stroke-width="3.5"/>
    <g clip-path="url(#face-clip-${p.uid})">
      <path d="${foreheadShadow()}" fill="${css(p.skinShade)}" opacity=".62"/>
      <path d="${cheekShadow(-1)}" fill="${css(p.skinShade)}" opacity=".16"/>
      <path d="${cheekShadow(1)}" fill="${css(p.skinShade)}" opacity=".16"/>
    </g>`;
}

function neckShadow(build) {
  return [
    M(CX - 44, FACE.neckTop - 20),
    C(CX - 20, FACE.neckTop + 26, CX + 20, FACE.neckTop + 26, CX + 44, FACE.neckTop - 20),
    L(CX + 46, FACE.neckTop + 6),
    C(CX + 20, FACE.neckTop + 52, CX - 20, FACE.neckTop + 52, CX - 46, FACE.neckTop + 6),
    'Z',
  ].join('');
}

function ear(side, p) {
  const x = CX + side * (FACE.half - 4);
  const y = FACE.earY;
  const d = [
    M(x, y - 34),
    C(x + side * 40, y - 30, x + side * 44, y + 16, x + side * 16, y + 40),
    C(x + side * 6, y + 44, x, y + 30, x, y + 12),
    'Z',
  ].join('');
  return `<path d="${d}" fill="${css(p.skin)}" stroke="${css(p.skinLine)}" stroke-width="3"/>
          <path d="${M(x + side * 8, y - 18) + C(x + side * 26, y - 12, x + side * 26, y + 10, x + side * 12, y + 22)}" fill="none" stroke="${css(p.skinShade)}" stroke-width="4" stroke-linecap="round"/>`;
}

function foreheadShadow() {
  return [
    M(CX - FACE.half - 10, FACE.scalpY - 40),
    C(CX - 80, FACE.scalpY + 92, CX + 80, FACE.scalpY + 92, CX + FACE.half + 10, FACE.scalpY - 40),
    L(CX + FACE.half + 10, FACE.top - 40),
    L(CX - FACE.half - 10, FACE.top - 40),
    'Z',
  ].join('');
}

function cheekShadow(side) {
  const x = CX + side * (FACE.half - 12);
  return [
    M(x, FACE.cheekY - 40),
    C(x - side * 22, FACE.cheekY + 40, x - side * 34, FACE.cheekY + 110, x - side * 62, FACE.cheekY + 150),
    L(x + side * 14, FACE.cheekY + 150),
    L(x + side * 14, FACE.cheekY - 40),
    'Z',
  ].join('');
}

/**
 * Both eyes.
 * @param {number} open 0..1 - blink driver from the animator
 * @param {number} gaze -1..1 - horizontal iris offset
 */
export function eyes(p, traits, { open = 1, gaze = 0 } = {}) {
  const st = eyeStyleConfig(traits.eyeStyle?.id);
  const ex = expressionConfig(traits.expression?.id);
  const effOpen = Math.max(0, Math.min(1, open * ex.open));
  const out = [];
  for (const side of [-1, 1]) {
    out.push(oneEye(p, traits, st, side, effOpen, gaze));
  }
  return out.join('');
}

function oneEye(p, traits, st, side, open, gaze) {
  const w = FACE.eyeW * st.w;
  const h = FACE.eyeH * st.h;
  const ex = CX + side * FACE.eyeDX + side * (w * 0.42);
  const ey = FACE.eyeY;
  const uid = p.uid;
  const irisRef = side < 0 ? `iris-l-${uid}` : `iris-r-${uid}`;
  const clipId = `eye-${side < 0 ? 'l' : 'r'}-${uid}`;
  const irisColor = side < 0 ? p.eyeL : p.eyeR;

  const shapeD = eyeShape(ex, ey, w, h, open, side);
  const lashD = lashPath(ex, ey, w, h, open, side);

  // Iris sits slightly low in the opening and shrinks as the lid closes.
  const irisR = w * 0.42;
  const irisY = ey + h * 0.06 * open;
  const irisX = ex + gaze * w * 0.14;
  const irisRy = irisR * 1.06 * Math.max(open, 0.05);

  const trait = traits.eyeTrait?.id ?? 'none';
  const specialIris = irisDetail(p, trait, irisX, irisY, irisR, irisRy, irisColor, uid);

  const closed = open < 0.09;

  return `
  <g transform="rotate(${n(st.tilt * side)} ${n(ex)} ${n(ey)})">
    <clipPath id="${clipId}"><path d="${shapeD}"/></clipPath>
    <path d="${shapeD}" fill="${css(hsl(irisColor.h, 22, 97))}"/>
    <g clip-path="url(#${clipId})">
      <ellipse cx="${n(irisX)}" cy="${n(irisY)}" rx="${n(irisR)}" ry="${n(irisRy)}" fill="url(#${irisRef})"/>
      <ellipse cx="${n(irisX)}" cy="${n(irisY + irisRy * 0.42)}" rx="${n(irisR * 0.86)}" ry="${n(irisRy * 0.5)}" fill="${css(tint(irisColor, 1.3))}" opacity=".55"/>
      <ellipse cx="${n(irisX)}" cy="${n(irisY)}" rx="${n(irisR * st.pupil)}" ry="${n(irisRy * st.pupil * 1.1)}" fill="${css(shade(irisColor, 2.6))}"/>
      ${specialIris}
      <path d="${M(ex - w * 0.6, ey - h * 0.5 * open) + C(ex - w * 0.2, ey - h * 0.16 * open, ex + w * 0.2, ey - h * 0.16 * open, ex + w * 0.6, ey - h * 0.5 * open) + L(ex + w * 0.6, ey - h * 0.8) + L(ex - w * 0.6, ey - h * 0.8) + 'Z'}" fill="${css(shade(irisColor, 3))}" opacity=".32"/>
      <ellipse cx="${n(irisX - side * irisR * 0.38)}" cy="${n(irisY - irisRy * 0.44)}" rx="${n(irisR * 0.30 * st.gloss)}" ry="${n(irisRy * 0.26 * st.gloss)}" fill="#fff" opacity=".95" transform="rotate(${n(-18 * side)} ${n(irisX)} ${n(irisY)})"/>
      <circle cx="${n(irisX + side * irisR * 0.34)}" cy="${n(irisY + irisRy * 0.40)}" r="${n(irisR * 0.13 * st.gloss)}" fill="#fff" opacity=".75"/>
    </g>
    <path d="${lashD}" fill="${css(p.lash)}"/>
    ${closed ? '' : `<path d="${lowerLid(ex, ey, w, h, open, side, st.lower)}" fill="none" stroke="${css(p.lash)}" stroke-width="${n(3.2 * st.lower + 1)}" stroke-linecap="round" opacity=".85"/>`}
    ${brow(p, traits, ex, side, st)}
  </g>`;
}

function lowerLid(ex, ey, w, h, open, side, strength) {
  const y = ey + (h / 2) * open * 0.94;
  return M(ex - w * 0.34 * side, y) + Q(ex + w * 0.06 * side, y + 8 * strength, ex + w * 0.44 * side, y - 6);
}

function irisDetail(p, trait, x, y, r, ry, color, uid) {
  switch (trait) {
    case 'glimmer':
      return `<circle cx="${n(x - r * 0.1)}" cy="${n(y + ry * 0.1)}" r="${n(r * 0.72)}" fill="none" stroke="#fff" stroke-width="2" opacity=".35"/>`;
    case 'runic': {
      const spokes = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        spokes.push(`<line x1="${n(x + Math.cos(a) * r * 0.34)}" y1="${n(y + Math.sin(a) * ry * 0.34)}" x2="${n(x + Math.cos(a) * r * 0.86)}" y2="${n(y + Math.sin(a) * ry * 0.86)}" stroke="${css(p.accentLight)}" stroke-width="3" opacity=".9"/>`);
      }
      return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.62)}" fill="none" stroke="${css(p.accentLight)}" stroke-width="3" opacity=".9"/>${spokes.join('')}`;
    }
    case 'starfield': {
      const stars = [];
      for (let i = 0; i < 9; i++) {
        const a = i * 2.399;
        const rr = r * 0.86 * Math.sqrt((i + 1) / 10);
        stars.push(`<circle cx="${n(x + Math.cos(a) * rr)}" cy="${n(y + Math.sin(a) * rr * (ry / r))}" r="${n(1.6 + (i % 3))}" fill="#fff" opacity="${n(0.55 + (i % 4) * 0.12)}"/>`);
      }
      return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r)}" ry="${n(ry)}" fill="${css(shade(color, 3.2))}" opacity=".55"/>${stars.join('')}`;
    }
    default:
      return '';
  }
}

function brow(p, traits, ex, side, st) {
  const ex2 = expressionConfig(traits.expression?.id);
  const y = FACE.browY + ex2.browY - 12;
  // Brows track the eye they belong to; run them the full eye width and the
  // inner ends meet in the middle of the face as one heavy V.
  const w = FACE.eyeW * 0.62;
  const angle = ex2.brow * side * -1;
  const d = M(ex - w * 0.5 * side, y + 8) + Q(ex + w * 0.06 * side, y - 12, ex + w * 0.5 * side, y + 2);
  return `<path d="${d}" fill="none" stroke="${css(p.hairShade)}" stroke-width="${n(7 * st.lash)}" stroke-linecap="round" transform="rotate(${n(angle)} ${n(ex)} ${n(y)})"/>`;
}

/** Nose: a shadow tick, never a full nose. */
export function nose(p) {
  return `<path d="${M(FACE.noseX - 8, FACE.noseY - 6) + Q(FACE.noseX + 4, FACE.noseY + 6, FACE.noseX - 10, FACE.noseY + 8)}" fill="none" stroke="${css(p.skinShade)}" stroke-width="4" stroke-linecap="round" opacity=".5"/>`;
}

/** Mouth. `talk` 0..1 opens it for animated variants. */
export function mouth(p, traits, { talk = 0 } = {}) {
  const kind = expressionConfig(traits.expression?.id).mouth;
  const y = FACE.mouthY;
  const line = css(p.skinLine);
  const inner = css(hsl(348, 62, 34));
  const tongue = css(hsl(350, 70, 62));
  const openAmt = talk * 16;

  const stroke = (d, w = 5) => `<path d="${d}" fill="none" stroke="${line}" stroke-width="${w}" stroke-linecap="round"/>`;

  switch (kind) {
    case 'smirk':
      return stroke(M(CX - 18, y) + Q(CX + 6, y + 12, CX + 30, y - 8));
    case 'firm':
      return stroke(M(CX - 22, y + 2) + Q(CX + 2, y + 8, CX + 24, y), 6);
    case 'flat':
      return stroke(M(CX - 20, y + 2) + L(CX + 20, y + 2), 5);
    case 'small':
      return stroke(M(CX - 9, y + 1) + Q(CX + 1, y + 9, CX + 11, y + 1));
    case 'wobble':
      return stroke(M(CX - 22, y) + Q(CX - 10, y + 10, CX, y + 1) + Q(CX + 10, y + 10, CX + 22, y));
    case 'grit': {
      const d = M(CX - 30, y - 6) + Q(CX, y + 20, CX + 30, y - 6) + Q(CX, y - 2, CX - 30, y - 6) + 'Z';
      return `<path d="${d}" fill="${inner}" stroke="${line}" stroke-width="4"/>
              <path d="${M(CX - 26, y + 1) + L(CX + 26, y + 1)}" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`;
    }
    case 'open-smile': {
      const h = 18 + openAmt;
      const d = M(CX - 28, y - 4) + Q(CX, y + h, CX + 28, y - 4) + Q(CX, y + 2, CX - 28, y - 4) + 'Z';
      return `<path d="${d}" fill="${inner}" stroke="${line}" stroke-width="4"/>
              <path d="${M(CX - 14, y + h * 0.52) + Q(CX, y + h * 0.86, CX + 14, y + h * 0.52) + 'Z'}" fill="${tongue}"/>`;
    }
    default: {
      if (openAmt > 3) {
        const d = M(CX - 20, y - 2) + Q(CX, y + 8 + openAmt, CX + 20, y - 2) + Q(CX, y + 2, CX - 20, y - 2) + 'Z';
        return `<path d="${d}" fill="${inner}" stroke="${line}" stroke-width="4"/>`;
      }
      return stroke(M(CX - 14, y) + Q(CX, y + 9, CX + 14, y));
    }
  }
}

/** Blush, tear marks, scars, sigils, whiskers. */
export function markings(p, traits) {
  const id = traits.marking?.id ?? 'none';
  const ex = expressionConfig(traits.expression?.id);
  const out = [];

  const blushStrength = (id === 'blush' ? 0.5 : 0) + ex.blushBoost;
  if (blushStrength > 0.05) {
    for (const side of [-1, 1]) {
      const x = CX + side * 104;
      out.push(`<ellipse cx="${n(x)}" cy="${n(FACE.cheekY + 74)}" rx="40" ry="20" fill="${css(p.blush)}" opacity="${n(Math.min(0.55, blushStrength * 0.6))}"/>`);
      for (let i = 0; i < 3; i++) {
        out.push(`<line x1="${n(x - 22 + i * 16)}" y1="${n(FACE.cheekY + 64)}" x2="${n(x - 30 + i * 16)}" y2="${n(FACE.cheekY + 86)}" stroke="${css(shade(p.blush, 0.8))}" stroke-width="3" opacity="${n(Math.min(0.5, blushStrength * 0.5))}" stroke-linecap="round"/>`);
      }
    }
  }

  switch (id) {
    case 'tear-mark':
      for (const side of [-1, 1]) {
        const x = CX + side * (FACE.eyeDX + FACE.eyeW * 0.5);
        out.push(`<path d="${M(x, FACE.eyeY + 56) + L(x - side * 6, FACE.eyeY + 96) + L(x + side * 8, FACE.eyeY + 92) + 'Z'}" fill="${css(p.accent)}" opacity=".9"/>`);
      }
      break;
    case 'whiskers':
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const y = FACE.cheekY + 52 + i * 22;
          out.push(`<line x1="${n(CX + side * 62)}" y1="${n(y)}" x2="${n(CX + side * 116)}" y2="${n(y - 6 + i * 4)}" stroke="${css(p.skinLine)}" stroke-width="4" stroke-linecap="round" opacity=".8"/>`);
        }
      }
      break;
    case 'scar':
      out.push(`<path d="${M(CX + 84, FACE.cheekY + 30) + L(CX + 106, FACE.cheekY + 82)}" stroke="${css(shade(p.skin, 2.2))}" stroke-width="6" stroke-linecap="round"/>`);
      out.push(`<path d="${M(CX + 78, FACE.cheekY + 52) + L(CX + 110, FACE.cheekY + 58)}" stroke="${css(shade(p.skin, 2.2))}" stroke-width="5" stroke-linecap="round"/>`);
      break;
    case 'sigil': {
      const y = FACE.top + 88;
      out.push(`<circle cx="${CX}" cy="${n(y)}" r="20" fill="none" stroke="${css(p.accentLight)}" stroke-width="5"/>`);
      out.push(`<path d="${M(CX - 12, y + 26) + L(CX, y + 6) + L(CX + 12, y + 26)}" fill="none" stroke="${css(p.accentLight)}" stroke-width="5" stroke-linecap="round"/>`);
      break;
    }
  }

  if ((traits.expression?.id) === 'tearful') {
    for (const side of [-1, 1]) {
      const x = CX + side * (FACE.eyeDX + FACE.eyeW * 0.3);
      out.push(`<ellipse cx="${n(x)}" cy="${n(FACE.eyeY + 62)}" rx="9" ry="13" fill="${css(hsl(200, 90, 82))}" opacity=".92"/>`);
    }
  }

  return out.join('');
}
