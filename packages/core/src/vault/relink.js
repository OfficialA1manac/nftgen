// Generic metadata relinker - works on any NFT collection, not just NaAnime.
//
// Rewrites every string that points at one of the stored files so it points at
// `newBase` instead. Recognised forms:
//
//   ipfs://<cid>/<path>             ipfs://ipfs/<cid>/<path>
//   https://<gateway>/ipfs/<cid>/<path>
//   <prevBase><path>                (a previous relink - makes it repeatable)
//   <path>                          bare relative reference
//
// A string is only rewritten if its path (or a trailing part of it) is one of
// the known files, so names, descriptions, external_url and data: URIs are
// never touched.

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

function candidatePath(str, prevBase) {
  if (prevBase && str.startsWith(prevBase)) return str.slice(prevBase.length);
  let m = str.match(/^ipfs:\/\/(?:ipfs\/)?[^/]+\/(.+)$/i);
  if (m) return m[1];
  m = str.match(/^https?:\/\/[^/]+\/ipfs\/[^/]+\/(.+)$/i);
  if (m) return m[1];
  if (/^[a-z][a-z0-9+.-]*:/i.test(str) || str.startsWith('/') || str.startsWith('//')) return null;
  return str.replace(/^\.\//, '');
}

function matchFile(path, files) {
  const clean = path.split(/[?#]/)[0];
  if (files.has(clean)) return clean;
  // Wrapped directories (ipfs://cid/images/1.png with files ['1.png']).
  const parts = clean.split('/');
  for (let i = 1; i < parts.length; i++) {
    const tail = parts.slice(i).join('/');
    if (files.has(tail)) return tail;
  }
  return null;
}

/**
 * Relink one parsed metadata object in place. Returns the number of strings changed.
 * @param {object} obj
 * @param {{ newBase: string, files: Set<string>, prevBase?: string }} opts
 */
export function relinkObject(obj, { newBase, files, prevBase }) {
  const base = newBase.endsWith('/') ? newBase : `${newBase}/`;
  const prev = prevBase ? (prevBase.endsWith('/') ? prevBase : `${prevBase}/`) : null;
  let changed = 0;
  const visit = (node) => {
    if (Array.isArray(node)) {
      node.forEach((v, i) => { if (typeof v === 'string') { const n = fix(v); if (n !== v) { node[i] = n; changed++; } } else visit(v); });
    } else if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        if (typeof v === 'string') { const n = fix(v); if (n !== v) { node[k] = n; changed++; } } else visit(v);
      }
    }
  };
  const fix = (s) => {
    if (!s || s.startsWith('data:')) return s;
    const p = candidatePath(s, prev);
    if (p == null) return s;
    const f = matchFile(p, files);
    return f ? `${base}${f}` : s;
  };
  visit(obj);
  return changed;
}

async function jsonFiles(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await jsonFiles(p));
    else if (e.name.toLowerCase().endsWith('.json')) out.push(p);
  }
  return out;
}

/**
 * Relink every .json file under `dir`.
 * @param {string} dir
 * @param {{ newBase: string, files: string[]|Set<string>, prevBase?: string }} opts
 * @returns {{ files: number, changed: number }}
 */
export async function relinkAnyMetadata(dir, { newBase, files, prevBase } = {}) {
  if (!newBase) throw new Error('relinkAnyMetadata needs newBase');
  const set = files instanceof Set ? files : new Set(files ?? []);
  let changed = 0;
  const list = await jsonFiles(dir);
  for (const p of list) {
    let obj;
    try { obj = JSON.parse(await readFile(p, 'utf8')); } catch { continue; }
    const n = relinkObject(obj, { newBase, files: set, prevBase });
    if (n) { await writeFile(p, JSON.stringify(obj, null, 2)); changed += n; }
  }
  return { files: list.length, changed };
}
