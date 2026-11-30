#!/usr/bin/env node
// NaaNime-FlareResolve collection renderer.
//
//   npm run flare-resolve                 full quality: 2160px MP4, 1024px GIF, 4096px still
//   npm run flare-resolve -- --preview    fast review build: 1080px MP4, 768px GIF, 1024px still
//   npm run flare-resolve -- --only monster-hunt,abyss-core
//
// Output (compatible with pin / relink / ship):
//   output/naanime-flareresolve/
//     images/<id>.gif         `image`         - animated, every wallet shows it
//     images/<id>.mp4         `animation_url` - H.264 yuv420p faststart, every marketplace plays it
//     images/still/<id>.png   `still_image`   - key frame, max resolution
//     metadata/<id>.json  collection.json  manifest.json  provenance.json

import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import '@naanime/core/env';
import { rasterize } from '../packages/core/src/render/raster.js';
import { renderSceneSVG } from '../packages/core/src/art/sceneRender.js';
import { SCENE_IDS, sceneVariant } from '../packages/core/src/art/scenes.js';
import { buildContractMetadata, validateTokenMetadata } from '../packages/core/src/index.js';
import { hex } from '../packages/core/src/util/color.js';

const require = createRequire(import.meta.url);
const { GIFEncoder, quantize, applyPalette } = require('gifenc');

const argv = process.argv.slice(2);
const flag = (k, d) => { const i = argv.indexOf(`--${k}`); return i === -1 ? d : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
const preview = Boolean(flag('preview', false));

const CFG = {
  name: 'NaaNime-FlareResolve',
  symbol: flag('symbol', 'NAAFR'),
  description: 'NaaNime-FlareResolve - 22 hand-choreographed anime stick-fight scenes, two editions each. Original fighters, original techniques, fully animated. Native to the Flare networks.',
  externalUrl: flag('external-url', ''),
  royaltyBps: Number(flag('royalty-bps', 500)),
  royaltyRecipient: flag('royalty-recipient', process.env.ROYALTY_RECIPIENT ?? ''),
  videoSize: Number(flag('video-size', preview ? 1080 : 2160)),
  gifSize: Number(flag('gif-size', preview ? 768 : 1024)),
  stillSize: Number(flag('still-size', preview ? 1024 : 4096)),
  gifStep: Number(flag('gif-step', 2)),          // 24fps source -> 12fps GIF keeps wallets happy
  blur: Number(flag('blur', preview ? 2 : 3)),   // motion-blur sub-frames per video frame (180deg shutter)
  gifBlur: Number(flag('gif-blur', 2)),
  crf: Number(flag('crf', preview ? 22 : 17)),
  preset: flag('preset', preview ? 'veryfast' : 'medium'),
  out: resolve(flag('out', 'output')),
  seed: 7,
};
const only = flag('only', null);
const SLUG = 'naanime-flareresolve';
const PLACEHOLDER = 'ipfs://REPLACE_WITH_IMAGE_CID/';
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

/** Token list: scene order x 2 editions -> ids 1..22. */
function tokenPlan() {
  const plan = [];
  for (const id of SCENE_IDS) for (const v of [1, 2]) plan.push({ id, v });
  return plan.map((p, i) => ({ ...p, tokenId: i + 1 }));
}

function frameSvg(sc, i, size, sub = 0, subs = 1) {
  // Sub-frames spread across a 180-degree shutter (half the frame interval).
  const t = (i + (subs > 1 ? (sub / subs) * 0.5 : 0)) / sc.frames;
  return renderSceneSVG(sc, { t, size, seed: CFG.seed + sc.variant * 101 });
}

/** One frame as RGBA, motion-blurred by averaging `subs` sub-frames. */
function frameRGBA(sc, i, size, subs) {
  if (subs <= 1) return rasterize(frameSvg(sc, i, size), size, { png: false });
  let acc = null, w = 0, h = 0;
  for (let k = 0; k < subs; k++) {
    const r = rasterize(frameSvg(sc, i, size, k, subs), size, { png: false });
    if (!acc) { acc = new Uint16Array(r.rgba.length); w = r.width; h = r.height; }
    const px = r.rgba;
    for (let j = 0; j < px.length; j++) acc[j] += px[j];
  }
  const out = Buffer.allocUnsafe(acc.length);
  for (let j = 0; j < acc.length; j++) out[j] = Math.round(acc[j] / subs);
  return { rgba: out, width: w, height: h };
}

async function encodeMp4(sc, file) {
  const S = CFG.videoSize;
  const args = ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${S}x${S}`, '-framerate', String(sc.fps), '-i', '-',
    '-c:v', 'libx264', '-preset', CFG.preset, '-crf', String(CFG.crf), '-pix_fmt', 'yuv420p',
    '-profile:v', 'high', '-level:v', S > 1920 ? '5.1' : '4.1', '-movflags', '+faststart', '-an', file];
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
  for (let i = 0; i < sc.frames; i++) {
    const { rgba } = frameRGBA(sc, i, S, CFG.blur);
    if (!ff.stdin.write(rgba)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await done;
}

function encodeGif(sc) {
  const idx = [];
  for (let i = 0; i < sc.frames; i += CFG.gifStep) idx.push(i);
  const frames = idx.map((i) => frameRGBA(sc, i, CFG.gifSize, CFG.gifBlur));
  // One global palette from evenly spaced samples (incl. flashes and realm frames).
  const stride = Math.max(1, Math.floor(frames.length / 12));
  const samples = [];
  for (let k = 0; k < frames.length; k += stride) samples.push(frames[k].rgba);
  const palette = quantize(Buffer.concat(samples), 256, { format: 'rgb565' });
  const gif = GIFEncoder();
  const delay = Math.round((1000 / sc.fps) * CFG.gifStep);
  for (const r of frames) gif.writeFrame(applyPalette(r.rgba, palette, 'rgb565'), r.width, r.height, { palette, delay, repeat: 0 });
  gif.finish();
  return Buffer.from(gif.bytes());
}

function metadataFor(tok, sc, files) {
  const edition = tok.v === 1 ? 'I' : 'II';
  const [lead, ...rest] = sc.actors;
  const bg = sc.palette.sky1;
  return {
    name: `${CFG.name} #${tok.tokenId} - ${sc.title} (Edition ${edition})`,
    description: `${sc.title}. ${sc.lore} ${lead.name} vs. ${rest.map((a) => a.name).join(', ')}. Edition ${edition} of 2. Part of ${CFG.name}, original animated anime stick-fight scenes native to the Flare networks.`,
    image: PLACEHOLDER + files.gif,
    animation_url: PLACEHOLDER + files.mp4,
    still_image: `${PLACEHOLDER}still/${files.still}`,
    ...(CFG.externalUrl ? { external_url: `${CFG.externalUrl.replace(/\/$/, '')}/${tok.tokenId}` } : {}),
    background_color: hex(bg).replace('#', '').toUpperCase(),
    attributes: [
      { trait_type: 'Scene', value: sc.title },
      { trait_type: 'Edition', value: edition },
      { trait_type: 'Arena', value: { wasteland: 'Dust Wastes', city: 'Burning City', forest: 'Moonlit Forest', courtyard: 'Dawn Courtyard' }[sc.arena] ?? sc.arena },
      { trait_type: 'Lighting', value: tok.v === 1 ? 'Primary' : 'Alternate' },
      { trait_type: 'Fighter', value: lead.name },
      ...rest.map((a) => ({ trait_type: 'Opponent', value: a.name })),
      { trait_type: 'Fighters On Screen', value: sc.actors.length, display_type: 'number' },
      { trait_type: 'Frames', value: sc.frames, display_type: 'number' },
    ],
    properties: {
      files: [
        { uri: PLACEHOLDER + files.gif, type: 'image/gif' },
        { uri: PLACEHOLDER + files.mp4, type: 'video/mp4' },
        { uri: `${PLACEHOLDER}still/${files.still}`, type: 'image/png' },
      ],
      category: 'video',
    },
    naanime: {
      tokenId: tok.tokenId, scene: sc.id, edition: tok.v, frames: sc.frames, fps: sc.fps,
      gifSize: CFG.gifSize, videoSize: CFG.videoSize, stillSize: CFG.stillSize,
      gifSha256: files.gifSha, mp4Sha256: files.mp4Sha, stillSha256: files.stillSha,
    },
  };
}

async function main() {
  const root = join(CFG.out, SLUG);
  const dirs = { images: join(root, 'images'), still: join(root, 'images', 'still'), metadata: join(root, 'metadata') };
  for (const d of Object.values(dirs)) await mkdir(d, { recursive: true });

  const plan = tokenPlan().filter((t) => !only || only.split(',').includes(t.id));
  console.log(`\n${CFG.name}: ${plan.length} tokens  (${preview ? 'PREVIEW' : 'FULL'}: video ${CFG.videoSize}px x${CFG.blur} blur, gif ${CFG.gifSize}px, still ${CFG.stillSize}px)\n`);
  const records = [];
  for (const tok of plan) {
    const sc = sceneVariant(tok.id, tok.v);
    const t0 = Date.now();
    const files = { gif: `${tok.tokenId}.gif`, mp4: `${tok.tokenId}.mp4`, still: `${tok.tokenId}.png` };

    await encodeMp4(sc, join(dirs.images, files.mp4));
    const gif = encodeGif(sc);
    await writeFile(join(dirs.images, files.gif), gif);
    const still = rasterize(renderSceneSVG(sc, { t: sc.still, size: CFG.stillSize, seed: CFG.seed + sc.variant * 101, cutIns: false, warp: false }), CFG.stillSize).png;
    await writeFile(join(dirs.still, files.still), still);

    files.gifSha = sha256(gif);
    files.stillSha = sha256(still);
    files.mp4Sha = sha256(await readFile(join(dirs.images, files.mp4)));
    const meta = metadataFor(tok, sc, files);
    const errs = validateTokenMetadata(meta);
    if (errs.length) throw new Error(`token ${tok.tokenId}: ${errs.join('; ')}`);
    await writeFile(join(dirs.metadata, `${tok.tokenId}.json`), JSON.stringify(meta, null, 2));

    const mp4Bytes = (await readFile(join(dirs.images, files.mp4))).length;
    records.push({ tok, sc, files, sizes: { gif: gif.length, mp4: mp4Bytes, still: still.length } });
    console.log(`  #${String(tok.tokenId).padStart(2)} ${sc.title.padEnd(26)} ed.${tok.v}  gif ${(gif.length / 1e6).toFixed(1)}MB  mp4 ${(mp4Bytes / 1e6).toFixed(1)}MB  still ${(still.length / 1e6).toFixed(1)}MB  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }

  if (only) return;   // partial builds do not rewrite collection-level files

  const entries = records.map((r) => ({ tokenId: r.tok.tokenId, dna: `scene=${r.sc.id}|edition=${r.tok.v}`, imageSha256: r.files.gifSha, mp4Sha256: r.files.mp4Sha }));
  const provenance = {
    collection: CFG.name, generator: 'naanime-nftgen/flare-resolve', generatedAt: new Date().toISOString(),
    tokenCount: entries.length, seed: CFG.seed, startingIndex: 0,
    concatenatedHash: sha256(Buffer.from(entries.map((e) => e.imageSha256).join(''), 'utf8')),
    algorithm: 'sha256(concat(sha256(image_i) for i in token order))', entries,
  };
  const contract = buildContractMetadata({
    collectionName: CFG.name, description: CFG.description,
    collectionImageUri: PLACEHOLDER + records[0].files.gif, bannerUri: `${PLACEHOLDER}still/${records[0].files.still}`,
    externalUrl: CFG.externalUrl, royaltyBps: CFG.royaltyBps, royaltyRecipient: CFG.royaltyRecipient,
  });
  const manifest = {
    collection: { name: CFG.name, symbol: CFG.symbol, description: CFG.description, externalUrl: CFG.externalUrl, royaltyBps: CFG.royaltyBps, royaltyRecipient: CFG.royaltyRecipient, maxSupply: entries.length },
    generation: { kind: 'scenes', scenes: SCENE_IDS, editionsPerScene: 2, videoSize: CFG.videoSize, gifSize: CFG.gifSize, stillSize: CFG.stillSize, preview },
    uris: { baseTokenURI: null, imagesCid: null, metadataCid: null, contractURI: null },
    provenanceHash: provenance.concatenatedHash,
    tokens: records.map((r) => ({ tokenId: r.tok.tokenId, scene: r.sc.title, edition: r.tok.v, fighter: r.sc.actors[0].name, sizes: r.sizes })),
  };
  await writeFile(join(root, 'provenance.json'), JSON.stringify(provenance, null, 2));
  await writeFile(join(root, 'collection.json'), JSON.stringify(contract, null, 2));
  await writeFile(join(root, 'manifest.json'), JSON.stringify(manifest, null, 2));
  const total = records.reduce((a, r) => a + r.sizes.gif + r.sizes.mp4 + r.sizes.still, 0);
  console.log(`\n  ${records.length} tokens -> ${root}  (${(total / 1e6).toFixed(0)} MB total)\n  provenance ${provenance.concatenatedHash}\n`);
}

main().catch((e) => { console.error(e); process.exit(1); });
