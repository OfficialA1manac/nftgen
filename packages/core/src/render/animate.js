// Animated output.
//
// Frames are rendered, encoded and dropped one at a time. Holding a whole loop
// in memory is what a naive version does, and at 36 frames x 512px x RGBA that
// is ~38 MB per token - multiplied by every worker in the pool, it OOMs.
//
// The GIF palette has to be decided before the first frame is written, so a
// short sampling pass renders a handful of evenly spaced frames first and
// quantises across them. One palette for the whole loop also stops the colours
// crawling between frames.

import { createRequire } from 'node:module';
import { rasterize } from './raster.js';
import { renderSVG, animationSpec, stillPhase } from '../art/scene.js';

const require = createRequire(import.meta.url);
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
const UPNG = require('upng-js');

// rgb565 keeps 6 bits of green / 5 of red+blue when bucketing colours, which
// is what stops sky gradients and aura glows banding (rgba4444 visibly stepped).
const GIF_FORMAT = 'rgb565';
const PALETTE_SAMPLES = 8;

/**
 * Render an animated token straight to an encoded GIF.
 *
 * @returns {{ gif: Buffer, still: Buffer, spec: object, width: number, height: number }}
 */
export function renderAnimatedGif(token, { size = 512, maxColors = 255 } = {}) {
  const spec = animationSpec(token.traits);
  const frameAt = (i) => rasterize(renderSVG(token, { t: i / spec.frames, size }), size);

  // Pass 1: palette. Evenly spaced samples cover the whole loop, so frames that
  // only appear briefly (an aura flash, a glitch band) still get colours.
  const samples = [];
  const step = Math.max(1, Math.floor(spec.frames / PALETTE_SAMPLES));
  for (let i = 0; i < spec.frames; i += step) samples.push(frameAt(i).rgba);
  const palette = quantize(Buffer.concat(samples), maxColors, { format: GIF_FORMAT });
  samples.length = 0;

  // Pass 2: encode, one frame resident at a time.
  const gif = GIFEncoder();
  const delay = Math.round(1000 / spec.fps);
  let still = null;
  let width = size, height = size;

  for (let i = 0; i < spec.frames; i++) {
    const r = frameAt(i);
    if (i === 0) { width = r.width; height = r.height; }
    gif.writeFrame(applyPalette(r.rgba, palette, GIF_FORMAT), r.width, r.height, {
      palette,
      delay,
      transparent: false,
      repeat: 0,
      dispose: -1,
    });
  }
  gif.finish();

  // The still / thumbnail is the action's key pose, not frame 0 (the stance).
  still = rasterize(renderSVG(token, { t: stillPhase(token), size }), size).png;
  return { gif: Buffer.from(gif.bytes()), still, spec, width, height };
}

/**
 * Rasterise every frame and keep them.
 * Only for APNG, which needs the full set up front - expect ~40 MB per token.
 */
export function renderFrames(token, { size = 512 } = {}) {
  const spec = animationSpec(token.traits);
  const frames = [];
  let width = size, height = size, still = null;

  for (let i = 0; i < spec.frames; i++) {
    const r = rasterize(renderSVG(token, { t: i / spec.frames, size }), size);
    frames.push(r.rgba);
    width = r.width; height = r.height;
  }
  still = rasterize(renderSVG(token, { t: stillPhase(token), size }), size).png;
  return { frames, width, height, spec, still };
}

/** Animated PNG: full colour and real alpha, but much larger than GIF. */
export function encodeApng({ frames, width, height, spec, colors = 256 }) {
  const delay = Math.round(1000 / spec.fps);
  const buffers = frames.map((f) => f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength));
  return Buffer.from(UPNG.encode(buffers, width, height, colors, frames.map(() => delay)));
}
