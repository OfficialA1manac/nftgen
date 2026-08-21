// Token registry: the ledger of every NaAnime token ever generated or minted.
//
// Backed by SQLite through node:sqlite (built into Node >= 22.5) so there is no
// native dependency to install. Two jobs:
//   1. Tracking - which token lives where (collection, network, contract, tx).
//   2. Uniqueness - UNIQUE constraints on DNA and image hash make every token a
//      true 1-of-1 across *all* collections and networks, not just within one run.

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB_PATH = join(HERE, '..', '..', '..', '..', 'data', 'naanime.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS collections (
  slug          TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  symbol        TEXT,
  seed          TEXT NOT NULL,
  cast          TEXT NOT NULL,
  count         INTEGER NOT NULL,
  animated      TEXT NOT NULL,
  quality       TEXT,
  provenanceHash TEXT,
  imagesCid     TEXT,
  metadataCid   TEXT,
  baseTokenURI  TEXT,
  dir           TEXT,
  createdAt     TEXT NOT NULL,
  updatedAt     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tokens (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  collectionSlug TEXT NOT NULL REFERENCES collections(slug) ON DELETE CASCADE,
  tokenId       INTEGER NOT NULL,
  name          TEXT NOT NULL,
  characterId   TEXT NOT NULL,
  characterName TEXT NOT NULL,
  element       TEXT,
  dna           TEXT NOT NULL UNIQUE,
  dnaHash       TEXT NOT NULL UNIQUE,
  imageSha256   TEXT NOT NULL UNIQUE,
  animated      INTEGER NOT NULL,
  rarityTier    TEXT,
  rarityRank    INTEGER,
  rarityScore   REAL,
  imageFile     TEXT,
  metadataFile  TEXT,
  createdAt     TEXT NOT NULL,
  UNIQUE (collectionSlug, tokenId)
);
CREATE TABLE IF NOT EXISTS deployments (
  network       TEXT PRIMARY KEY,
  chainId       INTEGER NOT NULL,
  collectionSlug TEXT NOT NULL,
  contract      TEXT NOT NULL,
  deployer      TEXT,
  txHash        TEXT,
  blockNumber   INTEGER,
  verified      INTEGER NOT NULL DEFAULT 0,
  frozen        INTEGER NOT NULL DEFAULT 0,
  baseTokenURI  TEXT,
  contractURI   TEXT,
  explorer      TEXT,
  deployedAt    TEXT NOT NULL,
  updatedAt     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mints (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  network       TEXT NOT NULL,
  chainId       INTEGER NOT NULL,
  contract      TEXT NOT NULL,
  collectionSlug TEXT NOT NULL,
  tokenId       INTEGER NOT NULL,
  recipient     TEXT NOT NULL,
  txHash        TEXT NOT NULL,
  tokenURI      TEXT,
  explorerUrl   TEXT,
  mintedAt      TEXT NOT NULL,
  UNIQUE (network, contract, tokenId)
);
CREATE TABLE IF NOT EXISTS events (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  at        TEXT NOT NULL,
  kind      TEXT NOT NULL,
  network   TEXT,
  ref       TEXT,
  detail    TEXT
);
CREATE INDEX IF NOT EXISTS idx_tokens_collection ON tokens(collectionSlug);
CREATE INDEX IF NOT EXISTS idx_mints_collection ON mints(collectionSlug, tokenId);
`;

export class DuplicateTokenError extends Error {
  constructor(message, { field, value, existing } = {}) {
    super(message);
    this.name = 'DuplicateTokenError';
    this.field = field;
    this.value = value;
    this.existing = existing;
  }
}

const now = () => new Date().toISOString();

export class Registry {
  /** @param {string} path  file path or ':memory:' */
  constructor(path = DEFAULT_DB_PATH) {
    if (path !== ':memory:') {
      const dir = dirname(path);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    }
    this.path = path;
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.db.exec(SCHEMA);
  }

  close() { this.db.close(); }

  // ---------------------------------------------------------------- helpers

  _run(sql, params = []) { return this.db.prepare(sql).run(...params); }
  _get(sql, params = []) { return this.db.prepare(sql).get(...params) ?? null; }
  _all(sql, params = []) { return this.db.prepare(sql).all(...params); }

  log(kind, { network = null, ref = null, detail = null } = {}) {
    this._run('INSERT INTO events (at, kind, network, ref, detail) VALUES (?, ?, ?, ?, ?)', [
      now(), kind, network, ref, detail == null ? null : (typeof detail === 'string' ? detail : JSON.stringify(detail)),
    ]);
  }

  // ------------------------------------------------------------ uniqueness

  /** Every DNA hash already on record - feed to rollCollection({ exclude }). */
  knownDnaHashes() {
    const set = new Set();
    for (const r of this._all('SELECT dna, dnaHash FROM tokens')) { set.add(r.dna); set.add(String(r.dnaHash)); }
    return set;
  }

  /** Every image hash already on record. */
  knownImageHashes() {
    return new Set(this._all('SELECT imageSha256 FROM tokens').map((r) => r.imageSha256));
  }

  /** Look up a clash before inserting, returning the existing row or null. */
  findClash({ dna, dnaHash, imageSha256 }) {
    return this._get(
      'SELECT * FROM tokens WHERE dna = ? OR dnaHash = ? OR imageSha256 = ? LIMIT 1',
      [dna ?? '', String(dnaHash ?? ''), imageSha256 ?? ''],
    );
  }

  // ----------------------------------------------------------- collections

  recordCollection(c) {
    const t = now();
    this._run(`
      INSERT INTO collections (slug, name, symbol, seed, cast, count, animated, quality, provenanceHash, dir, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET
        name = excluded.name, symbol = excluded.symbol, seed = excluded.seed, cast = excluded.cast,
        count = excluded.count, animated = excluded.animated, quality = excluded.quality,
        provenanceHash = excluded.provenanceHash, dir = excluded.dir, updatedAt = excluded.updatedAt
    `, [
      c.slug, c.name, c.symbol ?? null, c.seed, JSON.stringify(c.cast ?? []), c.count, String(c.animated),
      c.quality ?? null, c.provenanceHash ?? null, c.dir ?? null, t, t,
    ]);
    this.log('collection', { ref: c.slug, detail: { count: c.count, seed: c.seed } });
    return this.getCollection(c.slug);
  }

  getCollection(slug) {
    const row = this._get('SELECT * FROM collections WHERE slug = ?', [slug]);
    if (row) row.cast = JSON.parse(row.cast);
    return row;
  }

  listCollections() {
    return this._all('SELECT * FROM collections ORDER BY createdAt DESC').map((r) => ({ ...r, cast: JSON.parse(r.cast) }));
  }

  setCollectionUris(slug, { imagesCid, metadataCid, baseTokenURI } = {}) {
    this._run(`
      UPDATE collections SET
        imagesCid = COALESCE(?, imagesCid), metadataCid = COALESCE(?, metadataCid),
        baseTokenURI = COALESCE(?, baseTokenURI), updatedAt = ?
      WHERE slug = ?
    `, [imagesCid ?? null, metadataCid ?? null, baseTokenURI ?? null, now(), slug]);
  }

  /** Remove a collection and its tokens (e.g. before a regenerate). Mints are kept. */
  forgetCollection(slug) {
    const minted = this._get('SELECT COUNT(*) AS n FROM mints WHERE collectionSlug = ?', [slug]).n;
    if (minted > 0) {
      throw new Error(`Collection "${slug}" has ${minted} minted token(s) on chain; refusing to forget it.`);
    }
    this._run('DELETE FROM tokens WHERE collectionSlug = ?', [slug]);
    this._run('DELETE FROM collections WHERE slug = ?', [slug]);
    this.log('forget', { ref: slug });
  }

  // ---------------------------------------------------------------- tokens

  /**
   * Insert a batch of tokens atomically. Throws DuplicateTokenError (and rolls
   * back the whole batch) when any DNA, DNA hash or image hash already exists -
   * including within the batch itself.
   */
  recordTokens(collectionSlug, tokens) {
    const stmt = this.db.prepare(`
      INSERT INTO tokens (collectionSlug, tokenId, name, characterId, characterName, element, dna, dnaHash,
        imageSha256, animated, rarityTier, rarityRank, rarityScore, imageFile, metadataFile, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const t = now();
    this.db.exec('BEGIN');
    try {
      for (const tk of tokens) {
        const clash = this.findClash(tk);
        if (clash) {
          const field = clash.dna === tk.dna ? 'dna' : String(clash.dnaHash) === String(tk.dnaHash) ? 'dnaHash' : 'imageSha256';
          throw new DuplicateTokenError(
            `Token ${collectionSlug}#${tk.tokenId} duplicates ${clash.collectionSlug}#${clash.tokenId} (${field})`,
            { field, value: tk[field], existing: clash },
          );
        }
        stmt.run(
          collectionSlug, tk.tokenId, tk.name, tk.characterId, tk.characterName, tk.element ?? null,
          tk.dna, String(tk.dnaHash), tk.imageSha256, tk.animated ? 1 : 0,
          tk.rarityTier ?? null, tk.rarityRank ?? null, tk.rarityScore ?? null,
          tk.imageFile ?? null, tk.metadataFile ?? null, t,
        );
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    this.log('tokens', { ref: collectionSlug, detail: { count: tokens.length } });
    return tokens.length;
  }

  listTokens({ collectionSlug, network, limit = 1000, offset = 0 } = {}) {
    const where = [];
    const params = [];
    if (collectionSlug) { where.push('t.collectionSlug = ?'); params.push(collectionSlug); }
    if (network) { where.push('m.network = ?'); params.push(network); }
    const sql = `
      SELECT t.*, m.network, m.chainId, m.contract, m.recipient, m.txHash, m.tokenURI, m.explorerUrl, m.mintedAt
      FROM tokens t
      LEFT JOIN mints m ON m.collectionSlug = t.collectionSlug AND m.tokenId = t.tokenId
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY t.collectionSlug, t.tokenId
      LIMIT ? OFFSET ?
    `;
    return this._all(sql, [...params, limit, offset]).map((r) => ({ ...r, animated: Boolean(r.animated), status: r.txHash ? 'minted' : 'generated' }));
  }

  getToken(collectionSlug, tokenId) {
    return this.listTokens({ collectionSlug }).find((t) => t.tokenId === Number(tokenId)) ?? null;
  }

  // ----------------------------------------------------------- deployments

  recordDeployment(d) {
    const t = now();
    this._run(`
      INSERT INTO deployments (network, chainId, collectionSlug, contract, deployer, txHash, blockNumber,
        verified, frozen, baseTokenURI, contractURI, explorer, deployedAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(network) DO UPDATE SET
        chainId = excluded.chainId, collectionSlug = excluded.collectionSlug, contract = excluded.contract,
        deployer = excluded.deployer, txHash = excluded.txHash, blockNumber = excluded.blockNumber,
        verified = excluded.verified, frozen = excluded.frozen, baseTokenURI = excluded.baseTokenURI,
        contractURI = excluded.contractURI, explorer = excluded.explorer, deployedAt = excluded.deployedAt,
        updatedAt = excluded.updatedAt
    `, [
      d.network, d.chainId, d.collectionSlug, d.contract, d.deployer ?? null, d.txHash ?? null, d.blockNumber ?? null,
      d.verified ? 1 : 0, d.frozen ? 1 : 0, d.baseTokenURI ?? null, d.contractURI ?? null, d.explorer ?? null,
      d.deployedAt ?? t, t,
    ]);
    this.log('deploy', { network: d.network, ref: d.contract, detail: { txHash: d.txHash } });
  }

  updateDeployment(network, patch) {
    const allowed = ['verified', 'frozen', 'baseTokenURI', 'contractURI'];
    const sets = [];
    const params = [];
    for (const k of allowed) {
      if (patch[k] === undefined) continue;
      sets.push(`${k} = ?`);
      params.push(typeof patch[k] === 'boolean' ? (patch[k] ? 1 : 0) : patch[k]);
    }
    if (!sets.length) return;
    sets.push('updatedAt = ?');
    params.push(now(), network);
    this._run(`UPDATE deployments SET ${sets.join(', ')} WHERE network = ?`, params);
    this.log('deployment-update', { network, detail: patch });
  }

  getDeployment(network) {
    const r = this._get('SELECT * FROM deployments WHERE network = ?', [network]);
    return r ? { ...r, verified: Boolean(r.verified), frozen: Boolean(r.frozen) } : null;
  }

  listDeployments() {
    return this._all('SELECT * FROM deployments ORDER BY deployedAt').map((r) => ({ ...r, verified: Boolean(r.verified), frozen: Boolean(r.frozen) }));
  }

  // ----------------------------------------------------------------- mints

  /** Record a run of sequential token ids minted in one transaction. */
  recordMints({ network, chainId, contract, collectionSlug, fromTokenId, quantity, recipient, txHash, tokenURIBase, tokenURISuffix = '.json', explorerBase }) {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO mints (network, chainId, contract, collectionSlug, tokenId, recipient, txHash, tokenURI, explorerUrl, mintedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const t = now();
    this.db.exec('BEGIN');
    try {
      for (let i = 0; i < quantity; i++) {
        const id = fromTokenId + i;
        stmt.run(
          network, chainId, contract, collectionSlug, id, recipient, txHash,
          tokenURIBase ? `${tokenURIBase}${id}${tokenURISuffix}` : null,
          explorerBase ? `${explorerBase}/instance/${id}` : null, t,
        );
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    this.log('mint', { network, ref: txHash, detail: { fromTokenId, quantity, recipient } });
    return quantity;
  }

  listMints({ network, collectionSlug } = {}) {
    const where = [];
    const params = [];
    if (network) { where.push('network = ?'); params.push(network); }
    if (collectionSlug) { where.push('collectionSlug = ?'); params.push(collectionSlug); }
    return this._all(`SELECT * FROM mints ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY mintedAt, tokenId`, params);
  }

  // ---------------------------------------------------------------- report

  stats() {
    const one = (sql, p = []) => this._get(sql, p);
    return {
      collections: one('SELECT COUNT(*) AS n FROM collections').n,
      tokens: one('SELECT COUNT(*) AS n FROM tokens').n,
      animated: one('SELECT COUNT(*) AS n FROM tokens WHERE animated = 1').n,
      minted: one('SELECT COUNT(*) AS n FROM mints').n,
      deployments: one('SELECT COUNT(*) AS n FROM deployments').n,
      uniqueDna: one('SELECT COUNT(DISTINCT dnaHash) AS n FROM tokens').n,
      uniqueImages: one('SELECT COUNT(DISTINCT imageSha256) AS n FROM tokens').n,
      byNetwork: this._all('SELECT network, COUNT(*) AS minted FROM mints GROUP BY network'),
      byCharacter: this._all('SELECT characterName AS character, COUNT(*) AS tokens FROM tokens GROUP BY characterName ORDER BY tokens DESC'),
      byTier: this._all('SELECT rarityTier AS tier, COUNT(*) AS tokens FROM tokens GROUP BY rarityTier'),
      events: one('SELECT COUNT(*) AS n FROM events').n,
    };
  }

  recentEvents(limit = 50) {
    return this._all('SELECT * FROM events ORDER BY id DESC LIMIT ?', [limit]);
  }

  exportJson() {
    return {
      exportedAt: now(),
      collections: this.listCollections(),
      tokens: this.listTokens({ limit: 1_000_000 }),
      deployments: this.listDeployments(),
      mints: this.listMints(),
      stats: this.stats(),
    };
  }

  exportCsv() {
    const rows = this.listTokens({ limit: 1_000_000 });
    const cols = ['collectionSlug', 'tokenId', 'name', 'characterName', 'element', 'animated', 'rarityTier', 'rarityRank', 'rarityScore', 'dnaHash', 'imageSha256', 'network', 'chainId', 'contract', 'recipient', 'txHash', 'tokenURI', 'explorerUrl', 'mintedAt', 'status'];
    const esc = (v) => {
      const s = v == null ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
  }
}

let shared = null;
/** Process-wide registry on the default path (lazily opened). */
export function openRegistry(path) {
  if (path) return new Registry(path);
  if (!shared) shared = new Registry();
  return shared;
}
