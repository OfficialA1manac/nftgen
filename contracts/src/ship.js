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
import { pin, relinkMetadata, recordMetadataCid, validateTokenMetadata } from '@naanime/core';
import { getNetwork, explorerAddressUrl, explorerTokenUrl } from './networks.js';
import { getSigner, formatNative } from './wallet.js';
import { deploy, findCollection, loadManifest, DEPLOYMENTS_DIR, connectDeployed } from './deploy.js';
import { verify } from './verify.js';
import { setBaseURI, setContractURI, freezeMetadata } from './admin.js';
import { airdrop } from './mint.js';
import { fundingFor } from './funding.js';
import { registry } from './ledger.js';

export const STEPS = ['preflight', 'pin-images', 'pin-metadata', 'deploy', 'verify', 'uris', 'mint', 'freeze', 'check'];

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

/** Fetch an ipfs:// URI through public gateways, returning parsed JSON. */
export async function fetchIpfsJson(uri, { timeoutMs = 20_000 } = {}) {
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

  const pinner = o.pinner ?? (process.env.PINATA_JWT ? 'pinata' : process.env.KUBO_API ? 'kubo' : 'none');
  const pinOpts = { provider: pinner, token: process.env.PINATA_JWT, apiUrl: process.env.KUBO_API };

  // ------------------------------------------------------------ preflight
  emit('preflight', 'start');
  if (!ethers.isAddress(o.to ?? '')) throw new Error(`Recipient is not an address: ${o.to}`);
  const total = Number(manifest.collection?.maxSupply ?? manifest.tokens?.length ?? 0);
  const quantity = Number(o.quantity ?? total);
  if (!total) throw new Error(`Manifest for ${slug} has no tokens.`);
  if (quantity < 1 || quantity > total) throw new Error(`quantity must be 1-${total}`);

  const signer = await getSigner(net.key);
  const funding = await fundingFor(net.key, { tokens: quantity, freeze: Boolean(o.freeze), address: signer.address });

  const pinProblem = pinner === 'none' && !manifest.uris?.metadataCid
    ? 'No pinning provider configured. Set PINATA_JWT (free tier: https://app.pinata.cloud) or KUBO_API in .env.'
    : null;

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
    if (!imagesCid) {
      if (pinner === 'none') throw new Error('Cannot pin images: no provider.');
      const r = await pin(join(collectionDir, 'images'), { ...pinOpts, name: `${slug}-images` });
      imagesCid = r.cid;
      emit('pin-images', 'pinned', { cid: imagesCid, files: r.files, bytes: r.totalBytes });
    }
    await relinkMetadata(collectionDir, { imagesCid });
    registry()?.setCollectionUris(slug, { imagesCid });
    await mark('pin-images', { cid: imagesCid });
  } else emit('pin-images', 'skip', { cid: state.steps['pin-images'].cid });

  // ---------------------------------------------------------- pin metadata
  if (!done('pin-metadata')) {
    emit('pin-metadata', 'start', { pinner });
    // Always (re)pin here: relinking in the previous step rewrote the files,
    // so any CID recorded by an earlier run no longer matches their content.
    if (pinner === 'none') throw new Error('Cannot pin metadata: no provider.');
    const r = await pin(join(collectionDir, 'metadata'), { ...pinOpts, name: `${slug}-metadata` });
    const metadataCid = r.cid;
    emit('pin-metadata', 'pinned', { cid: metadataCid, files: r.files, bytes: r.totalBytes });
    const uris = await recordMetadataCid(collectionDir, { metadataCid });
    registry()?.setCollectionUris(slug, { metadataCid, baseTokenURI: uris.baseTokenURI ?? `ipfs://${metadataCid}/` });
    await mark('pin-metadata', { cid: metadataCid, baseTokenURI: `ipfs://${metadataCid}/` });
  } else emit('pin-metadata', 'skip', { cid: state.steps['pin-metadata'].cid });

  const baseTokenURI = state.steps['pin-metadata'].baseTokenURI;
  const contractURI = `${baseTokenURI}collection.json`;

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
