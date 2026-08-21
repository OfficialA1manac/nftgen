// In-process job registry for long-running generation runs.
//
// Generation takes minutes for a real collection, so the HTTP layer starts a
// job and returns immediately; the browser follows along over SSE. Jobs live in
// memory only - this is a single-operator tool, and the artefacts on disk are
// the durable record.

import { randomUUID } from 'node:crypto';
import { generateCollection } from '@naanime/core';

/** How many finished jobs to keep before dropping the oldest. */
const HISTORY_LIMIT = 20;

const jobs = new Map();

function prune() {
  const finished = [...jobs.values()]
    .filter((j) => j.state !== 'running')
    .sort((a, b) => a.finishedAt - b.finishedAt);
  while (finished.length > HISTORY_LIMIT) jobs.delete(finished.shift().id);
}

export function createJob(config) {
  return createTaskJob('generate', config, (onProgress) => generateCollection(config, onProgress), (result) => ({
    slug: result.slug,
    dir: result.dir,
    summary: result.summary,
    warnings: result.warnings,
    files: result.files,
    rarity: result.rarity.ranking?.slice(0, 100) ?? [],
    manifest: result.manifest,
  }));
}

/**
 * Generic long-running job. `runner(onProgress)` does the work; `shape`
 * reduces its return value to what the browser should see.
 */
export function createTaskJob(kind, config, runner, shape = (r) => r) {
  const job = {
    id: randomUUID().slice(0, 8),
    kind,
    state: 'running',
    config,
    startedAt: Date.now(),
    finishedAt: null,
    phase: 'queued',
    done: 0,
    total: Number(config.count) || 0,
    message: 'Starting',
    log: [],
    result: null,
    error: null,
    listeners: new Set(),
  };
  jobs.set(job.id, job);
  prune();

  const emit = (event) => {
    for (const listener of job.listeners) {
      try {
        listener(event);
      } catch {
        // A dead SSE connection must not take the generation down with it.
        job.listeners.delete(listener);
      }
    }
  };

  const onProgress = (e) => {
    job.phase = e.phase ?? e.step ?? job.phase;
    if (e.done !== undefined) job.done = e.done;
    if (e.total !== undefined) job.total = e.total;
    job.message = e.message ?? (e.step ? `${e.step}: ${e.phase}` : job.message);
    if (e.tokenId || e.step) {
      job.log.push(e.tokenId
        ? { tokenId: e.tokenId, message: e.message, animated: e.animated, rarityTier: e.rarityTier }
        : { step: e.step, phase: e.phase, message: job.message });
      if (job.log.length > 500) job.log.shift();
    }
    emit({ type: 'progress', ...safe(e), elapsed: Date.now() - job.startedAt });
  };

  // Deliberately not awaited: the caller gets the job id straight away.
  Promise.resolve()
    .then(() => runner(onProgress))
    .then((result) => {
      job.state = 'done';
      job.finishedAt = Date.now();
      job.result = safe(shape(result));
      emit({ type: 'done', result: job.result, elapsed: job.finishedAt - job.startedAt });
    })
    .catch((err) => {
      job.state = 'error';
      job.finishedAt = Date.now();
      job.error = err.message;
      emit({ type: 'error', error: err.message });
    })
    .finally(() => {
      for (const listener of job.listeners) {
        try { listener({ type: 'close' }); } catch { /* already gone */ }
      }
      job.listeners.clear();
      prune();
    });

  return job;
}

/** JSON-safe copy: BigInts become strings, functions are dropped. */
function safe(value) {
  return JSON.parse(JSON.stringify(value, (k, v) => (typeof v === 'bigint' ? v.toString() : v)));
}

export function getJob(id) {
  return jobs.get(id);
}

export function listJobs() {
  return [...jobs.values()]
    .sort((a, b) => b.startedAt - a.startedAt)
    .map(publicView);
}

/** The job without its listener set, safe to serialise. */
export function publicView(job) {
  const { listeners, ...rest } = job;
  return { ...rest, elapsed: (job.finishedAt ?? Date.now()) - job.startedAt };
}

export function subscribe(job, listener) {
  job.listeners.add(listener);
  return () => job.listeners.delete(listener);
}
