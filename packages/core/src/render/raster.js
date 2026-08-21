// SVG -> pixels. resvg gives us both a PNG buffer and the raw RGBA surface,
// and the RGBA surface is what the GIF encoder wants, so a frame is rasterised
// exactly once no matter which outputs are requested.

import { Resvg } from '@resvg/resvg-js';

/**
 * @param {string} svg
 * @param {number} size output width/height in px
 * @returns {{ png: Buffer, rgba: Buffer, width: number, height: number }}
 */
export function rasterize(svg, size = 1024) {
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
    png: img.asPng(),
    rgba: Buffer.from(img.pixels),
    width: img.width,
    height: img.height,
  };
}

/** PNG only - skips holding the RGBA surface when it is not needed. */
export function toPng(svg, size = 1024) {
  return rasterize(svg, size).png;
}
