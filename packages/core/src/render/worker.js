// Render worker.
//
// resvg rasterisation is a blocking native call, so the only way to use more
// than one core is real threads. Each worker renders whole tokens and ships
// finished buffers back.

import { parentPort } from 'node:worker_threads';
import { renderSVG, stillPhase } from '../art/scene.js';
import { rasterize } from './raster.js';
import { renderAnimatedGif, renderFrames, encodeApng } from './animate.js';

parentPort.on('message', (job) => {
  try {
    const { token, imageSize, animationSize, formats } = job;
    const result = { id: job.id };

    if (token.animated) {
      if (formats?.apng) {
        // APNG needs every frame at once, so this path pays the memory cost.
        const f = renderFrames(token, { size: animationSize });
        result.apng = encodeApng(f);
      }
      const { gif } = renderAnimatedGif(token, { size: animationSize });
      result.image = gif;
      result.ext = 'gif';
      // The still is the marketplace thumbnail / fallback, so it gets the full
      // still-image resolution rather than the (smaller) animation size, and
      // shows the action's key pose (frame 0 is the neutral stance).
      const svg = renderSVG(token, { t: stillPhase(token), size: imageSize });
      result.still = rasterize(svg, imageSize).png;
      if (formats?.svg) result.svg = svg;
    } else {
      const svg = renderSVG(token, { t: 0, size: imageSize });
      result.image = rasterize(svg, imageSize).png;
      result.ext = 'png';
      if (formats?.svg) result.svg = svg;
    }
    parentPort.postMessage(result);
  } catch (err) {
    parentPort.postMessage({ id: job.id, error: err?.stack ?? String(err) });
  }
});
