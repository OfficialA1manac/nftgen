// SVG -> pixels. resvg gives us both a PNG buffer and the raw RGBA surface,
// and the RGBA surface is what the GIF encoder wants, so a frame is rasterised
// exactly once no matter which outputs are requested.

import { Resvg } from '@resvg/resvg-js';

/**
 * @param {string} svg
 * @param {number} size output width/height in px
 * @returns {{ png: Buffer, rgba: Buffer, width: number, height: number }}
 */
/**
 * Work around resvg 2.6 native panics (geom.rs unwrap on an empty bbox), which
 * abort the whole process: they trigger on empty filtered/opacity groups and on
 * off-canvas leaf elements that carry `opacity` (each gets its own layer).
 * - drop empty groups (repeat until stable, since removal can empty a parent)
 * - fold leaf `opacity` into fill-opacity / stroke-opacity (no layer needed)
 */
export function sanitizeSvg(svg) {
  let out = svg;
  for (let i = 0; i < 6; i++) {
    const next = out.replace(/<g\b[^>]*>\s*<\/g>/g, '');
    if (next === out) break;
    out = next;
  }
  out = out.replace(/<(circle|rect|ellipse|path|polygon|polyline|line)\b([^>]*?)\sopacity="([^"]+)"([^>]*?)(\/?)>/g,
    (m, tag, a, o, b, close) => {
      const attrs = a + b;
      if (/fill-opacity|stroke-opacity/.test(attrs)) return m;
      return `<${tag}${a} fill-opacity="${o}" stroke-opacity="${o}"${b}${close}>`;
    });
  return out;
}

export function rasterize(svg, size = 1024, { png = true } = {}) {
  svg = sanitizeSvg(svg);
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: size },
    background: 'rgba(0,0,0,0)',
    shapeRendering: 2,   // geometricPrecision
    imageRendering: 0,   // optimizeQuality
    textRendering: 2,
    // The art is pure geometry - no <text> anywhere. Left on, resvg rebuilds a
    // system font database on every instantiation, which on Windows means
    // scanning C:\Windows\Fonts and costs ~10s *per frame*.
    font: { loadSystemFonts: false, defaultFontFamily: 'sans-serif' },
  });
  const img = resvg.render();
  return {
    // PNG encoding is skipped for video frames (raw RGBA goes straight to ffmpeg).
    png: png ? img.asPng() : null,
    rgba: Buffer.from(img.pixels),
    width: img.width,
    height: img.height,
  };
}

/** PNG only - skips holding the RGBA surface when it is not needed. */
export function toPng(svg, size = 1024) {
  return rasterize(svg, size).png;
}
