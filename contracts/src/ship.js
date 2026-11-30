// Ship: the whole release pipeline for one network, resumable.
//
//   preflight -> pin images -> relink -> pin metadata -> deploy -> verify
//   -> set URIs -> airdrop -> (freeze) -> check tokenURI
//
// Every step records its result in contracts/deployments/<network>.ship.json,
// so a re-run after a failure (RPC hiccup, verification timeout, gas spike)
// picks up where it stopped instead of deploying a second contract.

import { ethers } from 'ethers';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { pin, relinkMetadata, recordMetadataCid, validateTokenMetadata, publicUriProblems, openVault, publishGit, verifyPublished, setupGitHubPages, ghUser } from '@naanime/core';
import { getNetwork, explorerAddressUrl, explorerTokenUrl } from './networks.js';
import { getSigner, formatNative } from './wallet.js';
import { deploy, findCollection, loadManifest, DEPLOYMENTS_DIR, connectDeployed } from './deploy.js';
import { verify } from './verify.js';
import { setBaseURI, setContractURI, freezeMetadata } from './admin.js';
import { airdrop } from './mint.js';
import { fundingFor } from './funding.js';
import { registry } from './ledger.js';

export const STEPS = ['hosting', 'preflight', 'pin-images', 'pin-metadata', 'publish', 'deploy', 'verify', 'uris', 'mint', 'freeze', 'check'];

const GATEWAYS = ['https://ipfs.io/ipfs/', 'https://gateway.pinata.cloud/ipfs/', 'https://cloudflare-ipfs.com/ipfs/'];

function statePath(network) { return join(DEPLOYMENTS_DIR, `${network}.ship.json`); }

export async function loadShipState(network) {
  try { return JSON.parse(await readFile(statePath(network), 'utf8')); } catch { return null; }
}

async function saveShipState(state) {
  await mkdir(DEPLOYMENTS_DIR, { recursive: true });
  state.updatedAt = new Date().toISOString();
  await writeFile(statePath(state.network), JSON.stringify(state, null, 2));
}

/** Fetch a token URI (ipfs:// via public gateways, or https directly), returning parsed JSON. */
/** Fetch an image/animation URI (http or ipfs) and report status + type. */
export async function fetchMedia(uri, { timeoutMs = 30_000 } = {}) {
  const urls = /^ipfs:\/\//.test(uri ?? '') ? GATEWAYS.map((g) => g + uri.replace(/^ipfs:\/\//, '')) : [uri];
  let last = { ok: false, error: 'no uri' };
  for (const u of urls) {
    try {
      const res = await fetch(u, { signal: AbortSignal.timeout(timeoutMs) });
      const buf = res.ok ? Buffer.from(await res.arrayBuffer()) : null;
      last = { ok: res.ok, status: res.status, type: res.headers.get('content-type'), bytes: buf?.length ?? 0, url: u };
      if (res.ok) return last;
    } catch (err) { last = { ok: false, error: err.message, url: u }; }
  }
  return last;
}

export async function fetchIpfsJson(uri, { timeoutMs = 20_000 } = {}) {
  if (/^https?:\/\//.test(uri)) {
    const res = await fetch(uri, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`${uri}: HTTP ${res.status}`);
    return { json: await res.json(), gateway: new URL(uri).origin };
  }
  const path = uri.replace(/^ipfs:\/\//, '');
  const errors = [];
  for (const gw of GATEWAYS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(gw + path, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { json: await res.json(), gateway: gw };
    } catch (err) {
      errors.push(`${gw}: ${err.message}`);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(`Could not fetch ${uri} via any gateway:\n  ${errors.join('\n  ')}`);
}

/**
 * Run (or resume) the pipeline for one network.
 *
 * @param {object} o
 * @param {string}  o.network
 * @param {string}  [o.collectionDir]   defaults to output/naanime-<network>
 * @param {string}  o.to                airdrop recipient
 * @param {number}  [o.quantity]        tokens to airdrop (default: all)
 * @param {boolean} [o.freeze]          freeze metadata at the end
 * @param {'pinata'|'kubo'|'none'} [o.pinner]
 * @param {boolean} [o.dryRun]          plan + estimates only, no tx, no pin
 * @param {boolean} [o.skipVerify]
 * @param {function} [o.onEvent]
 */
export async function ship(o = {}) {
  const net = getNetwork(o.network);
  const onEvent = o.onEvent ?? (() => {});
  const emit = (step, phase, data = {}) => onEvent({ step, phase, network: net.key, ...data });

  const collectionDir = await findCollection(o.collectionDir ?? defaultCollectionDir(net.key));
  const slug = basename(collectionDir);
  const manifest = await loadManifest(collectionDir);

  let state = (await loadShipState(net.key)) ?? { network: net.key, chainId: net.chainId, collectionDir, slug, steps: {} };
  if (state.collectionDir !== collectionDir && state.steps.deploy?.address) {
    throw new Error(
      `${net.name} already shipped collection ${state.slug} to ${state.steps.deploy.address}. ` +
      `Delete ${statePath(net.key)} to start over with ${slug}.`,
    );
  }
  state.collectionDir = collectionDir;
  state.slug = slug;
  state.recipient = o.to;
  const done = (step) => Boolean(state.steps[step]?.ok);
  const mark = async (step, data) => { state.steps[step] = { ok: true, at: new Date().toISOString(), ...data }; await saveShipState(state); };

  // Default hosting is the free, original vault. IPFS providers stay optional.
  const pinner = o.pinner ?? process.env.PINNER ?? 'vault';
  let publicUrl = (o.publicUrl ?? process.env.VAULT_PUBLIC_URL ?? '').replace(/\/+$/, '');

  // No public URL yet but a logged-in gh: create the free GitHub Pages host
  // now so the URIs that go on-chain are the real ones. Skipped on dry runs.
  if (pinner === 'vault' && !publicUrl && !o.allowLocalUrls && !o.dryRun && ghUser()) {
    emit('hosting', 'start', { provider: 'github-pages' });
    const vault = await openVault();
    const setup = await setupGitHubPages(vault, { onEvent: (e) => emit('hosting', e.phase, e) });
    publicUrl = setup.publicUrl;
  }
  const pinOpts = { provider: pinner, token: process.env.PINATA_JWT, apiUrl: process.env.KUBO_API, publicUrl };

  // ------------------------------------------------------------ preflight
  emit('preflight', 'start');
  if (!ethers.isAddress(o.to ?? '')) throw new Error(`Recipient is not an address: ${o.to}`);
  const total = Number(manifest.collection?.maxSupply ?? manifest.tokens?.length ?? 0);
  const quantity = Number(o.quantity ?? total);
  if (!total) throw new Error(`Manifest for ${slug} has no tokens.`);
  if (quantity < 1 || quantity > total) throw new Error(`quantity must be 1-${total}`);

  const signer = await getSigner(net.key);
  const funding = await fundingFor(net.key, { tokens: quantity, freeze: Boolean(o.freeze), address: signer.address });

  let pinProblem = null;
  if (pinner === 'vault' && !publicUrl && !o.allowLocalUrls) {
    pinProblem = 'VAULT_PUBLIC_URL is not set, so token URIs would point at localhost. ' +
      'Run "gh auth login" once (free GitHub account) and ship will create + publish the hosting itself, ' +
      'or set VAULT_PUBLIC_URL / VAULT_GIT_REMOTE in .env for another static host.';
  } else if (pinner === 'pinata' && !process.env.PINATA_JWT) pinProblem = 'PINATA_JWT is not set.';
  else if (pinner === 'none' && !manifest.uris?.metadataCid) pinProblem = 'pinner=none but the collection has no metadata CID/base yet.';

  const plan = {
    network: net.key, collection: slug, tokens: total, airdrop: quantity, recipient: o.to,
    deployer: signer.address, pinner, freeze: Boolean(o.freeze),
    balance: funding.balanceText, needed: funding.recommendedText, funded: funding.funded,
    resume: Object.keys(state.steps).filter(done),
    ...(pinProblem ? { warning: pinProblem } : {}),
  };
  emit('preflight', 'plan', { plan });

  if (o.dryRun) {
    // Exercise the deploy estimate too so a bad constructor arg surfaces now.
    let estimate = null;
    try {
      const d = await deploy({ network: net.key, collectionDir, dryRun: true, overrides: o.overrides });
      estimate = { gas: d.gasLimit.toString(), cost: formatNative(net.key, d.cost) };
    } catch (err) {
      estimate = { error: err.message };
    }
    emit('preflight', 'dry-run', { plan, estimate });
    return { dryRun: true, plan, estimate, state };
  }

  if (pinProblem && !done('pin-metadata')) throw new Error(pinProblem);

  if (!funding.funded && !done('deploy')) {
    throw new Error(
      `${signer.address} holds ${funding.balanceText} on ${net.name}; needs about ${funding.recommendedText}.` +
      (net.faucet ? `\nFaucet: ${net.faucet}` : '\nSend funds to the deployer address, then re-run.'),
    );
  }
  await mark('preflight', { plan });

  // ------------------------------------------------------------ pin images
  if (!done('pin-images')) {
    emit('pin-images', 'start', { pinner });
    let imagesCid = manifest.uris?.imagesCid ?? null;
    let imagesBase = null;
    if (!imagesCid || pinner === 'vault') {
      if (pinner === 'none') throw new Error('Cannot pin images: no provider.');
      const r = await pin(join(collectionDir, 'images'), { ...pinOpts, name: `${slug}-images` });
      imagesCid = r.cid;
      if (r.provider === 'vault') imagesBase = r.uri;
      emit('pin-images', 'pinned', { cid: imagesCid, files: r.files, bytes: r.totalBytes, url: r.uri });
    }
    await relinkMetadata(collectionDir, { imagesCid, base: imagesBase ?? undefined });
    registry()?.setCollectionUris(slug, { imagesCid });
    await mark('pin-images', { cid: imagesCid, base: imagesBase });
  } else emit('pin-images', 'skip', { cid: state.steps['pin-images'].cid });

  // ---------------------------------------------------------- pin metadata
  if (!done('pin-metadata')) {
    emit('pin-metadata', 'start', { pinner });
    // Always (re)pin here: relinking in the previous step rewrote the files,
    // so any CID recorded by an earlier run no longer matches their content.
    if (pinner === 'none') throw new Error('Cannot pin metadata: no provider.');
    const r = await pin(join(collectionDir, 'metadata'), { ...pinOpts, name: `${slug}-metadata` });
    const metadataCid = r.cid;
    emit('pin-metadata', 'pinned', { cid: metadataCid, files: r.files, bytes: r.totalBytes, url: r.uri });
    const uris = await recordMetadataCid(collectionDir, { metadataCid, base: r.provider === 'vault' ? r.uri : undefined });
    registry()?.setCollectionUris(slug, { metadataCid, baseTokenURI: uris.baseTokenURI });
    if (r.provider === 'vault') {
      // The on-chain URI is only as good as what the public host serves: export
      // the static site now so a publish step can push exactly these bytes.
      const vault = await openVault(undefined, { publicUrl });
      const ex = await vault.exportSite();
      emit('pin-metadata', 'exported', { dir: ex.dir, sets: ex.sets });
    }
    await mark('pin-metadata', { cid: metadataCid, baseTokenURI: uris.baseTokenURI, provider: r.provider });
  } else emit('pin-metadata', 'skip', { cid: state.steps['pin-metadata'].cid });

  const baseTokenURI = state.steps['pin-metadata'].baseTokenURI;

  // Nothing goes on-chain while any token's image is unreachable by design
  // (localhost gateway, LAN address, unreplaced placeholder) - that is how a
  // token ends up blank in every wallet with no way to fix it after a freeze.
  if (!o.allowLocalUrls && !done('deploy')) {
    const metaDir = join(collectionDir, 'metadata');
    const problems = [];
    for (const f of readdirSync(metaDir).filter((x) => /^\d+\.json$/.test(x))) {
      const m = JSON.parse(await readFile(join(metaDir, f), 'utf8'));
      for (const p of publicUriProblems(m)) problems.push(`${f}: ${p}`);
    }
    if (problems.length) {
      throw new Error(`Metadata is not publicly loadable - refusing to deploy.\n  ${problems.slice(0, 8).join('\n  ')}` +
        (problems.length > 8 ? `\n  ...and ${problems.length - 8} more` : '') +
        '\nSet VAULT_PUBLIC_URL (or use PINNER=pinata) and re-run ship.');
    }
  }
  const contractURI = `${baseTokenURI}collection.json`;

  // --------------------------------------------------------------- publish
  // Vault only: push the static site (if a git remote is configured) and
  // prove the public URL serves the exact metadata bytes before spending gas.
  if (state.steps['pin-metadata'].provider === 'vault' && !done('publish')) {
    emit('publish', 'start', { baseTokenURI });
    const vault = await openVault(undefined, { publicUrl });
    let pushed = null;
    if (process.env.VAULT_GIT_REMOTE || o.vaultRemote) {
      pushed = await publishGit(vault, { remote: o.vaultRemote ?? process.env.VAULT_GIT_REMOTE });
      emit('publish', 'pushed', pushed);
    } else {
      emit('publish', 'manual', { site: vault.siteDir, hint: 'no VAULT_GIT_REMOTE - upload vault/site to your static host yourself' });
    }
    if (!o.allowLocalUrls) {
      const check = await verifyPublished(vault, state.steps['pin-metadata'].cid, '1.json');
      emit('publish', 'verified', check);
    }
    await mark('publish', { pushed, baseTokenURI });
  } else if (state.steps['pin-metadata'].provider === 'vault') emit('publish', 'skip', {});

  // ---------------------------------------------------------------- deploy
  if (!done('deploy')) {
    emit('deploy', 'start');
    const record = await deploy({
      network: net.key,
      collectionDir,
      overrides: { baseTokenURI, contractURI, ...(o.overrides ?? {}) },
      onEvent: (e) => emit('deploy', e.phase, e),
    });
    await mark('deploy', { address: record.address, txHash: record.txHash, explorer: record.explorer });
  } else emit('deploy', 'skip', { address: state.steps.deploy.address });
  const address = state.steps.deploy.address;

  // ---------------------------------------------------------------- verify
  if (!done('verify') && !o.skipVerify) {
    emit('verify', 'start', { address });
    try {
      const v = await verify({ network: net.key, address, onEvent: (e) => emit('verify', e.phase, e) });
      await mark('verify', { status: v.status, url: v.url });
    } catch (err) {
      // Verification is cosmetic for ownership; record the failure and carry on.
      state.steps.verify = { ok: false, error: err.message, at: new Date().toISOString() };
      await saveShipState(state);
      emit('verify', 'failed', { error: err.message });
    }
  } else emit('verify', 'skip', state.steps.verify ?? {});

  // ------------------------------------------------------------------ uris
  if (!done('uris')) {
    emit('uris', 'start', { baseTokenURI, contractURI });
    const { contract } = await connectDeployed(net.key, { address });
    const [onChainBase, onChainContract] = await Promise.all([contract.baseTokenURI(), contract.contractURI()]);
    const out = {};
    if (onChainBase !== baseTokenURI) out.base = await setBaseURI(net.key, { baseURI: baseTokenURI, address, onEvent: (e) => emit('uris', e.phase, e) });
    if (onChainContract !== contractURI) out.contract = await setContractURI(net.key, { contractURI, address, onEvent: (e) => emit('uris', e.phase, e) });
    await mark('uris', { baseTokenURI, contractURI, txs: out });
  } else emit('uris', 'skip', {});

  // ------------------------------------------------------------------ mint
  if (!done('mint')) {
    emit('mint', 'start', { to: o.to, quantity });
    const { contract } = await connectDeployed(net.key, { address });
    const supply = Number(await contract.totalSupply());
    const remaining = Math.max(0, quantity - supply);
    let res = { minted: 0, totalSupply: supply, receipts: [] };
    if (remaining > 0) {
      res = await airdrop(net.key, { to: o.to, quantity: remaining, address, onEvent: (e) => emit('mint', e.phase, e) });
    }
    await mark('mint', {
      to: o.to, minted: res.minted, totalSupply: res.totalSupply,
      txs: res.receipts.map((r) => r.hash),
      tokens: Array.from({ length: res.totalSupply }, (_, i) => ({ id: i + 1, url: explorerTokenUrl(net.key, address, i + 1) })),
    });
  } else emit('mint', 'skip', { totalSupply: state.steps.mint.totalSupply });

  // ---------------------------------------------------------------- freeze
  if (o.freeze && !done('freeze')) {
    emit('freeze', 'start');
    const { contract } = await connectDeployed(net.key, { address });
    if (await contract.metadataFrozen()) {
      await mark('freeze', { already: true });
    } else {
      const f = await freezeMetadata(net.key, { address, onEvent: (e) => emit('freeze', e.phase, e) });
      await mark('freeze', { txHash: f.hash });
    }
  } else emit('freeze', o.freeze ? 'skip' : 'not-requested', {});

  // ----------------------------------------------------------------- check
  emit('check', 'start');
  const check = { tokenURI: null, metadataValid: null, gateway: null, errors: [] };
  try {
    const { contract } = await connectDeployed(net.key, { address });
    check.tokenURI = await contract.tokenURI(1);
    const { json, gateway } = await fetchIpfsJson(check.tokenURI);
    check.gateway = gateway;
    const errors = validateTokenMetadata(json);
    check.metadataValid = errors.length === 0;
    check.errors = errors;
    check.name = json.name;
    check.image = json.image;
    // The JSON loading is not enough: wallets show the image, so fetch it.
    for (const p of publicUriProblems(json)) errors.push(p);
    const img = await fetchMedia(json.image);
    check.imageStatus = img.status;
    check.imageType = img.type;
    check.imageBytes = img.bytes;
    if (!img.ok) check.errors.push(`image not loadable: ${json.image} (${img.status ?? img.error})`);
    else if (!/^(image|video)\//.test(img.type ?? '')) check.errors.push(`image served as ${img.type}, wallets need image/*`);
    check.metadataValid = check.errors.length === 0;
  } catch (err) {
    check.errors.push(err.message);
  }
  await mark('check', check);

  const summary = {
    network: net.key,
    name: net.name,
    collection: slug,
    contract: address,
    explorer: explorerAddressUrl(net.key, address),
    tokens: state.steps.mint.tokens,
    recipient: o.to,
    baseTokenURI,
    verified: Boolean(state.steps.verify?.ok),
    frozen: Boolean(state.steps.freeze?.ok),
    check,
  };
  emit('done', 'done', { summary });
  return { dryRun: false, summary, state };
}

/** output/naanime-<network>* if it exists; otherwise let findCollection pick the only one. */
export function defaultCollectionDir(network) {
  const outDir = join(DEPLOYMENTS_DIR, '..', '..', 'output');
  if (!existsSync(outDir)) return undefined;
  const hit = readdirSync(outDir).find((d) => d.startsWith(`naanime-${network}`) && existsSync(join(outDir, d, 'manifest.json')));
  return hit ? join(outDir, hit) : undefined;
}
