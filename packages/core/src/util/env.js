// Zero-dependency .env loader.
//
// Reads `<repo>/.env` (or an explicit path) and copies KEY=VALUE pairs into
// process.env without overriding anything already set by the shell, so a CI
// secret or an inline `PRIVATE_KEY=... node ...` always wins over the file.

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = join(HERE, '..', '..', '..', '..');
export const ENV_PATH = join(REPO_ROOT, '.env');

/** Parse dotenv text into a plain object. Supports quotes, `#` comments, `export`. */
export function parseEnv(text) {
  const out = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let value = m[2];
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, '');
    out[m[1]] = value.trim();
  }
  return out;
}

/** Load .env into process.env. Returns the keys that were newly set. */
export function loadEnv(path = ENV_PATH, env = process.env) {
  if (!existsSync(path)) return [];
  const parsed = parseEnv(readFileSync(path, 'utf8'));
  const set = [];
  for (const [k, v] of Object.entries(parsed)) {
    if (env[k] === undefined || env[k] === '') { env[k] = v; set.push(k); }
  }
  return set;
}

loadEnv();
