// A small fixed-size worker pool for rendering.
//
// Jobs are handed to whichever worker is free; results come back out of order,
// so every job carries an id and callers await their own promise.

import { Worker } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';

const WORKER_URL = new URL('./worker.js', import.meta.url);

export function poolSize(requested) {
  const cores = cpus().length || 4;
  // Leave one core for the main thread (and the HTTP server, when there is one).
  // Capped at 4: each worker holds a resvg instance plus frame buffers, and
  // more than that OOMs on modest machines long before it saturates the CPU.
  return Math.max(1, Math.min(requested || cores - 1, cores, 4));
}

export function createRenderPool(size = poolSize()) {
  const workers = [];
  const idle = [];
  const queue = [];
  const pending = new Map();
  let nextId = 1;
  let destroyed = false;

  const spawn = () => {
    const w = new Worker(fileURLToPath(WORKER_URL));
    w.on('message', (msg) => {
      const entry = pending.get(msg.id);
      pending.delete(msg.id);
      if (entry) {
        if (msg.error) entry.reject(new Error(msg.error));
        else entry.resolve(msg);
      }
      release(w);
    });
    w.on('error', (err) => {
      // Fail every job this worker was carrying, then replace it.
      for (const [id, entry] of pending) {
        if (entry.worker === w) { entry.reject(err); pending.delete(id); }
      }
      const i = workers.indexOf(w);
      if (i >= 0) workers.splice(i, 1);
      if (!destroyed) { const nw = spawn(); release(nw); }
    });
    workers.push(w);
    return w;
  };

  const release = (w) => {
    const job = queue.shift();
    if (job) dispatch(w, job);
    else idle.push(w);
  };

  const dispatch = (w, job) => {
    pending.get(job.id).worker = w;
    w.postMessage(job);
  };

  for (let i = 0; i < size; i++) idle.push(spawn());

  return {
    size,
    run(payload) {
      if (destroyed) return Promise.reject(new Error('pool destroyed'));
      const id = nextId++;
      const job = { ...payload, id };
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject, worker: null });
        const w = idle.pop();
        if (w) dispatch(w, job);
        else queue.push(job);
      });
    },
    async destroy() {
      destroyed = true;
      await Promise.all(workers.map((w) => w.terminate()));
      workers.length = 0;
      idle.length = 0;
    },
  };
}
