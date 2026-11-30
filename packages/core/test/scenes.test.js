import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, SCENE_IDS, sceneVariant } from '../src/art/scenes.js';
import { renderSceneSVG } from '../src/art/sceneRender.js';
import { rasterize, sanitizeSvg } from '../src/render/raster.js';
import { poseAtSmooth } from '../src/art/actions.js';
import { hitStopWarp } from '../src/art/sceneRender.js';
import { checkLicensed } from '../src/index.js';

test('11 scenes x 2 editions, every scene loops cleanly', () => {
  assert.equal(SCENE_IDS.length, 11);
  for (const id of SCENE_IDS) {
    const sc = SCENES[id];
    assert.ok(sc.frames >= 48 && sc.fps === 24, `${id} timing`);
    for (const a of sc.actors) {
      assert.equal(a.keys[0].t, 0); assert.equal(a.keys.at(-1).t, 1);
      const p0 = poseAtSmooth({ keys: a.keys }, 0), p1 = poseAtSmooth({ keys: a.keys }, 0.99999);
      p0.root.forEach((x, i) => assert.ok(Math.abs(x - p1.root[i]) < 2, `${id}/${a.name} root pops at loop`));
    }
    assert.equal(sc.camera[0].t, 0); assert.equal(sc.camera.at(-1).t, 1);
  }
});

test('every scene renders without NaN/undefined, both editions', () => {
  for (const id of SCENE_IDS) for (const v of [1, 2]) {
    const sc = sceneVariant(id, v);
    for (const t of [0, 0.27, 0.55, 0.83]) {
      const svg = renderSceneSVG(sc, { t, size: 64, seed: 7 });
      assert.ok(!/NaN|undefined|Infinity/.test(svg), `${id} ed.${v} t=${t}`);
    }
  }
});

test('editions differ (mirror + palette)', () => {
  const a = renderSceneSVG(sceneVariant('monster-hunt', 1), { t: 0.5, size: 64 });
  const b = renderSceneSVG(sceneVariant('monster-hunt', 2), { t: 0.5, size: 64 });
  assert.notEqual(a, b);
  assert.ok(b.includes('scale(-1 1)'));
});

test('sanitizer removes resvg panic triggers and frames rasterise', () => {
  const bad = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 1000 1000"><g transform="scale(1.7)"><circle cx="1350" cy="918" r="2" fill="#fff" opacity="0.9"/><g opacity=".5" filter="url(#f)"></g></g><defs><filter id="f"><feGaussianBlur stdDeviation="3"/></filter></defs></svg>';
  const s = sanitizeSvg(bad);
  assert.ok(!/<g[^>]*>\s*<\/g>/.test(s));
  assert.ok(s.includes('fill-opacity="0.9"'));
  assert.ok(rasterize(bad, 40).png.length > 0);
});

test('no fighter name trips the licensed-name guard', () => {
  for (const id of SCENE_IDS) for (const a of SCENES[id].actors) {
    const hit = checkLicensed(a.name);
    assert.ok(!hit || !hit.licensed, `${a.name} flagged as licensed`);
  }
});

test('spline motion never sinks feet below ground and hit-stop keeps loops fixed', () => {
  for (const id of SCENE_IDS) {
    const sc = sceneVariant(id, 1);
    const w = hitStopWarp(sc);
    assert.ok(Math.abs(w(0)) < 1e-6 && Math.abs(w(1) - 1) < 1e-6, `${id} warp endpoints`);
    let prev = -1;
    for (let i = 0; i <= 96; i++) { const c = w(i / 96); assert.ok(c >= prev - 1e-9, `${id} warp not monotonic`); prev = c; }
    for (const a of sc.actors) for (let i = 0; i < 96; i++) {
      const p = poseAtSmooth({ keys: a.keys }, i / 96);
      assert.ok(p.fF[1] >= 0 && p.fB[1] >= 0, `${id}/${a.name} foot below ground`);
    }
  }
});
