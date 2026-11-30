import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER, rollToken, renderSVG, ACTIONS, ACTION_IDS, MOTION_LAYER, animationSpec, stillPhase } from '../src/index.js';
import { poseAt } from '../src/art/actions.js';
import { skeleton, solvePose, GROUND } from '../src/art/rig.js';

test('every action in the trait layer has a clip and matching timing', () => {
  for (const opt of MOTION_LAYER.options) {
    const a = ACTIONS[opt.id];
    assert.ok(a, `no clip for ${opt.id}`);
    assert.equal(a.frames, opt.frames, `${opt.id} frames`);
    assert.equal(a.fps, opt.fps, `${opt.id} fps`);
  }
  assert.equal(ACTION_IDS.length, MOTION_LAYER.options.length);
});

test('every clip loops seamlessly (pose at t=0 equals t=1)', () => {
  for (const id of ACTION_IDS) {
    const a = ACTIONS[id];
    const first = a.keys[0], last = a.keys[a.keys.length - 1];
    assert.equal(first.t, 0, `${id} starts at 0`);
    assert.equal(last.t, 1, `${id} ends at 1`);
    const p0 = poseAt(a, 0), p1 = poseAt(a, 0.99999);
    for (const k of ['root', 'fF', 'fB', 'hF', 'hB']) {
      p0[k].forEach((x, i) => assert.ok(Math.abs(x - p1[k][i]) < 1.5, `${id}.${k} pops at the loop seam`));
    }
    assert.ok(Math.abs(p0.lean - p1.lean) < 0.5, `${id}.lean pops at the loop seam`);
  }
});

test('characters actually move: joints travel during every action', () => {
  const sk = skeleton('average');
  for (const id of ACTION_IDS) {
    let maxTravel = 0;
    const base = solvePose(poseAt(ACTIONS[id], 0), sk);
    for (let i = 1; i < 24; i++) {
      const J = solvePose(poseAt(ACTIONS[id], i / 24), sk);
      for (const j of ['handF', 'handB', 'ankleF', 'pelvis']) {
        maxTravel = Math.max(maxTravel, Math.hypot(J[j].x - base[j].x, J[j].y - base[j].y));
      }
    }
    assert.ok(maxTravel > 25, `${id} barely moves (${maxTravel.toFixed(1)}px)`);
  }
});

test('planted feet stay on the ground in the stance', () => {
  const sk = skeleton('average');
  const J = solvePose(poseAt(ACTIONS['battle-stance'], 0), sk);
  assert.ok(Math.abs(J.ankleF.y - (GROUND - sk.ankleH)) < 1);
  assert.ok(Math.abs(J.ankleB.y - (GROUND - sk.ankleH)) < 1);
});

test('frames render without NaN for every action x build, animated and still', () => {
  for (const id of ACTION_IDS) {
    for (const character of ROSTER.slice(0, 5)) {
      for (const animated of [true, false]) {
        const t = rollToken({ character, seed: 7, animated, locked: { motion: id } });
        const token = { ...t, character };
        for (const ph of [0, 0.31, 0.62]) {
          const svg = renderSVG(token, { t: ph, size: 64 });
          assert.ok(!/NaN|undefined/.test(svg), `${id}/${character.id}/${animated} t=${ph}`);
        }
      }
    }
  }
});

test('still image is the key pose, and differs from the stance frame', () => {
  const character = ROSTER[0];
  const t = rollToken({ character, seed: 3, animated: true, locked: { motion: 'spirit-cannon' } });
  const token = { ...t, character };
  assert.equal(stillPhase(token), ACTIONS['spirit-cannon'].still);
  assert.notEqual(renderSVG(token, { t: 0, size: 64 }), renderSVG(token, { t: stillPhase(token), size: 64 }));
  assert.equal(animationSpec(token.traits).frames, ACTIONS['spirit-cannon'].frames);
});

test('iaido slash always carries a katana', () => {
  for (let s = 0; s < 30; s++) {
    const t = rollToken({ character: ROSTER[s % ROSTER.length], seed: s, animated: true, locked: { motion: 'iaido-slash' } });
    assert.equal(t.traits.weapon.id, 'katana');
  }
});
