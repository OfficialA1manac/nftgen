// Deployment.
//
// Constructor arguments come from the manifest that `generate` wrote, so the
// on-chain provenance hash is the same one the art pipeline computed - there is
// no second source of truth to drift.

import { ethers } from 'ethers';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadArtifact } from './compile.js';
import { getNetwork, explorerAddressUrl, explorerTxUrl } from './networks.js';
import { getSigner, requireBalance, estimateCost, formatNative } from './wallet.js';
import { ledgerDeploy } from './ledger.js';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEPLOYMENTS_DIR = join(HERE, '..', 'deployments');
const REPO_ROOT = join(HERE, '..', '..');

/**
 * Locate a generated collection.
 * With no argument, picks the only collection under output/, erroring if the
 * choice is ambiguous rather than guessing.
 */
export async function findCollection(dir) {
  if (dir) {
    const abs = resolve(dir);
    await readFile(join(abs, 'manifest.json'), 'utf8'); // throws with a real path
    return abs;
  }

  const outDir = join(REPO_ROOT, 'output');
  let entries;
  try {
    entries = await readdir(outDir, { withFileTypes: true });
  } catch {
    throw new Error(`No output/ directory. Run "npm run generate" first.`);
  }

  const found = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    try {
      await readFile(join(outDir, e.name, 'manifest.json'), 'utf8');
      found.push(join(outDir, e.name));
    } catch { /* not a collection directory */ }
  }

  if (!found.length) throw new Error('No generated collection found under output/.');
  if (found.length > 1) {
    throw new Error(
      `Several collections under output/ - name one:\n${found.map((f) => `  ${f}`).join('\n')}`,
    );
  }
  return found[0];
}

export async function loadManifest(collectionDir) {
  return JSON.parse(await readFile(join(collectionDir, 'manifest.json'), 'utf8'));
}

/**
 * Turn a manifest into constructor arguments.
 *
 * The base URI may legitimately be empty at deploy time: deploying before the
 * metadata is pinned is a normal flow, and `setBaseURI` closes the gap later.
 */
export function constructorArgs(manifest, overrides = {}) {
  const c = manifest.collection;
  const uris = manifest.uris ?? {};

  const royaltyRecipient = overrides.royaltyRecipient || c.royaltyRecipient;
  if (!royaltyRecipient || !ethers.isAddress(royaltyRecipient)) {
    throw new Error(
      'No royalty recipient. Set it when generating, or pass --royalty-recipient 0x...',
    );
  }

  const provenance = overrides.provenanceHash ?? manifest.provenanceHash;
  if (!/^(0x)?[0-9a-fA-F]{64}$/.test(provenance ?? '')) {
    throw new Error(`Manifest provenance hash is not a 32-byte hex string: ${provenance}`);
  }

  return {
    name: overrides.name ?? c.name,
    symbol: overrides.symbol ?? c.symbol,
    baseTokenURI: overrides.baseTokenURI ?? uris.baseTokenURI ?? '',
    uriSuffix: overrides.uriSuffix ?? '.json',
    contractURI: overrides.contractURI ?? uris.contractURI ?? '',
    maxSupply: BigInt(overrides.maxSupply ?? c.maxSupply),
    royaltyReceiver: royaltyRecipient,
    royaltyBps: Number(overrides.royaltyBps ?? c.royaltyBps),
    provenanceHash: provenance.startsWith('0x') ? provenance : `0x${provenance}`,
  };
}

/** The argument list in ABI order, for deployment and for verification. */
export function argsArray(a) {
  return [
    a.name, a.symbol, a.baseTokenURI, a.uriSuffix, a.contractURI,
    a.maxSupply, a.royaltyReceiver, a.royaltyBps, a.provenanceHash,
  ];
}

/**
 * Compile (if needed), deploy, and record the result.
 *
 * @param {object} opts { network, collectionDir, overrides, dryRun, onEvent }
 */
export async function deploy({
  network,
  collectionDir,
  overrides = {},
  dryRun = false,
  onEvent = () => {},
} = {}) {
  const net = getNetwork(network);
  const dir = await findCollection(collectionDir);
  const manifest = await loadManifest(dir);
  const args = constructorArgs(manifest, overrides);
  const artifact = await loadArtifact();

  onEvent({ phase: 'args', args, manifestDir: dir });

  const signer = await getSigner(net.key);
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, signer);
  const deployTx = await factory.getDeployTransaction(...argsArray(args));

  const gasLimit = await signer.estimateGas(deployTx);
  const { gasPrice, cost } = await estimateCost(signer.provider, gasLimit);

  onEvent({
    phase: 'estimate',
    address: signer.address,
    gasLimit,
    gasPrice,
    cost,
    costText: formatNative(net.key, cost),
  });

  if (dryRun) {
    return { dryRun: true, network: net.key, args, gasLimit, gasPrice, cost, collectionDir: dir };
  }

  await requireBalance(signer, net.key, cost);

  const contract = await factory.deploy(...argsArray(args));
  const tx = contract.deploymentTransaction();
  onEvent({ phase: 'sent', hash: tx.hash, url: explorerTxUrl(net.key, tx.hash) });

  await contract.waitForDeployment();
  const address = await contract.getAddress();
  const receipt = await tx.wait();

  const record = {
    network: net.key,
    chainId: net.chainId,
    address,
    deployer: signer.address,
    txHash: tx.hash,
    blockNumber: receipt.blockNumber,
    gasUsed: receipt.gasUsed.toString(),
    compilerVersion: artifact.compilerVersion,
    constructorArgs: {
      ...args,
      maxSupply: args.maxSupply.toString(),
    },
    collectionDir: dir,
    provenanceHash: args.provenanceHash,
    deployedAt: new Date().toISOString(),
    explorer: explorerAddressUrl(net.key, address),
    verified: false,
  };

  await mkdir(DEPLOYMENTS_DIR, { recursive: true });
  await writeFile(join(DEPLOYMENTS_DIR, `${net.key}.json`), JSON.stringify(record, null, 2));

  // Mirror the address back into the collection so the two stay associated.
  manifest.deployments = { ...(manifest.deployments ?? {}), [net.key]: { address, txHash: tx.hash } };
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));

  ledgerDeploy(record);
  onEvent({ phase: 'done', record });
  return record;
}

/** Read back a previous deployment record. */
export async function loadDeployment(network) {
  const net = getNetwork(network);
  const path = join(DEPLOYMENTS_DIR, `${net.key}.json`);
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    throw new Error(`No deployment recorded for ${net.name}. Expected ${path}`);
  }
}

/** A contract instance bound to a signer, from the recorded address. */
export async function connectDeployed(network, { address } = {}) {
  const artifact = await loadArtifact();
  const target = address ?? (await loadDeployment(network)).address;
  const signer = await getSigner(network);
  return { contract: new ethers.Contract(target, artifact.abi, signer), signer, address: target };
}
