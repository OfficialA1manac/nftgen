// Provider and signer plumbing.
//
// Flare's public RPCs are individually flaky, so every network carries a list
// and we probe for the first one that answers rather than trusting the head of
// the list. The probe result is cached per network for the life of the process.

import { ethers } from 'ethers';
import { getNetwork } from './networks.js';

const providerCache = new Map();

/** Milliseconds before a probe of a single RPC is considered failed. */
const PROBE_TIMEOUT = 6000;

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Connect to the first RPC in the network's list that responds with the
 * expected chain id.
 */
export async function getProvider(networkKey) {
  if (providerCache.has(networkKey)) return providerCache.get(networkKey);

  const net = getNetwork(networkKey);
  const failures = [];

  for (const url of net.rpc) {
    // staticNetwork stops ethers re-detecting the chain on every call, which
    // both halves the request count and makes a wrong-chain RPC fail loudly.
    const provider = new ethers.JsonRpcProvider(url, {
      chainId: net.chainId,
      name: net.key,
    }, { staticNetwork: true });

    try {
      const chainId = Number((await withTimeout(provider.getNetwork(), PROBE_TIMEOUT, url)).chainId);
      if (chainId !== net.chainId) {
        throw new Error(`reports chain id ${chainId}, expected ${net.chainId}`);
      }
      providerCache.set(networkKey, provider);
      return provider;
    } catch (err) {
      failures.push(`  ${url}\n    ${err.message}`);
      provider.destroy();
    }
  }

  throw new Error(`No usable RPC for ${net.name}:\n${failures.join('\n')}`);
}

/** Normalise a private key from the environment, with a readable error. */
export function readPrivateKey(env = process.env) {
  const raw = (env.PRIVATE_KEY ?? env.DEPLOYER_KEY ?? '').trim();
  if (!raw) {
    throw new Error(
      'PRIVATE_KEY is not set. Export the deployer key first:\n' +
      '  export PRIVATE_KEY=0x<64 hex chars>',
    );
  }
  const key = raw.startsWith('0x') ? raw : `0x${raw}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) {
    throw new Error('PRIVATE_KEY must be 32 bytes of hex (64 characters, 0x prefix optional).');
  }
  return key;
}

/** A wallet bound to the network's working provider. */
export async function getSigner(networkKey, env = process.env) {
  const provider = await getProvider(networkKey);
  return new ethers.Wallet(readPrivateKey(env), provider);
}

/** Format a wei amount as a short decimal string in the network's currency. */
export function formatNative(networkKey, wei) {
  const { currency } = getNetwork(networkKey);
  const s = ethers.formatUnits(wei, currency.decimals);
  const [whole, frac = ''] = s.split('.');
  return `${whole}.${frac.padEnd(4, '0').slice(0, 4)} ${currency.symbol}`;
}

/**
 * Throw unless the signer can cover `needed` wei plus a margin for gas.
 * Testnets get a faucet hint because that is the usual fix.
 */
export async function requireBalance(signer, networkKey, needed = 0n) {
  const net = getNetwork(networkKey);
  const balance = await signer.provider.getBalance(signer.address);
  if (balance >= needed) return balance;

  const hint = net.faucet ? `\nFund it at ${net.faucet}` : '';
  throw new Error(
    `${signer.address} holds ${formatNative(networkKey, balance)} on ${net.name}, ` +
    `needs about ${formatNative(networkKey, needed)}.${hint}`,
  );
}

/**
 * Estimated cost of a transaction, using the network's current fee data.
 * Returns { gasPrice, cost } in wei.
 */
export async function estimateCost(provider, gasLimit) {
  const fee = await provider.getFeeData();
  const gasPrice = fee.maxFeePerGas ?? fee.gasPrice ?? 25_000_000_000n;
  return { gasPrice, cost: gasPrice * BigInt(gasLimit) };
}
