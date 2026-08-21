// Small HSL-first colour helpers. The art engine reasons in HSL because anime
// shading is mostly "same hue, shifted lightness/saturation".

export function hsl(h, s, l) {
  return { h: ((h % 360) + 360) % 360, s: clamp(s, 0, 100), l: clamp(l, 0, 100) };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/**
 * Serialise for SVG.
 *
 * Hex rather than hsl() on purpose: resvg's colour parser rejects fractional
 * components inside hsl() and silently falls back to black, and every colour
 * here is computed, so fractions are the norm. Hex sidesteps the whole class of
 * bug and is understood by every renderer.
 */
export function css(c, a = 1) {
  const h = hex(c);
  return a >= 1 ? h : `rgba(${hslToRgb(c).join(',')},${r2(a)})`;
}

function r2(n) { return Math.round(n * 1000) / 1000; }

/** Anime shadow: hue rotates toward violet, saturation up, lightness down. */
export function shade(c, amount = 1) {
  return hsl(c.h - 8 * amount, clamp(c.s + 8 * amount, 0, 100), clamp(c.l - 14 * amount, 0, 100));
}

/** Anime highlight: hue toward yellow, lightness up, saturation slightly down. */
export function tint(c, amount = 1) {
  return hsl(c.h + 6 * amount, clamp(c.s - 6 * amount, 0, 100), clamp(c.l + 16 * amount, 0, 100));
}

export function rotate(c, deg) { return hsl(c.h + deg, c.s, c.l); }
export function sat(c, s) { return hsl(c.h, s, c.l); }
export function light(c, l) { return hsl(c.h, c.s, l); }

export function hslToRgb({ h, s, l }) {
  const S = s / 100, L = l / 100;
  const k = (n) => (n + h / 30) % 12;
  const a = S * Math.min(L, 1 - L);
  const f = (n) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

export function hex(c) {
  const [r, g, b] = hslToRgb(c);
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** Perceptual-ish luminance, 0..1. Used to auto-pick readable outline colours. */
export function luminance(c) {
  const [r, g, b] = hslToRgb(c).map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** A dark, hue-matched line colour — the classic anime coloured lineart trick. */
export function lineOf(c) { return hsl(c.h - 6, clamp(c.s + 14, 0, 92), clamp(c.l * 0.32, 8, 30)); }
