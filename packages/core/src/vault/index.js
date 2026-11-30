// NaAnime Vault - free, original, content-addressed NFT asset hosting.
//
// Layout of <vault>/ (local, gitignored):
//
//   index.json                  { sets: {<setId>: {name,count,totalBytes,files,addedAt}}, objects: {<sha256>: {ext,size,mime}} }
//   objects/<sha256><ext>       every unique file once, named by its own hash
//   sets/<setId>/<rel>          a browsable copy of each stored directory
//   site/                       static export (exportSite), host it anywhere
//
// A set id is sha256 of its sorted "rel:hash\n" lines, so it changes when any
// byte or name changes and is identical for identical content. Published sets
// can be re-hashed by anyone to prove nothing moved.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, stat, writeFile, copyFile } from 'node:fs/promises';
import { dirname, extname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_VAULT_DIR = join(HERE, '..', '..', '..', '..', 'vault');

const HEX64 = /^[0-9a-f]{64}$/;

const MIME = {
  '.png': 'image/png', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.apng': 'image/apng', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.pdf': 'application/pdf',
};

/** MIME type from a path or file name. Unknown -> application/octet-stream. */
export function mimeOf(path) {
  return MIME[extname(String(path)).toLowerCase()] ?? 'application/octet-stream';
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Set id of a file list [{ rel, hash }] - order-independent. */
export function setIdOf(entries) {
  const lines = entries.map((e) => `${e.rel}:${e.hash}\n`).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return sha256(lines.join(''));
}

/** Normalise a set-relative path; null if it escapes the set. */
function safeRel(rel) {
  const s = String(rel ?? '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!s) return '';
  if (s.split('/').some((p) => p === '..' || p === '.')) return null;
  const n = posix.normalize(s);
  return n.startsWith('..') ? null : n;
}

async function listFiles(dir, root = dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const abs = join(dir, e.name);
    if (e.isDirectory()) out.push(...await listFiles(abs, root));
    else if (e.isFile()) out.push({ abs, rel: relative(root, abs).split(sep).join('/') });
  }
  return out.sort((a, b) => (a.rel < b.rel ? -1 : 1));
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const STYLE = `<style>body{font:14px/1.5 system-ui,sans-serif;max-width:1100px;margin:40px auto;padding:0 20px;color:#222}
table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:6px 8px;border-bottom:1px solid #ddd;font-size:13px}code{font-size:11px;word-break:break-all}</style>`;

function localGateway() {
  const host = process.env.HOST && process.env.HOST !== '0.0.0.0' ? process.env.HOST : '127.0.0.1';
  return `http://${host}:${process.env.PORT ?? 4600}`;
}

export class Vault {
  /**
   * @param {string} [dir]
   * @param {{ publicUrl?: string }} [opts]  public base the exported site is served from
   */
  constructor(dir = DEFAULT_VAULT_DIR, opts = {}) {
    this.dir = dir;
    this.siteDir = join(dir, 'site');
    this.publicUrl = String(opts.publicUrl || process.env.VAULT_PUBLIC_URL || '').replace(/\/+$/, '');
    this.index = { sets: {}, objects: {} };
  }

  get indexPath() { return join(this.dir, 'index.json'); }

  /** Base used in returned URLs: the public host, else the local studio gateway. */
  get baseUrl() { return this.publicUrl || localGateway(); }

  setUrl(setId) { return `${this.baseUrl}/sets/${setId}/`; }

  async load() {
    try {
      const j = JSON.parse(await readFile(this.indexPath, 'utf8'));
      this.index = { sets: j.sets ?? {}, objects: j.objects ?? {} };
      if (!this.publicUrl && j.publicUrl) this.publicUrl = j.publicUrl;
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    return this;
  }

  async save() {
    await mkdir(this.dir, { recursive: true });
    const tmp = `${this.indexPath}.tmp`;
    await writeFile(tmp, JSON.stringify({ version: 1, publicUrl: this.publicUrl || null, ...this.index }, null, 2));
    const { rename } = await import('node:fs/promises');
    await rename(tmp, this.indexPath);
  }

  objectPath(hash) {
    const o = this.index.objects[hash];
    return join(this.dir, 'objects', `${hash}${o?.ext ?? ''}`);
  }

  /** Store every file under `dir` as one set. Idempotent. */
  async addDirectory(dir, { name } = {}) {
    const files = await listFiles(dir);
    if (!files.length) throw new Error(`Nothing to store - ${dir} is empty`);
    await mkdir(join(this.dir, 'objects'), { recursive: true });

    const entries = [];
    let added = 0;
    let totalBytes = 0;
    for (const f of files) {
      const buf = await readFile(f.abs);
      const hash = sha256(buf);
      const ext = extname(f.rel).toLowerCase();
      totalBytes += buf.length;
      entries.push({ rel: f.rel, hash, buf });
      if (!this.index.objects[hash] || !existsSync(this.objectPath(hash))) {
        this.index.objects[hash] = { ext, size: buf.length, mime: mimeOf(f.rel) };
        await writeFile(this.objectPath(hash), buf);
        added++;
      }
    }

    const setId = setIdOf(entries);
    const setDir = join(this.dir, 'sets', setId);
    for (const e of entries) {
      const target = join(setDir, ...e.rel.split('/'));
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, e.buf);
    }
    const prev = this.index.sets[setId];
    this.index.sets[setId] = {
      name: name ?? prev?.name ?? null,
      count: entries.length,
      totalBytes,
      files: Object.fromEntries(entries.map((e) => [e.rel, e.hash])),
      addedAt: prev?.addedAt ?? new Date().toISOString(),
    };
    await this.save();
    return {
      setId, url: this.setUrl(setId), files: entries.length, totalBytes, added,
      name: this.index.sets[setId].name, publicUrl: this.publicUrl || null,
    };
  }

  /** { buffer, mime } for a file in a set, or null. Re-hashes before serving. */
  async readSetFile(setId, rel) {
    if (!HEX64.test(String(setId))) return null;
    const set = this.index.sets[setId];
    if (!set) return null;
    const r = safeRel(rel);
    if (r === null) return null;
    if (r === '' || r.endsWith('/')) return { buffer: Buffer.from(this.#setPage(setId, set)), mime: mimeOf('x.html') };
    const hash = set.files[r];
    if (!hash) return null;
    const hit = await this.readObject(hash);
    return hit ? { ...hit, mime: mimeOf(r) } : null;
  }

  /** { buffer, mime } for /objects/<hash>[.ext], or null. */
  async readObject(key) {
    const hash = String(key).split('.')[0].toLowerCase();
    if (!HEX64.test(hash) || !this.index.objects[hash]) return null;
    try {
      const buffer = await readFile(this.objectPath(hash));
      if (sha256(buffer) !== hash) return null;
      return { buffer, mime: this.index.objects[hash].mime ?? 'application/octet-stream' };
    } catch { return null; }
  }

  /** Re-hash every object and every set copy on disk. */
  async verify() {
    const bad = [];
    for (const hash of Object.keys(this.index.objects)) {
      try {
        const actual = sha256(await readFile(this.objectPath(hash)));
        if (actual !== hash) bad.push({ kind: 'object', hash, actual });
      } catch { bad.push({ kind: 'object', hash, missing: true }); }
    }
    for (const [setId, set] of Object.entries(this.index.sets)) {
      for (const [rel, hash] of Object.entries(set.files)) {
        const p = join(this.dir, 'sets', setId, ...rel.split('/'));
        try {
          const actual = sha256(await readFile(p));
          if (actual !== hash) bad.push({ kind: 'set', set: setId, file: rel, expected: hash, actual });
        } catch { bad.push({ kind: 'set', set: setId, file: rel, expected: hash, missing: true }); }
      }
      const files = Object.entries(set.files).map(([rel, hash]) => ({ rel, hash }));
      if (setIdOf(files) !== setId) bad.push({ kind: 'set-id', set: setId });
    }
    return { objects: Object.keys(this.index.objects).length, sets: Object.keys(this.index.sets).length, bad };
  }

  #setPage(setId, set) {
    const rows = Object.entries(set.files)
      .map(([rel, hash]) => `<tr><td><a href="${esc(rel)}">${esc(rel)}</a></td><td><code>${hash}</code></td></tr>`).join('');
    return `<!doctype html><meta charset="utf-8"><title>${esc(set.name ?? setId)}</title>${STYLE}
<p><a href="../../">vault</a> / set</p><h1>${esc(set.name ?? setId)}</h1><p><code>${setId}</code></p>
<table><thead><tr><th>File</th><th>SHA-256</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  #rootPage(keepSets = {}) {
    const rows = Object.entries({ ...keepSets, ...this.index.sets }).map(([id, s]) =>
      `      <tr><td><a href="sets/${id}/">${esc(s.name ?? id)}</a></td><td><code>${id}</code></td><td>${s.count}</td><td>${Math.round(s.totalBytes / 1024)} KB</td><td>${String(s.addedAt ?? '').slice(0, 10)}</td></tr>`).join('\n');
    return `<!doctype html><meta charset="utf-8"><title>NaAnime Vault</title>${STYLE}
<h1>NaAnime Vault</h1>
<p>Content-addressed asset store. Every set id is the SHA-256 of its file list; every file is named by its own SHA-256.
Re-hash anything served here to prove it has not changed. Machine-readable: <a href="vault.json">vault.json</a>.</p>
<table><thead><tr><th>Set</th><th>Set id</th><th>Files</th><th>Size</th><th>Added</th></tr></thead><tbody>
${rows}
</tbody></table>`;
  }

  /** Write a static site to <vault>/site: index.html, vault.json, .nojekyll, sets/<id>/... */
  async exportSite({ clean = false, keepSets = {} } = {}) {
    const dir = this.siteDir;
    if (clean) await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    let copied = 0;
    for (const [setId, set] of Object.entries(this.index.sets)) {
      const setDir = join(dir, 'sets', setId);
      for (const [rel, hash] of Object.entries(set.files)) {
        const target = join(setDir, ...rel.split('/'));
        try {
          if ((await stat(target)).size === this.index.objects[hash]?.size && sha256(await readFile(target)) === hash) continue;
        } catch { /* missing */ }
        await mkdir(dirname(target), { recursive: true });
        await copyFile(this.objectPath(hash), target);
        copied++;
      }
      await writeFile(join(setDir, 'index.html'), this.#setPage(setId, set));
    }
    await writeFile(join(dir, '.nojekyll'), '');
    await writeFile(join(dir, 'index.html'), this.#rootPage(keepSets));
    // keepSets: sets already published by someone else (or an older machine)
    // that this vault does not hold - listed so the index never forgets them.
    const sets = {
      ...keepSets,
      ...Object.fromEntries(Object.entries(this.index.sets).map(([id, s]) =>
        [id, { name: s.name, count: s.count, totalBytes: s.totalBytes, files: s.files }])),
    };
    // Keep the previous timestamp when nothing changed, so re-publishing
    // identical content is a true no-op (no empty commits).
    let exportedAt = new Date().toISOString();
    try {
      const prev = JSON.parse(await readFile(join(dir, 'vault.json'), 'utf8'));
      if (JSON.stringify(prev.sets) === JSON.stringify(sets) && prev.publicUrl === (this.publicUrl || null)) exportedAt = prev.exportedAt;
    } catch { /* first export */ }
    await writeFile(join(dir, 'vault.json'), JSON.stringify({
      name: 'NaAnime Vault', version: 1, publicUrl: this.publicUrl || null, exportedAt, sets,
    }, null, 2));
    return { dir, sets: Object.keys(sets).length, objects: Object.keys(this.index.objects).length, copied };
  }

  /** Fetch `url` and compare its sha256 with `expected`. */
  static async verifyRemote(url, expected) {
    const res = await fetch(url, { cache: 'no-store', headers: { 'cache-control': 'no-cache' } });
    if (!res.ok) return { ok: false, url, status: res.status, expected, actual: null, bytes: 0 };
    const buf = Buffer.from(await res.arrayBuffer());
    const actual = sha256(buf);
    return { ok: actual === expected, url, status: res.status, contentType: res.headers.get('content-type'), expected, actual, bytes: buf.length };
  }
}

/** Open (and load) the vault. */
export async function openVault(dir, opts) {
  return new Vault(dir || process.env.VAULT_DIR || DEFAULT_VAULT_DIR, opts ?? {}).load();
}

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/**
 * Export the site and push it to a git remote branch (GitHub Pages = free).
 *
 * Append-only: the currently published branch is fetched first and the export
 * is layered on top of it, so a publish from a machine whose vault lacks older
 * sets can never delete files that live tokens point at. Pushes are never
 * forced; a rejected push means someone else published - re-run to rebase.
 */
export async function publishGit(vault, { remote, branch = 'gh-pages', message } = {}) {
  if (!remote) throw new Error('No git remote. Pass --remote <git url> or set VAULT_GIT_REMOTE.');
  const site = vault.siteDir;
  await rm(site, { recursive: true, force: true });
  await mkdir(site, { recursive: true });
  git(site, 'init', '-q');
  git(site, 'config', 'user.email', 'vault@naanime.local');
  git(site, 'config', 'user.name', 'NaAnime Vault');

  let published = false;
  try {
    git(site, 'fetch', '-q', '--depth', '1', remote, branch);
    published = true;
  } catch { /* first publish: branch does not exist yet */ }

  let keepSets = {};
  if (published) {
    git(site, 'checkout', '-q', '-f', '-B', branch, 'FETCH_HEAD');
    try { keepSets = JSON.parse(await readFile(join(site, 'vault.json'), 'utf8')).sets ?? {}; } catch { /* no index yet */ }
  } else {
    git(site, 'checkout', '-q', '-b', branch);
  }

  const ex = await vault.exportSite({ keepSets });
  git(site, 'add', '-A');
  // Guard: an export must never remove a published file.
  const deleted = git(site, 'diff', '--cached', '--name-only', '--diff-filter=D');
  if (deleted) throw new Error(`Refusing to publish: it would delete published files:\n  ${deleted.split('\n').slice(0, 10).join('\n  ')}`);

  let committed = false;
  if (git(site, 'status', '--porcelain')) {
    git(site, 'commit', '-q', '-m', message ?? `vault publish ${new Date().toISOString()}`);
    committed = true;
  }
  if (committed) git(site, 'push', '-q', remote, `HEAD:refs/heads/${branch}`);
  return { site, remote, branch, committed, sets: Object.keys({ ...keepSets, ...vault.index.sets }).length, kept: Object.keys(keepSets).length };
}

/**
 * Prove the public host serves exactly the stored bytes of <setId>/<rel>.
 * Static hosts (GitHub Pages) take a minute or two to go live, so this retries.
 */
export async function verifyPublished(vault, setId, rel, { attempts = 20, delayMs = 15000 } = {}) {
  if (!vault.publicUrl) throw new Error('verifyPublished needs a public URL (VAULT_PUBLIC_URL).');
  const hash = vault.index.sets[setId]?.files?.[rel];
  if (!hash) throw new Error(`${rel} is not in set ${setId}`);
  const url = `${vault.publicUrl}/sets/${setId}/${rel}`;
  let last;
  for (let i = 0; i < attempts; i++) {
    try { last = await Vault.verifyRemote(url, hash); } catch (err) { last = { ok: false, url, error: err.message }; }
    if (last.ok) return last;
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, delayMs));
  }
  throw new Error(`Public host does not serve ${url} correctly yet (${last?.status ?? last?.error ?? 'hash mismatch'}). Publish the vault and re-run.`);
}
