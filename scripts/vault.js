#!/usr/bin/env node
// NaAnime Vault CLI - free, original, content-addressed NFT asset hosting.
// Works for ANY NFT collection: point it at a folder of images and a folder
// of metadata JSON and it produces immutable URLs + rewritten metadata.
//
//   npm run vault -- add <dir> [--name x]              store a directory as a set, print its id + URL
//   npm run vault -- host <collectionDir>              store images/ + metadata/ of any collection and
//                                                      rewrite the metadata to the vault URLs
//                                                      [--images images --metadata metadata] [--public-url https://...]
//   npm run vault -- list                              sets in the vault
//   npm run vault -- verify                            re-hash everything on disk
//   npm run vault -- check <url> <sha256>              verify what a public URL serves
//   npm run vault -- export                            write vault/site (static, host anywhere)
//   npm run vault -- publish [--remote <git url>] [--branch gh-pages]
//                                                      export + commit + push vault/site with plain git (GitHub Pages = free)
//   npm run vault -- setup [--repo naanime-vault]      create a free GitHub Pages host with gh, push, enable Pages, write .env
//   npm run vault -- serve [--port 4610]               standalone zero-dependency gateway for vault/site
//
// Public URL comes from --public-url or VAULT_PUBLIC_URL in .env, e.g.
//   https://<github-user>.github.io/<repo>      (GitHub Pages, free)

import '../packages/core/src/util/env.js';
import { createServer } from 'node:http';
import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { openVault, relinkAnyMetadata, mimeOf, Vault, publishGit, setupGitHubPages, ghUser } from '@naanime/core';

const argv = process.argv.slice(2);
const cmd = argv.find((a) => !a.startsWith('--')) ?? 'list';
const positional = argv.filter((a) => !a.startsWith('--')).slice(1);
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  if (i !== -1 && argv[i + 1] && !argv[i + 1].startsWith('--')) return argv[i + 1];
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  return i !== -1 ? true : fallback;
};

const publicUrl = flag('public-url', process.env.VAULT_PUBLIC_URL ?? '');
const vault = await openVault(flag('dir'), { publicUrl });
const row = (k, v) => console.log(`  ${String(k).padEnd(14)} ${v}`);

async function walkRel(dir, root = dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const abs = join(dir, e.name);
    if (e.isDirectory()) out.push(...await walkRel(abs, root));
    else out.push(abs.slice(root.length + 1).split('\\').join('/'));
  }
  return out;
}

async function main() {
switch (cmd) {
  case 'add': {
    const dir = positional[0];
    if (!dir) throw new Error('usage: vault add <dir> [--name x]');
    const r = await vault.addDirectory(resolve(dir), { name: flag('name', null) });
    console.log();
    row('set id', r.setId);
    row('url', r.url);
    row('files', `${r.files} (${(r.totalBytes / 1024).toFixed(0)} KB, ${r.added} new objects)`);
    if (!r.publicUrl) console.log('\n  No VAULT_PUBLIC_URL - this URL is the local studio gateway. Run "vault publish" and set the public URL for a real drop.\n');
    break;
  }

  case 'host': {
    // Any collection: <dir>/images + <dir>/metadata (names configurable).
    const dir = resolve(positional[0] ?? '.');
    const imagesDir = join(dir, flag('images', 'images'));
    const metaDir = join(dir, flag('metadata', 'metadata'));
    if (!existsSync(imagesDir) || !existsSync(metaDir)) throw new Error(`expected ${imagesDir} and ${metaDir}`);

    const name = flag('name', dir.split(/[\\/]/).pop());
    const images = await vault.addDirectory(imagesDir, { name: `${name}-images` });
    const files = await walkRel(imagesDir);
    const prevBase = await readPrevBase(dir);
    // Contract-level metadata (OpenSea contractURI) rides along inside metadata/.
    const collectionJson = join(dir, 'collection.json');
    if (existsSync(collectionJson)) await writeFile(join(metaDir, 'collection.json'), await readFile(collectionJson));
    const rel = await relinkAnyMetadata(metaDir, { newBase: images.url, files, prevBase });
    if (existsSync(collectionJson)) await writeFile(collectionJson, await readFile(join(metaDir, 'collection.json')));
    const metadata = await vault.addDirectory(metaDir, { name: `${name}-metadata` });

    // Record for repeatability, for any collection (NaAnime manifests get the same keys).
    const manifestPath = join(dir, 'manifest.json');
    let manifest = {};
    try { manifest = JSON.parse(await readFile(manifestPath, 'utf8')); } catch { /* not a NaAnime collection */ }
    manifest.uris = { ...(manifest.uris ?? {}), imagesCid: images.setId, imagesBase: images.url, metadataCid: metadata.setId, baseTokenURI: metadata.url, contractURI: `${metadata.url}collection.json`, provider: 'vault' };
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2));

    console.log();
    row('images set', images.setId);
    row('images url', images.url);
    row('metadata set', metadata.setId);
    row('baseTokenURI', metadata.url);
    row('tokenURI(1)', `${metadata.url}1.json`);
    row('relinked', `${rel.changed} URIs in ${rel.files} metadata files`);
    if (!images.publicUrl) console.log('\n  Local gateway URLs. Set VAULT_PUBLIC_URL + "vault publish" before deploying a contract.\n');
    break;
  }

  case 'list': {
    console.log(`\nVault ${vault.dir}${vault.publicUrl ? `  ->  ${vault.publicUrl}` : '  (no public URL yet)'}\n`);
    const sets = Object.entries(vault.index.sets);
    if (!sets.length) console.log('  (empty)');
    for (const [id, s] of sets) console.log(`  ${id}  ${String(s.count).padStart(4)} files  ${String((s.totalBytes / 1024).toFixed(0)).padStart(7)} KB  ${s.name ?? ''}`);
    console.log(`\n  ${Object.keys(vault.index.objects).length} unique objects\n`);
    break;
  }

  case 'verify': {
    const r = await vault.verify();
    console.log(`\n  ${r.objects} objects, ${r.sets} sets, ${r.bad.length} problems`);
    for (const b of r.bad) console.log('  ', JSON.stringify(b));
    console.log();
    if (r.bad.length) process.exit(1);
    break;
  }

  case 'check': {
    const [url, expected] = positional;
    if (!url || !expected) throw new Error('usage: vault check <url> <sha256>');
    const r = await Vault.verifyRemote(url, expected);
    console.log(r.ok ? `\n  OK  ${r.bytes} bytes match ${expected}\n` : `\n  MISMATCH  served ${r.actual}\n  expected  ${r.expected}\n`);
    if (!r.ok) process.exit(1);
    break;
  }

  case 'export': {
    const r = await vault.exportSite({ clean: Boolean(flag('clean', false)) });
    console.log(`\n  exported ${r.sets} sets / ${r.objects} objects to ${r.dir} (${r.copied} files copied)\n`);
    break;
  }

  case 'publish': {
    const r = await publishGit(vault, { remote: flag('remote', process.env.VAULT_GIT_REMOTE), branch: flag('branch', process.env.VAULT_GIT_BRANCH ?? 'gh-pages') });
    console.log(`
  pushed ${r.site} -> ${r.remote} (${r.branch})${r.committed ? '' : ' - nothing new to commit'}`);
    console.log(`  public URL: ${vault.publicUrl || '(set VAULT_PUBLIC_URL once Pages is enabled)'}
`);
    break;
  }

  case 'setup': {
    if (!ghUser()) throw new Error('gh is not logged in. Run once:  gh auth login   (free GitHub account), then re-run.');
    const r = await setupGitHubPages(vault, { name: flag('repo', process.env.VAULT_GIT_REPO ?? 'naanime-vault'), onEvent: (e) => row(e.phase, e.url ?? e.publicUrl ?? e.remote ?? '') });
    console.log(`
  hosting ready: ${r.publicUrl}
  .env updated (VAULT_PUBLIC_URL, VAULT_GIT_REMOTE, PINNER=vault)
`);
    break;
  }

  case 'serve': {
    const port = Number(flag('port', 4610));
    const root = existsSync(vault.siteDir) ? vault.siteDir : vault.dir;
    const server = createServer(async (req, res) => {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let target = join(root, ...path.split('/').filter((p) => p && p !== '..'));
      try {
        if ((await stat(target)).isDirectory()) target = join(target, 'index.html');
        const buf = await readFile(target);
        res.writeHead(200, { 'content-type': mimeOf(target), 'content-length': buf.length, 'cache-control': extname(target) === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable', 'access-control-allow-origin': '*' });
        res.end(buf);
      } catch {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('not in vault');
      }
    });
    server.listen(port, () => console.log(`\n  vault gateway  ->  http://127.0.0.1:${port}/   (serving ${root})\n`));
    break;
  }

  default:
    console.error(`unknown command "${cmd}" - add | host | list | verify | check | export | publish | setup | serve`);
    process.exit(1);
}
}

main().catch((e) => { console.error(`
${e.message}
`); process.exit(1); });

async function readPrevBase(dir) {
  try { return JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')).uris?.imagesBase ?? null; } catch { return null; }
}
