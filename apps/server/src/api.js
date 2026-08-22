// HTTP API.
//
// Three groups of routes:
//   /api/traits...   read-only description of the generator's design space
//   /api/preview     render a single token without writing anything to disk
//   /api/jobs...     start and follow a real generation run
//   /api/chain...    deploy, mint and inspect on the Flare networks

import { readFile, readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  ROSTER, ELEMENTS, LAYERS, MOTION_LAYER, DEFAULTS,
  resolveCharacter, resolveCast, checkLicensed, rollCollection, renderSVG, rasterize,
  renderAnimatedGif, scoreCollection, pin, PINNERS, relinkMetadata, recordMetadataCid, openRegistry, openVault,
  setupGitHubPages, ghUser, ghAvailable,
} from '@naanime/core';
import {
  NETWORKS, TARGET_NETWORKS, getNetwork, deploy, verify, airdrop, airdropBatch,
  parseRecipients, status as chainStatus, setBaseURI, setContractURI, freezeMetadata,
  setSale, loadDeployment, getSigner, formatNative,
  fundingTable, ship, loadShipState,
} from '@naanime/chain';
import { json, fail, send, readJson, openStream, serveStatic } from './http.js';
import { createJob, createTaskJob, getJob, listJobs, publicView, subscribe } from './jobs.js';

const OUTPUT_ROOT = resolve(process.cwd(), 'output');

/** Guard rails on user-supplied numbers, so one typo cannot wedge the box. */
const LIMITS = {
  count: { min: 1, max: 10_000 },
  imageSize: { min: 128, max: 2048 },
  animationSize: { min: 64, max: 1024 },
  previewSize: { min: 128, max: 1024 },
  royaltyBps: { min: 0, max: 1000 },
};

function clamp(value, { min, max }, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/**
 * Normalise a config posted by the browser.
 * Anything unrecognised is dropped rather than passed through: the generator's
 * config is also its provenance record, so it should hold only known fields.
 */
export function normaliseConfig(body = {}) {
  const errors = [];

  const count = clamp(body.count, LIMITS.count, null);
  if (count === null) errors.push(`count must be ${LIMITS.count.min}-${LIMITS.count.max}`);

  const animated = ['true', 'false', 'mixed'].includes(String(body.animated))
    ? (body.animated === 'mixed' ? 'mixed' : body.animated === 'true' || body.animated === true)
    : Boolean(body.animated);

  const characters = Array.isArray(body.characters)
    ? body.characters.map((c) => String(c).trim()).filter(Boolean).join(',')
    : String(body.characters ?? '').trim();

  const extraFields = {};
  for (const { key, value } of body.extraFields ?? []) {
    const k = String(key ?? '').trim();
    if (!k) continue;
    try {
      extraFields[k] = JSON.parse(String(value));
    } catch {
      extraFields[k] = String(value);
    }
  }

  const extraAttributes = [];
  for (const attr of body.extraAttributes ?? []) {
    const trait_type = String(attr.trait_type ?? attr.key ?? '').trim();
    const value = attr.value ?? '';
    if (!trait_type || value === '') continue;
    const entry = { trait_type, value: Number.isFinite(Number(value)) && String(value).trim() !== '' ? Number(value) : String(value) };
    if (attr.display_type) entry.display_type = String(attr.display_type);
    extraAttributes.push(entry);
  }

  const royaltyBps = clamp(body.royaltyBps ?? DEFAULTS.royaltyBps, LIMITS.royaltyBps, DEFAULTS.royaltyBps);

  const config = {
    count: count ?? DEFAULTS.count,
    characters,
    animated,
    animatedRatio: Math.min(1, Math.max(0, Number(body.animatedRatio ?? DEFAULTS.animatedRatio))),
    seed: String(body.seed ?? DEFAULTS.seed).trim() || DEFAULTS.seed,
    collectionName: String(body.collectionName ?? DEFAULTS.collectionName).trim() || DEFAULTS.collectionName,
    symbol: String(body.symbol ?? DEFAULTS.symbol).trim() || DEFAULTS.symbol,
    description: String(body.description ?? DEFAULTS.description),
    externalUrl: String(body.externalUrl ?? ''),
    royaltyBps,
    royaltyRecipient: String(body.royaltyRecipient ?? '').trim(),
    imageSize: clamp(body.imageSize, LIMITS.imageSize, DEFAULTS.imageSize),
    animationSize: clamp(body.animationSize, LIMITS.animationSize, DEFAULTS.animationSize),
    formats: {
      gif: true,
      apng: Boolean(body.formats?.apng),
      svg: Boolean(body.formats?.svg),
    },
    extraFields,
    extraAttributes,
    generation: Number(body.generation ?? 1) || 1,
    concurrency: Number(body.concurrency ?? 0) || 0,
    allowLicensed: body.allowLicensed === true || body.allowLicensed === 'true',
    quality: body.quality === 'max' ? 'max' : 'standard',
    outDir: 'output',
  };

  if (config.royaltyRecipient && !/^0x[0-9a-fA-F]{40}$/.test(config.royaltyRecipient)) {
    errors.push('royaltyRecipient must be a 0x address');
  }

  return { config, errors };
}

/** Roll one token for preview, without touching the disk. */
function previewToken(body) {
  const name = String(body.character ?? '').trim();
  const character = name ? resolveCharacter(name) : ROSTER[0];
  const animated = body.animated === true || body.animated === 'true' || body.animated === 'mixed';
  const [token] = rollCollection({
    cast: [character],
    count: 1,
    seedBase: String(body.seed ?? 'preview'),
    animated,
    locked: body.locked ?? {},
  });
  scoreCollection([token]);
  return token;
}

export function mountApi(router) {
  // ------------------------------------------------------------- design space

  router.get('/api/traits', (req, res) => {
    json(res, {
      roster: ROSTER.map((c) => ({
        id: c.id, name: c.name, title: c.title, element: c.element,
      })),
      elements: ELEMENTS,
      layers: LAYERS.map((l) => ({
        id: l.id,
        name: l.name,
        options: l.options.map((o) => ({ id: o.id, name: o.name, weight: o.weight, tier: o.tier })),
      })),
      motion: {
        id: MOTION_LAYER.id,
        name: MOTION_LAYER.name,
        options: MOTION_LAYER.options.map((o) => ({ id: o.id, name: o.name })),
      },
      defaults: DEFAULTS,
      networks: TARGET_NETWORKS.map((k) => ({
        key: k, name: NETWORKS[k].name, chainId: NETWORKS[k].chainId,
        symbol: NETWORKS[k].currency.symbol, testnet: NETWORKS[k].testnet,
        faucet: NETWORKS[k].faucet, explorer: NETWORKS[k].explorer,
      })),
      pinners: PINNERS,
    });
  });

  /** Resolve free-text character names to what the generator will actually draw. */
  router.post('/api/cast', async (req, res) => {
    const body = await readJson(req);
    const cast = resolveCast(Array.isArray(body.characters) ? body.characters.join(',') : String(body.characters ?? ''));
    json(res, {
      cast: cast.map((c) => {
        const lic = checkLicensed(c.input ?? c.name);
        return {
          id: c.id, name: c.name, title: c.title, element: c.element, derived: c.source === 'derived',
          licensed: lic.licensed, suggestion: lic.suggestion,
        };
      }),
    });
  });

  // ------------------------------------------------------------------ preview

  router.post('/api/preview', async (req, res) => {
    const body = await readJson(req);
    const token = previewToken(body);
    const size = clamp(body.size, LIMITS.previewSize, 512);
    const svg = renderSVG(token, { t: Number(body.t ?? 0), size });

    json(res, {
      svg,
      token: {
        character: token.character,
        animated: token.animated,
        dnaHash: token.dnaHash,
        rarityScore: token.rarityScore,
        rarityTier: token.rarityTier,
        traits: Object.fromEntries(
          Object.entries(token.traits).map(([layer, option]) => [layer, { id: option.id, name: option.name, tier: option.tier }]),
        ),
      },
    });
  });

  /** An animated preview, encoded as a GIF the browser can show directly. */
  router.post('/api/preview.gif', async (req, res) => {
    const body = await readJson(req);
    const token = previewToken({ ...body, animated: true });
    const size = clamp(body.size, LIMITS.previewSize, 384);
    const { gif } = renderAnimatedGif(token, { size });
    send(res, gif, 'image/gif');
  });

  router.post('/api/preview.png', async (req, res) => {
    const body = await readJson(req);
    const token = previewToken(body);
    const size = clamp(body.size, LIMITS.previewSize, 512);
    send(res, Buffer.from(rasterize(renderSVG(token, { t: Number(body.t ?? 0), size }), size).png), 'image/png');
  });

  // --------------------------------------------------------------------- jobs

  router.post('/api/jobs', async (req, res) => {
    const body = await readJson(req);
    const { config, errors } = normaliseConfig(body);
    if (errors.length) return fail(res, 400, errors.join('; '));

    const job = createJob(config);
    json(res, { id: job.id, config: job.config }, 202);
  });

  router.get('/api/jobs', (req, res) => json(res, { jobs: listJobs() }));

  router.get('/api/jobs/:id', (req, res, params) => {
    const job = getJob(params.id);
    if (!job) return fail(res, 404, `No job ${params.id}`);
    json(res, publicView(job));
  });

  /** Live progress. Replays current state first so a late subscriber is not blind. */
  router.get('/api/jobs/:id/events', (req, res, params) => {
    const job = getJob(params.id);
    if (!job) return fail(res, 404, `No job ${params.id}`);

    const stream = openStream(req, res);
    stream.push({ type: 'state', ...publicView(job) });

    if (job.state !== 'running') {
      stream.push(job.state === 'done'
        ? { type: 'done', result: job.result }
        : { type: 'error', error: job.error });
      return stream.close();
    }

    const unsubscribe = subscribe(job, (event) => {
      if (event.type === 'close') return stream.close();
      stream.push(event);
    });
    req.on('close', unsubscribe);
  });

  // -------------------------------------------------------------- collections

  router.get('/api/collections', async (req, res) => {
    let entries = [];
    try {
      entries = await readdir(OUTPUT_ROOT, { withFileTypes: true });
    } catch {
      return json(res, { collections: [] });
    }

    const collections = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      try {
        const manifest = JSON.parse(await readFile(join(OUTPUT_ROOT, entry.name, 'manifest.json'), 'utf8'));
        const info = await stat(join(OUTPUT_ROOT, entry.name));
        collections.push({
          slug: entry.name,
          name: manifest.collection.name,
          symbol: manifest.collection.symbol,
          supply: manifest.collection.maxSupply,
          animated: manifest.generation.animatedCount,
          provenanceHash: manifest.provenanceHash,
          uris: manifest.uris,
          deployments: manifest.deployments ?? {},
          modified: info.mtimeMs,
        });
      } catch { /* not a finished collection */ }
    }
    collections.sort((a, b) => b.modified - a.modified);
    json(res, { collections });
  });

  router.get('/api/collections/:slug', async (req, res, params) => {
    try {
      const dir = join(OUTPUT_ROOT, params.slug);
      const [manifest, rarity] = await Promise.all([
        readFile(join(dir, 'manifest.json'), 'utf8').then(JSON.parse),
        readFile(join(dir, 'rarity.json'), 'utf8').then(JSON.parse).catch(() => null),
      ]);
      json(res, { slug: params.slug, dir, manifest, rarity });
    } catch {
      fail(res, 404, `No collection "${params.slug}"`);
    }
  });

  router.get('/api/collections/:slug/token/:id', async (req, res, params) => {
    try {
      const file = join(OUTPUT_ROOT, params.slug, 'metadata', `${Number(params.id)}.json`);
      json(res, JSON.parse(await readFile(file, 'utf8')));
    } catch {
      fail(res, 404, `No token ${params.id} in ${params.slug}`);
    }
  });

  /** Serve generated art straight out of output/. */
  router.get('/api/files/:slug/*', async (req, res, params) => {
    const root = join(OUTPUT_ROOT, params.slug);
    const served = await serveStatic(res, root, params.rest, { cache: 'public, max-age=60' });
    if (!served) fail(res, 404, `No file ${params.rest}`);
  });

  // ---------------------------------------------------------------- pinning

  router.post('/api/pin', async (req, res) => {
    const body = await readJson(req);
    const slug = String(body.slug ?? '');
    const dir = join(OUTPUT_ROOT, slug);
    const provider = PINNERS.includes(body.provider) ? body.provider : 'none';

    const opts = {
      provider,
      token: body.token || process.env.PINATA_JWT,
      apiUrl: body.apiUrl || process.env.KUBO_API,
      gateway: body.gateway,
    };

    opts.publicUrl = body.publicUrl || process.env.VAULT_PUBLIC_URL;

    const images = await pin(join(dir, 'images'), { ...opts, name: `${slug}-images` });
    if (images.cid) await relinkMetadata(dir, { imagesCid: images.cid, base: images.provider === 'vault' ? images.uri : undefined });

    const metadata = await pin(join(dir, 'metadata'), { ...opts, name: `${slug}-metadata` });
    let uris = null;
    if (metadata.cid) uris = await recordMetadataCid(dir, { metadataCid: metadata.cid, base: metadata.provider === 'vault' ? metadata.uri : undefined });

    json(res, { images, metadata, uris });
  });

  // ------------------------------------------------------------------- chain

  router.get('/api/chain/wallet', async (req, res) => {
    const network = String(req.query?.network ?? 'coston2');
    try {
      const signer = await getSigner(network);
      const balance = await signer.provider.getBalance(signer.address);
      json(res, {
        network,
        address: signer.address,
        balance: formatNative(network, balance),
        wei: balance.toString(),
        funded: balance > 0n,
        faucet: getNetwork(network).faucet,
      });
    } catch (err) {
      json(res, { network, error: err.message, address: null, funded: false });
    }
  });

  router.get('/api/chain/status', async (req, res) => {
    const network = String(req.query?.network ?? 'coston2');
    try {
      json(res, await chainStatus(network));
    } catch (err) {
      fail(res, 404, err.message);
    }
  });

  // -------------------------------------------------------------------- vault
  // Free content-addressed gateway: /sets/<setId>/<path> and /objects/<sha256>.<ext>.
  // Immutable by construction, so the cache header can be aggressive.

  const immutable = { cache: 'public, max-age=31536000, immutable' };

  router.get('/sets/:set/*', async (req, res, params) => {
    const vault = await openVault();
    const hit = await vault.readSetFile(params.set, params.rest ?? '');
    if (!hit) return fail(res, 404, 'not in vault');
    send(res, hit.buffer, hit.mime, immutable);
  });

  router.get('/objects/:hash', async (req, res, params) => {
    const vault = await openVault();
    const hit = await vault.readObject(params.hash);
    if (!hit) return fail(res, 404, 'not in vault');
    send(res, hit.buffer, hit.mime, immutable);
  });

  router.get('/api/vault', async (req, res) => {
    const vault = await openVault();
    json(res, { dir: vault.dir, publicUrl: vault.publicUrl || null, sets: vault.index.sets, objects: Object.keys(vault.index.objects).length });
  });

  router.get('/api/vault/hosting', async (req, res) => {
    const vault = await openVault();
    json(res, {
      publicUrl: process.env.VAULT_PUBLIC_URL || vault.publicUrl || null,
      remote: process.env.VAULT_GIT_REMOTE || null,
      gh: ghAvailable() ? ghUser() : null,
      ghInstalled: ghAvailable(),
    });
  });

  router.post('/api/vault/setup', async (req, res) => {
    const body = await readJson(req);
    try {
      const vault = await openVault();
      const r = await setupGitHubPages(vault, { name: body.repo || undefined });
      json(res, r);
    } catch (err) {
      fail(res, 400, err.message);
    }
  });

  router.post('/api/vault/export', async (req, res) => {
    const vault = await openVault();
    json(res, await vault.exportSite());
  });

  router.get('/api/vault/verify', async (req, res) => {
    json(res, await (await openVault()).verify());
  });

  // ----------------------------------------------------------------- registry

  router.get('/api/registry/stats', async (req, res) => {
    json(res, openRegistry().stats());
  });

  router.get('/api/registry/tokens', async (req, res) => {
    const q = req.query ?? {};
    json(res, {
      tokens: openRegistry().listTokens({
        collectionSlug: q.collection || undefined,
        network: q.network || undefined,
        limit: Math.min(5000, Number(q.limit) || 1000),
        offset: Number(q.offset) || 0,
      }),
    });
  });

  router.get('/api/registry/collections', async (req, res) => {
    json(res, { collections: openRegistry().listCollections() });
  });

  router.get('/api/registry/deployments', async (req, res) => {
    json(res, { deployments: openRegistry().listDeployments() });
  });

  router.get('/api/registry/events', async (req, res) => {
    json(res, { events: openRegistry().recentEvents(Number(req.query?.limit) || 100) });
  });

  router.get('/api/registry/export.json', async (req, res) => {
    json(res, openRegistry().exportJson());
  });

  router.get('/api/registry/export.csv', async (req, res) => {
    send(res, Buffer.from(openRegistry().exportCsv(), 'utf8'), 'text/csv; charset=utf-8');
  });

  router.get('/api/chain/deployments', async (req, res) => {
    const out = {};
    for (const key of TARGET_NETWORKS) {
      try {
        out[key] = await loadDeployment(key);
      } catch {
        out[key] = null;
      }
    }
    json(res, { deployments: out });
  });

  router.post('/api/chain/deploy', async (req, res) => {
    const body = await readJson(req);
    try {
      const record = await deploy({
        network: body.network,
        collectionDir: body.slug ? join(OUTPUT_ROOT, body.slug) : undefined,
        overrides: body.overrides ?? {},
        dryRun: Boolean(body.dryRun),
      });
      json(res, record);
    } catch (err) {
      fail(res, 400, err.message);
    }
  });

  router.post('/api/chain/verify', async (req, res) => {
    const body = await readJson(req);
    try {
      json(res, await verify({ network: body.network, address: body.address }));
    } catch (err) {
      fail(res, 400, err.message);
    }
  });

  router.post('/api/chain/mint', async (req, res) => {
    const body = await readJson(req);
    try {
      const result = body.recipients
        ? await airdropBatch(body.network, {
            rows: parseRecipients(String(body.recipients)),
            address: body.address,
            batchSize: Number(body.batchSize) || undefined,
          })
        : await airdrop(body.network, {
            to: body.to,
            quantity: body.quantity ? Number(body.quantity) : undefined,
            address: body.address,
            batchSize: Number(body.batchSize) || undefined,
          });
      json(res, { minted: result.minted, totalSupply: result.totalSupply });
    } catch (err) {
      fail(res, 400, err.message);
    }
  });

  router.post('/api/chain/base-uri', async (req, res) => {
    const body = await readJson(req);
    try {
      const uri = await setBaseURI(body.network, { baseURI: body.baseURI, suffix: body.suffix });
      const contractUri = body.contractURI
        ? await setContractURI(body.network, { contractURI: body.contractURI })
        : null;
      json(res, { uri, contractUri });
    } catch (err) {
      fail(res, 400, err.message);
    }
  });

  /** Funding picture for all target networks: balance vs. what the pipeline needs. */
  router.get('/api/chain/funding', async (req, res) => {
    try {
      const tokens = Number(req.query?.tokens) || 2;
      json(res, await fundingTable({ tokens, freeze: true }));
    } catch (err) {
      fail(res, 400, err.message);
    }
  });

  /** Resumable ship state per network (what has already been done). */
  router.get('/api/chain/ship', async (req, res) => {
    const out = {};
    for (const key of TARGET_NETWORKS) out[key] = await loadShipState(key);
    json(res, out);
  });

  /**
   * Run the whole pipeline (pin -> deploy -> verify -> URIs -> mint -> freeze)
   * for one or more networks as a background job; follow it on /api/jobs/:id/events.
   */
  router.post('/api/chain/ship', async (req, res) => {
    const body = await readJson(req);
    const networks = Array.isArray(body.networks) && body.networks.length ? body.networks : [body.network ?? 'coston2'];
    for (const n of networks) if (!TARGET_NETWORKS.includes(n)) return fail(res, 400, `Unknown network ${n}`);
    if (!/^0x[0-9a-fA-F]{40}$/.test(String(body.to ?? ''))) return fail(res, 400, 'to must be a 0x address');

    const config = {
      networks, to: body.to, dryRun: Boolean(body.dryRun),
      freeze: body.freeze, quantity: body.quantity ? Number(body.quantity) : undefined,
      pinner: body.pinner || undefined, skipVerify: Boolean(body.skipVerify),
      publicUrl: body.publicUrl || undefined, allowLocalUrls: Boolean(body.allowLocalUrls),
    };
    const job = createTaskJob('ship', config, async (onProgress) => {
      const results = [];
      for (const network of networks) {
        const freeze = config.freeze === true || (config.freeze !== false && getNetwork(network).testnet);
        results.push(await ship({
          network, to: config.to, dryRun: config.dryRun, freeze, quantity: config.quantity,
          pinner: config.pinner, skipVerify: config.skipVerify, collectionDir: body.collectionDir,
          publicUrl: config.publicUrl, allowLocalUrls: config.allowLocalUrls,
          onEvent: onProgress,
        }));
      }
      return results;
    });
    json(res, { id: job.id, config }, 202);
  });

  router.post('/api/chain/freeze', async (req, res) => {
    const body = await readJson(req);
    try {
      json(res, await freezeMetadata(body.network, { address: body.address }));
    } catch (err) {
      fail(res, 400, err.message);
    }
  });

  router.post('/api/chain/sale', async (req, res) => {
    const body = await readJson(req);
    try {
      json(res, await setSale(body.network, {
        active: Boolean(body.active),
        price: body.price ?? '0',
        perWallet: Number(body.perWallet ?? 0),
      }));
    } catch (err) {
      fail(res, 400, err.message);
    }
  });
}
