// Motion tracks: turn authored keys into living movement.
//
// Keys say where a fighter wants to be; this pass simulates how a body gets
// there, once per actor over the whole loop:
//
//   - footwork   feet stay planted in world space and take real steps (an arc,
//                ~3 frames) when the body moves, instead of sliding
//   - springs    hands, head and torso lean chase their targets on damped
//                springs: they overshoot, whip and settle (overlap / follow-
//                through) rather than arriving with the hips
//   - life       fighters bounce and shift weight while holding a stance
//
// The simulation runs two loops and keeps the second, so the result is
// periodic and GIF/MP4 loops stay seamless. Sampling it is pure in t.

import { poseAtSmooth } from './actions.js';

const N = 384;                      // samples per loop (4 per frame at 96 frames)
const TAU = Math.PI * 2;
const cache = new WeakMap();

function spring(s, target, w, z, dt) {
  const a = w * w * (target - s.x) - 2 * z * w * s.v;
  s.v += a * dt; s.x += s.v * dt;
  return s.x;
}

/**
 * @param {object} actor  scene actor ({ keys, scale, calm })
 * @param {object} sk     skeleton
 * @param {number} dur    loop duration in seconds
 */
export function buildTrack(actor, sk, dur = 4) {
  if (cache.has(actor)) return cache.get(actor);
  const clip = { keys: actor.keys };
  const dt = dur / N;
  const raw = Array.from({ length: N }, (_, i) => poseAtSmooth(clip, i / N));
  const out = new Array(N);
  const s = sk.s ?? 1;

  // Spring state.
  const sp = (x) => ({ x, v: 0 });
  const st = {
    hFx: sp(raw[0].hF[0]), hFy: sp(raw[0].hF[1]), hBx: sp(raw[0].hB[0]), hBy: sp(raw[0].hB[1]),
    head: sp(raw[0].head ?? 0), lean: sp(raw[0].lean), bend: sp(0), gate: sp(0),
  };
  // Foot state: planted x, or an in-flight step.
  const foot = (d) => ({ x: d[0], step: null });
  const feet = { fF: foot(raw[0].fF), fB: foot(raw[0].fB) };
  const STRIDE = 64 * s, SETTLE = 12 * s, STEP_T = 0.13, STEP_H = 30 * s;

  const stepFoot = (key, other, d, dPrev, rootV) => {
    const f = feet[key];
    if (d[1] > 4) { f.x = d[0]; f.step = null; return [d[0], d[1]]; }   // authored airborne foot
    if (f.step) {
      f.step.u += dt / STEP_T;
      const u = Math.min(1, f.step.u);
      const e = u * u * (3 - 2 * u);
      const x = f.step.from + (f.step.to - f.step.from) * e;
      const h = Math.sin(Math.PI * u) * f.step.h;
      if (u >= 1) { f.x = f.step.to; f.step = null; }
      return [x, h];
    }
    const err = d[0] - f.x;
    const still = Math.abs(d[0] - dPrev[0]) / dt < 30;
    if ((Math.abs(err) > STRIDE || (still && Math.abs(err) > SETTLE)) && !feet[other].step) {
      // Step slightly past the target in the direction of travel.
      const lead = still ? 0 : Math.max(-40, Math.min(40, rootV * 0.08));
      f.step = { from: f.x, to: d[0] + lead, u: 0, h: Math.min(STEP_H, 10 + Math.abs(err) * 0.25) };
    }
    return [f.x, 0];
  };

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < N; i++) {
      const r = raw[i], p = raw[(i + N - 1) % N];
      const rootVx = (r.root[0] - p.root[0]) / dt, rootVy = (r.root[1] - p.root[1]) / dt;
      const speed = Math.hypot(rootVx, rootVy);

      const fF = stepFoot('fF', 'fB', r.fF, p.fF, rootVx);
      const fB = stepFoot('fB', 'fF', r.fB, p.fB, rootVx);

      // Torso: lean on a spring; spine bend follows acceleration + lean (line of action).
      const lean = spring(st.lean, r.lean, 26, 0.55, dt);
      const bend = spring(st.bend, r.lean * 0.55 - rootVx * 0.035, 20, 0.6, dt);
      const head = spring(st.head, r.head ?? 0, 18, 0.5, dt);
      // Hands: fast, slightly under-damped -> whip + settle.
      const hF = [spring(st.hFx, r.hF[0], 44, 0.5, dt), spring(st.hFy, r.hF[1], 44, 0.5, dt)];
      const hB = [spring(st.hBx, r.hB[0], 40, 0.5, dt), spring(st.hBy, r.hB[1], 40, 0.5, dt)];

      // Stance life: bounce + weight shift when holding ground.
      const grounded = r.fF[1] < 4 && r.fB[1] < 4 && r.root[1] < 70;
      const gate = spring(st.gate, grounded && !actor.calm ? Math.max(0, 1 - speed / 140) : 0, 9, 1, dt);
      const ph = i / N;
      const root = [
        r.root[0] + Math.sin(ph * TAU * 4 + 1) * 4 * s * gate,
        r.root[1] + (0.5 - 0.5 * Math.cos(ph * TAU * 8)) * 9 * s * gate,
      ];

      if (pass === 1) out[i] = { ...r, root, lean, bend, head, hF, hB, fF, fB };
    }
  }
  const track = { N, out };
  cache.set(actor, track);
  return track;
}

const NUM = ['lean', 'bend', 'head', 'glow', 'xray', 'katana'];
const VEC = ['root', 'hF', 'hB', 'fF', 'fB', 'kneeF', 'kneeB', 'elbowF', 'elbowB'];

/** Sample a track at loop phase t (linear between sub-frame samples). */
export function sampleTrack(track, t) {
  const x = ((((t % 1) + 1) % 1) * track.N);
  const i0 = Math.floor(x) % track.N, i1 = (i0 + 1) % track.N, f = x - Math.floor(x);
  const a = track.out[i0], b = track.out[i1];
  const pose = { ...a };
  for (const k of NUM) if (typeof a[k] === 'number' && typeof b[k] === 'number' && Math.abs(b[k] - a[k]) < 90) pose[k] = a[k] + (b[k] - a[k]) * f;
  for (const k of VEC) if (Array.isArray(a[k]) && Array.isArray(b[k])) pose[k] = a[k].map((v, j) => v + (b[k][j] - v) * f);
  return pose;
}
