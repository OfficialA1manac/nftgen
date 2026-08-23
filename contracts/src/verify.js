// Source verification against Blockscout.
//
// Flare, Songbird and Coston2 all run Blockscout, which exposes an
// Etherscan-compatible verification endpoint - including the historical
// misspelling of "constructorArguements", which is kept deliberately below.
//
// Standard-JSON is used rather than flattened source: the exact input written
// at compile time is replayed, so the metadata hash matches and verification is
// not sensitive to formatting.

import { ethers } from 'ethers';
import { ledgerUpdate } from './ledger.js';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BUILD_DIR, CONTRACT_FILE, CONTRACT_NAME, loadArtifact, compile } from './compile.js';
import { getNetwork, explorerAddressUrl } from './networks.js';
import { loadDeployment, argsArray, constructorArgs } from './deploy.js';

/** Blockscout wants `v0.8.28+commit.7893614a`, solc reports more than that. */
export function solcVersionTag(compilerVersion) {
  const m = String(compilerVersion).match(/^(\d+\.\d+\.\d+\+commit\.[0-9a-f]+)/);
  if (!m) throw new Error(`Cannot parse compiler version "${compilerVersion}"`);
  return `v${m[1]}`;
}

/** ABI-encode the constructor arguments, without the 0x prefix. */
export function encodeConstructorArgs(abi, args) {
  const ctor = abi.find((e) => e.type === 'constructor');
  if (!ctor) return '';
  const types = ctor.inputs.map((i) => i.type);
  return ethers.AbiCoder.defaultAbiCoder().encode(types, args).slice(2);
}

async function loadStandardInput() {
  try {
    return await readFile(join(BUILD_DIR, 'standard-input.json'), 'utf8');
  } catch {
    await compile({ quiet: true });
    return readFile(join(BUILD_DIR, 'standard-input.json'), 'utf8');
  }
}

async function post(url, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Explorer returned non-JSON (HTTP ${res.status}):\n${text.slice(0, 400)}`);
  }
}

async function get(url, params) {
  const res = await fetch(`${url}?${new URLSearchParams(params)}`);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Explorer returned non-JSON (HTTP ${res.status}):\n${text.slice(0, 400)}`);
  }
}

/** True if the explorer already has verified source for this address. */
export async function isVerified(network, address) {
  const net = getNetwork(network);
  try {
    const res = await get(net.explorerApi, {
      module: 'contract',
      action: 'getsourcecode',
      address,
    });
    const entry = Array.isArray(res.result) ? res.result[0] : null;
    return Boolean(entry?.SourceCode);
  } catch {
    return false;
  }
}

/**
 * Submit the contract for verification and poll until the explorer settles.
 *
 * @param {object} opts { network, address, pollMs, timeoutMs, onEvent }
 */
export async function verify({
  network,
  address,
  pollMs = 5000,
  timeoutMs = 180_000,
  onEvent = () => {},
} = {}) {
  const net = getNetwork(network);
  let deployment = null;
  try { deployment = await loadDeployment(net.key); } catch { /* verifying a foreign address */ }
  const target = address ?? deployment?.address;
  if (!target) throw new Error(`No address given and no deployment recorded for ${net.name}.`);

  if (await isVerified(net.key, target)) {
    onEvent({ phase: 'already', address: target });
    ledgerUpdate(net.key, { verified: true });
    return { address: target, status: 'already-verified', url: explorerAddressUrl(net.key, target) };
  }

  const artifact = await loadArtifact();
  const sourceCode = await loadStandardInput();

  // Prefer the arguments actually recorded at deploy time; fall back to
  // rebuilding them from the manifest when verifying an address by hand.
  let args;
  if (deployment?.constructorArgs) {
    const a = deployment.constructorArgs;
    args = argsArray({ ...a, maxSupply: BigInt(a.maxSupply) });
  } else {
    const { loadManifest, findCollection } = await import('./deploy.js');
    args = argsArray(constructorArgs(await loadManifest(await findCollection())));
  }

  const encoded = encodeConstructorArgs(artifact.abi, args);
  onEvent({ phase: 'submit', address: target, explorer: net.explorerApi });

  const submission = await post(net.explorerApi, {
    module: 'contract',
    action: 'verifysourcecode',
    codeformat: 'solidity-standard-json-input',
    contractaddress: target,
    contractname: `${CONTRACT_FILE}:${CONTRACT_NAME}`,
    compilerversion: solcVersionTag(artifact.compilerVersion),
    sourceCode,
    constructorArguements: encoded, // [sic] - Etherscan's original spelling
    autodetectConstructorArguments: 'false',
  });

  if (submission.status !== '1') {
    const message = submission.result ?? submission.message ?? JSON.stringify(submission);
    if (/already verified/i.test(message)) {
      ledgerUpdate(net.key, { verified: true });
      ledgerUpdate(net.key, { verified: true });
    return { address: target, status: 'already-verified', url: explorerAddressUrl(net.key, target) };
    }
    throw new Error(`Verification rejected: ${message}`);
  }

  const guid = submission.result;
  onEvent({ phase: 'queued', guid });

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollMs));
    const status = await get(net.explorerApi, {
      module: 'contract',
      action: 'checkverifystatus',
      guid,
    });
    const result = String(status.result ?? '');
    onEvent({ phase: 'poll', result });

    if (status.status === '1' || /pass\s*-\s*verified/i.test(result)) {
      ledgerUpdate(net.key, { verified: true });
      return { address: target, status: 'verified', url: explorerAddressUrl(net.key, target) };
    }
    if (/pending|queue/i.test(result)) continue;
    if (/already verified/i.test(result)) {
      ledgerUpdate(net.key, { verified: true });
      ledgerUpdate(net.key, { verified: true });
    return { address: target, status: 'already-verified', url: explorerAddressUrl(net.key, target) };
    }
    throw new Error(`Verification failed: ${result}`);
  }

  throw new Error(
    `Verification still pending after ${Math.round(timeoutMs / 1000)}s. ` +
    `Check ${explorerAddressUrl(net.key, target)} - it often completes late.`,
  );
}
