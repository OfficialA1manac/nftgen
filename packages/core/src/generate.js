// The generation pipeline.
//
//   resolve cast -> roll tokens -> score rarity -> render art -> write metadata
//   -> write collection artefacts
//
// Image URIs are written with a placeholder CID by default. Pinning is a
// separate step because the metadata cannot reference the image CID until the
// images have actually been uploaded; `relinkMetadata` closes that loop.

import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { resolveCast } from './traits/characters.js';
import { licensedInCast } from './traits/licensed.js';
import { openRegistry, DuplicateTokenError } from './registry/index.js';
import { rollCollection } from './traits/roll.js';
import { scoreCollection } from './traits/rarity.js';
import { createRenderPool, poolSize } from './render/pool.js';
import { buildTokenMetadata, validateTokenMetadata } from './metadata/token.js';
import {
  buildContractMetadata, buildProvenance, buildRarityReport, buildManifest, sha256,
} from './metadata/collection.js';

export const PLACEHOLDER_CID = 'REPLACE_WITH_IMAGE_CID';

export const DEFAULTS = {
  count: 10,
  characters: '',
  animated: false,          // true | false | 'mixed'
  animatedRatio: 0.5,       // only used when animated === 'mixed'
  seed: 'naanime-1',
  collectionName: 'NaAnime',
  symbol: 'NAA',
  description: 'NaAnime - a generative anime collection native to the Flare networks.',
  externalUrl: '',
  royaltyBps: 500,
  royaltyRecipient: '',
  imageSize: 1024,
  animationSize: 512,
  formats: { gif: true, apng: false, svg: false },
  imageBaseUri: `ipfs://${PLACEHOLDER_CID}/`,
  metadataSuffix: '.json',
  outDir: 'output',
  extraFields: {},
  extraAttributes: [],
  locked: {},
  generation: 1,
  allowLicensed: false,  // refuse trademarked character names unless explicitly overridden
  registry: true,        // record tokens in data/naanime.db and enforce global 1-of-1 uniqueness
  registryPath: undefined,
  quality: 'standard',   // label only: standard | max
  concurrency: 0,        // 0 = one worker per core, minus one
};

export function slugifyName(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'collection';
}

/** Run `fn` over `items` with at most `limit` in flight, preserving order. */
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    for (;;) {
      const i = cursor++;
      if (i >= items.length) return;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(runners);
  return out;
}

/**
 * Workers receive tokens by structured clone, so strip anything that is not
 * plain data (nothing currently is, but this keeps the boundary explicit).
 */
function serialiseToken(token) {
  return {
    index: token.index,
    animated: token.animated,
    dna: token.dna,
    dnaHash: token.dnaHash,
    traits: token.traits,
    character: token.character,
  };
}

/**
 * Generate a full collection.
 *
 * @param {object} userConfig
 * @param {(e:object)=>void} [onProgress] receives {phase, done, total, message}
 */
export async function generateCollection(userConfig = {}, onProgress = () => {}) {
  const config = { ...DEFAULTS, ...userConfig, formats: { ...DEFAULTS.formats, ...(userConfig.formats ?? {}) } };
  const slug = slugifyName(config.collectionName);
  const root = join(config.outDir, slug);

  const dirs = {
    root,
    images: join(root, 'images'),
    still: join(root, 'images', 'still'),   // inside images/ so one pinned CID covers image, animation and still
    metadata: join(root, 'metadata'),
  };
  for (const d of Object.values(dirs)) await mkdir(d, { recursive: true });

  onProgress({ phase: 'traits', done: 0, total: config.count, message: 'Resolving cast' });

  const flagged = licensedInCast(config.characters);
  if (flagged.length && !config.allowLicensed) {
    throw new Error(
      'Refusing to generate: licensed character name(s) in cast - ' +
      flagged.map((f) => `"${f.name}" (try "${f.suggestion}")`).join(', ') +
      '. Use original homage names, or set allowLicensed: true / --allow-licensed to override.',
    );
  }

  const cast = resolveCast(config.characters);
  if (!cast.length) throw new Error('No characters resolved - supply at least one name.');

  const registry = config.registry ? openRegistry(config.registryPath) : null;
  const exclude = registry ? registry.knownDnaHashes() : null;

  const tokens = rollCollection({
    cast,
    count: config.count,
    seedBase: config.seed,
    animated: config.animated,
    animatedRatio: config.animatedRatio,
    locked: config.locked,
    exclude,
  });
  scoreCollection(tokens);

  onProgress({ phase: 'traits', done: config.count, total: config.count, message: 'Traits rolled' });

  const warnings = [];
  const base = config.imageBaseUri.endsWith('/') ? config.imageBaseUri : config.imageBaseUri + '/';

  // Rasterising is a blocking native call, so rendering runs on a worker pool.
  // Results come back out of order; everything downstream is indexed by token
  // position so the provenance hash chain stays deterministic regardless.
  const pool = createRenderPool(poolSize(config.concurrency));
  let completed = 0;

  const records = await mapLimit(tokens, pool.size * 2, async (token, i) => {
    const tokenId = i + 1;
    const res = await pool.run({
      token: serialiseToken(token),
      imageSize: config.imageSize,
      animationSize: config.animationSize,
      formats: config.formats,
    });

    const imageBuf = Buffer.from(res.image);
    const imageName = `${tokenId}.${res.ext}`;
    const writes = [writeFile(join(dirs.images, imageName), imageBuf)];

    let stillName = null;
    if (res.still) {
      stillName = `${tokenId}.png`;
      writes.push(writeFile(join(dirs.still, stillName), Buffer.from(res.still)));
    }
    if (res.apng) writes.push(writeFile(join(dirs.images, `${tokenId}.apng.png`), Buffer.from(res.apng)));
    if (res.svg) writes.push(writeFile(join(dirs.images, `${tokenId}.svg`), res.svg));

    const { metadata, rejectedFields } = buildTokenMetadata(token, {
      tokenId,
      collectionName: config.collectionName,
      symbol: config.symbol,
      externalUrl: config.externalUrl,
      imageUri: base + imageName,
      animationUri: token.animated ? base + imageName : undefined,
      stillUri: stillName ? `${base}still/${stillName}` : undefined,
      extraFields: config.extraFields,
      extraAttributes: config.extraAttributes,
      generation: config.generation,
      quality: config.quality,
      imageSha256: sha256(imageBuf),
      imageSize: config.imageSize,
      animationSize: config.animationSize,
      count: config.count,
    });

    if (rejectedFields.length) {
      warnings.push(`Token ${tokenId}: ignored reserved metadata field(s) ${rejectedFields.join(', ')}`);
    }
    const errors = validateTokenMetadata(metadata);
    if (errors.length) warnings.push(`Token ${tokenId} metadata: ${errors.join('; ')}`);

    writes.push(writeFile(
      join(dirs.metadata, `${tokenId}${config.metadataSuffix}`),
      JSON.stringify(metadata, null, 2),
    ));
    await Promise.all(writes);

    completed++;
    onProgress({
      phase: 'render',
      done: completed,
      total: tokens.length,
      message: `${token.character.name} #${tokenId}${token.animated ? ' (animated)' : ''}`,
      tokenId,
      animated: token.animated,
      rarityTier: token.rarityTier,
    });

    return {
      hash: sha256(imageBuf),
      file: { tokenId, image: imageName, animation: token.animated ? imageName : null, still: stillName },
    };
  });

  await pool.destroy();

  const imageHashes = records.map((r) => r.hash);
  const files = records.map((r) => r.file);

  onProgress({ phase: 'collection', done: 0, total: 4, message: 'Writing collection artefacts' });

  const provenance = buildProvenance({ tokens, imageHashes, seedBase: config.seed, config });
  const rarity = buildRarityReport(tokens);
  const contractMeta = buildContractMetadata({
    collectionName: config.collectionName,
    description: config.description,
    collectionImageUri: base + files[0].image,
    bannerUri: base + files[0].image,
    externalUrl: config.externalUrl,
    royaltyBps: config.royaltyBps,
    royaltyRecipient: config.royaltyRecipient,
  });
  const manifest = buildManifest({
    config,
    tokens,
    provenance,
    uris: { baseTokenURI: null, imagesCid: null, metadataCid: null, contractURI: null },
  });

  await writeFile(join(root, 'provenance.json'), JSON.stringify(provenance, null, 2));
  await writeFile(join(root, 'rarity.json'), JSON.stringify(rarity, null, 2));
  await writeFile(join(root, 'collection.json'), JSON.stringify(contractMeta, null, 2));
  await writeFile(join(root, 'manifest.json'), JSON.stringify(manifest, null, 2));
  await writeFile(join(root, 'config.json'), JSON.stringify(config, null, 2));

  if (registry) {
    onProgress({ phase: 'collection', done: 3, total: 4, message: 'Recording in registry' });
    // A regenerate of the same slug replaces its (unminted) rows.
    if (registry.getCollection(slug)) registry.forgetCollection(slug);
    registry.recordCollection({
      slug, name: config.collectionName, symbol: config.symbol, seed: config.seed,
      cast: cast.map((ch) => ch.name), count: config.count, animated: config.animated,
      quality: config.quality, provenanceHash: provenance.concatenatedHash ?? provenance.provenanceHash, dir: root,
    });
    try {
      registry.recordTokens(slug, tokens.map((token, i) => ({
        tokenId: i + 1,
        name: `${config.collectionName} #${i + 1} - ${token.character.name}`,
        characterId: token.character.id,
        characterName: token.character.name,
        element: token.character.element,
        dna: token.dna,
        dnaHash: token.dnaHash,
        imageSha256: imageHashes[i],
        animated: token.animated,
        rarityTier: token.rarityTier,
        rarityRank: token.rarityRank,
        rarityScore: token.rarityScore,
        imageFile: files[i].image,
        metadataFile: `${i + 1}${config.metadataSuffix}`,
      })));
    } catch (err) {
      if (err instanceof DuplicateTokenError) {
        throw new Error(`${err.message}. Change the seed ("${config.seed}") and regenerate - every NaAnime token must be a global 1-of-1.`);
      }
      throw err;
    }
  }

  // A registry opened on an explicit path belongs to this run; the shared
  // default stays open for the life of the process.
  if (registry && config.registryPath) registry.close();

  onProgress({ phase: 'done', done: tokens.length, total: tokens.length, message: 'Complete' });

  return {
    slug,
    dir: root,
    dirs,
    config,
    tokens,
    files,
    provenance,
    rarity,
    manifest,
    warnings,
    summary: {
      count: tokens.length,
      animated: tokens.filter((t) => t.animated).length,
      static: tokens.filter((t) => !t.animated).length,
      characters: [...new Set(tokens.map((t) => t.character.name))],
      provenanceHash: provenance.concatenatedHash,
    },
  };
}

/**
 * Replace the asset base of a URI. Understands ipfs://<cid>/, gateway
 * /ipfs/<cid>/, the placeholder, and - via `prevBase` - any previous absolute
 * base recorded in the manifest (vault or https), so relinking is repeatable.
 */
export function swapAny(uri, newBase, prevBase = null) {
  if (typeof uri !== 'string') return uri;
  if (prevBase && uri.startsWith(prevBase)) return newBase + uri.slice(prevBase.length);
  return uri.replace(/^(ipfs:\/\/|https?:\/\/[^/]+\/ipfs\/)[^/]+\//, newBase);
}

/**
 * Rewrite every metadata file to point at a real CID.
 * Run after the images directory has been pinned.
 *
 * @param {string} collectionDir  the directory generateCollection returned
 * @param {object} opts { imagesCid, gateway }
 */
export async function relinkMetadata(collectionDir, { imagesCid, gateway = 'ipfs://', base } = {}) {
  const metaDir = join(collectionDir, 'metadata');
  const names = (await readdir(metaDir)).filter((f) => f.endsWith('.json'));
  // `base` is any absolute prefix (vault/https); otherwise ipfs://<cid>/.
  let newBase = base ?? (imagesCid ? `${gateway}${imagesCid}/` : null);
  if (!newBase) throw new Error('imagesCid or base is required');
  if (!newBase.endsWith('/')) newBase += '/';
  let changed = 0;

  const manifestPath = join(collectionDir, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const prevBase = manifest.uris?.imagesBase ?? null;

  for (const name of names) {
    const p = join(metaDir, name);
    const meta = JSON.parse(await readFile(p, 'utf8'));
    const swap = (uri) => swapAny(uri, newBase, prevBase);

    meta.image = swap(meta.image);
    if (meta.animation_url) meta.animation_url = swap(meta.animation_url);
    if (meta.still_image) meta.still_image = swap(meta.still_image);

    await writeFile(p, JSON.stringify(meta, null, 2));
    changed++;
  }

  // Contract-level metadata points at the same assets, and a copy goes inside
  // metadata/ so the pinned metadata CID also serves <cid>/collection.json.
  const collectionPath = join(collectionDir, 'collection.json');
  try {
    const cm = JSON.parse(await readFile(collectionPath, 'utf8'));
    if (cm.image) cm.image = swapAny(cm.image, newBase, prevBase);
    if (cm.banner_image_url) cm.banner_image_url = swapAny(cm.banner_image_url, newBase, prevBase);
    const text = JSON.stringify(cm, null, 2);
    await writeFile(collectionPath, text);
    await writeFile(join(metaDir, 'collection.json'), text);
  } catch { /* no collection.json - nothing to relink */ }

  manifest.uris.imagesCid = imagesCid ?? manifest.uris.imagesCid ?? null;
  manifest.uris.imagesBase = newBase;
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2));

  return { changed, base: newBase };
}

/** Record the metadata CID and derived baseTokenURI in the manifest. */
export async function recordMetadataCid(collectionDir, { metadataCid, gateway = 'ipfs://', base } = {}) {
  const manifestPath = join(collectionDir, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  let b = base ?? `${gateway}${metadataCid}/`;
  if (!b.endsWith('/')) b += '/';
  manifest.uris.metadataCid = metadataCid ?? manifest.uris.metadataCid ?? null;
  manifest.uris.baseTokenURI = b;
  manifest.uris.contractURI = `${b}collection.json`;
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
  return manifest.uris;
}
