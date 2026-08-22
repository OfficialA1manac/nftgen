// IPFS pinning.
//
// Three backends, no SDK dependencies - all of them are plain HTTP:
//
//   none    manual upload; returns instructions and does not touch the network
//   pinata  api.pinata.cloud, JWT auth
//   kubo    a local IPFS daemon (ipfs daemon), default 127.0.0.1:5001
//
// Every backend returns the same shape: { cid, uri, gatewayUrl, files }.

import { readdir, readFile, stat } from 'node:fs/promises';
import { openVault } from '../vault/index.js';
import { join, relative, sep } from 'node:path';

export const PINNERS = ['vault', 'none', 'pinata', 'kubo'];

/** Recursively list files under `dir` as { abs, rel } with POSIX-style rel. */
async function listFiles(dir, root = dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await listFiles(abs, root));
    else out.push({ abs, rel: relative(root, abs).split(sep).join('/') });
  }
  return out;
}

/**
 * Pin a directory.
 *
 * @param {string} dir
 * @param {object} opts
 * @param {'none'|'pinata'|'kubo'} opts.provider
 * @param {string} [opts.token]      Pinata JWT
 * @param {string} [opts.apiUrl]     Kubo API root
 * @param {string} [opts.name]       pin name / wrapper directory name
 * @param {string} [opts.gateway]    gateway used for the returned preview URL
 */
export async function pin(dir, opts = {}) {
  const provider = opts.provider ?? 'none';
  const files = await listFiles(dir);
  if (!files.length) throw new Error(`Nothing to pin - ${dir} is empty`);

  const totalBytes = (await Promise.all(files.map(async (f) => (await stat(f.abs)).size)))
    .reduce((a, b) => a + b, 0);

  switch (provider) {
    case 'none':
      return {
        cid: null,
        uri: null,
        gatewayUrl: null,
        provider,
        files: files.length,
        totalBytes,
        instructions: [
          `Upload the folder ${dir} to any IPFS pinning service as a directory.`,
          'Copy the resulting directory CID.',
          'Run the relink step with that CID so the metadata points at the real files.',
        ],
      };
    case 'vault': {
      // Free, original, content-addressed hosting - see ../vault/index.js.
      const vault = await openVault(opts.vaultDir, opts.publicUrl ? { publicUrl: opts.publicUrl } : undefined);
      const r = await vault.addDirectory(dir, { name: opts.name });
      return {
        cid: r.setId,
        uri: r.url,
        gatewayUrl: r.url,
        provider: 'vault',
        files: r.files,
        totalBytes: r.totalBytes,
        publicUrl: r.publicUrl,
        instructions: r.publicUrl ? [] : [
          'VAULT_PUBLIC_URL is not set, so URIs point at the local studio gateway.',
          'Export + publish the vault (npm run vault -- publish) and set VAULT_PUBLIC_URL to the public address, then relink.',
        ],
      };
    }
    case 'pinata':
      return pinPinata(dir, files, totalBytes, opts);
    case 'kubo':
      return pinKubo(dir, files, totalBytes, opts);
    default:
      throw new Error(`Unknown pin provider: ${provider}`);
  }
}

async function pinPinata(dir, files, totalBytes, opts) {
  if (!opts.token) throw new Error('Pinata requires a JWT (opts.token)');
  const wrapper = opts.name ?? 'naanime';
  const form = new FormData();

  for (const f of files) {
    const buf = await readFile(f.abs);
    // Pinata reconstructs the directory from each part's filename path.
    form.append('file', new Blob([buf]), `${wrapper}/${f.rel}`);
  }
  form.append('pinataOptions', JSON.stringify({ cidVersion: 1, wrapWithDirectory: false }));
  form.append('pinataMetadata', JSON.stringify({ name: wrapper }));

  const res = await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS', {
    method: 'POST',
    headers: { Authorization: `Bearer ${opts.token}` },
    body: form,
  });
  if (!res.ok) throw new Error(`Pinata upload failed (${res.status}): ${await res.text()}`);

  const json = await res.json();
  const cid = json.IpfsHash;
  return {
    cid,
    uri: `ipfs://${cid}/`,
    gatewayUrl: `${opts.gateway ?? 'https://gateway.pinata.cloud/ipfs/'}${cid}/`,
    provider: 'pinata',
    files: files.length,
    totalBytes,
  };
}

async function pinKubo(dir, files, totalBytes, opts) {
  const api = (opts.apiUrl ?? 'http://127.0.0.1:5001').replace(/\/$/, '');
  const wrapper = opts.name ?? 'naanime';
  const form = new FormData();

  for (const f of files) {
    const buf = await readFile(f.abs);
    form.append('file', new Blob([buf]), `${wrapper}/${f.rel}`);
  }

  const url = `${api}/api/v0/add?recursive=true&wrap-with-directory=false&pin=true&cid-version=1&quieter=false`;
  const res = await fetch(url, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`Kubo add failed (${res.status}): ${await res.text()}`);

  // Kubo streams NDJSON, one object per file; the directory entry is last.
  const lines = (await res.text()).trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const dirEntry = [...lines].reverse().find((l) => l.Name === wrapper) ?? lines[lines.length - 1];
  const cid = dirEntry.Hash;

  return {
    cid,
    uri: `ipfs://${cid}/`,
    gatewayUrl: `${opts.gateway ?? 'http://127.0.0.1:8080/ipfs/'}${cid}/`,
    provider: 'kubo',
    files: files.length,
    totalBytes,
  };
}
