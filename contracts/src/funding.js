// Funding estimates: how much native token the deployer needs on each network
// to run the whole ship pipeline (deploy + URIs + airdrop + freeze).
//
// Estimated from bytecode size and fixed per-call budgets rather than
// eth_estimateGas, so it works before the wallet holds a single wei.

import { ethers } from 'ethers';
import { loadArtifact } from './compile.js';
import { getNetwork, TARGET_NETWORKS } from './networks.js';
import { getProvider, formatNative, readPrivateKey } from './wallet.js';

/** Gas budgets for the post-deploy calls, measured generously. */
export const GAS = {
  txBase: 21_000n,
  perInitcodeByte: 16n,
  perDeployedByte: 200n,
  constructorStorage: 260_000n,   // ~12 storage slots + strings
  setBaseURI: 90_000n,
  setContractURI: 90_000n,
  mintFirst: 95_000n,            // first token in a batch (balance slot init)
  mintNext: 45_000n,             // each additional token
  freeze: 35_000n,
};

export const FALLBACK_GAS_PRICE = 25_000_000_000n;

/** Gas needed for the whole pipeline for `tokens` airdropped tokens. */
export async function pipelineGas({ tokens = 2, freeze = true, network } = {}) {
  const artifact = await loadArtifact();
  const initcode = BigInt((artifact.bytecode.length - 2) / 2);
  const deployed = BigInt((artifact.deployedBytecode.length - 2) / 2);
  let deploy = GAS.txBase + initcode * GAS.perInitcodeByte + deployed * GAS.perDeployedByte + GAS.constructorStorage;
  // Prefer the node's own estimate when reachable: eth_estimateGas works for
  // an unfunded account, and it captures constructor storage exactly.
  if (network) {
    try {
      const provider = await getProvider(network);
      const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode);
      const tx = await factory.getDeployTransaction(
        'NaAnime', 'NAAN', 'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi/', '.json',
        'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi/collection.json',
        BigInt(Math.max(1, tokens)), '0x78993B71051de91C2D2595BC3475F07748927dc0', 500, '0x' + 'ab'.repeat(32),
      );
      const live = await provider.estimateGas({ ...tx, from: '0x000000000000000000000000000000000000dEaD' });
      deploy = (live * 110n) / 100n;
    } catch { /* keep the formula */ }
  }
  const mint = GAS.txBase + GAS.mintFirst + GAS.mintNext * BigInt(Math.max(0, tokens - 1));
  const uris = (GAS.txBase + GAS.setBaseURI) + (GAS.txBase + GAS.setContractURI);
  const frz = freeze ? GAS.txBase + GAS.freeze : 0n;
  const total = deploy + mint + uris + frz;
  return { deploy, mint, uris, freeze: frz, total };
}

/** Live gas price on a network, with a fallback when the RPC is unreachable. */
export async function gasPriceOf(network) {
  try {
    const provider = await getProvider(network);
    const fee = await provider.getFeeData();
    return { gasPrice: fee.gasPrice ?? fee.maxFeePerGas ?? FALLBACK_GAS_PRICE, live: true };
  } catch {
    return { gasPrice: FALLBACK_GAS_PRICE, live: false };
  }
}

/**
 * Full funding picture for one network.
 * `margin` scales the estimate so a gas spike between estimate and send does
 * not strand the pipeline half-way.
 */
export async function fundingFor(network, { tokens = 2, freeze = true, margin = 1.5, address } = {}) {
  const net = getNetwork(network);
  const gas = await pipelineGas({ tokens, freeze, network: net.key });
  const { gasPrice, live } = await gasPriceOf(network);
  const cost = gas.total * gasPrice;
  const recommended = (cost * BigInt(Math.round(margin * 100))) / 100n;

  let balance = null;
  if (address) {
    try { balance = await (await getProvider(network)).getBalance(address); } catch { balance = null; }
  }
  const shortfall = balance === null ? recommended : (balance >= recommended ? 0n : recommended - balance);

  return {
    network: net.key,
    name: net.name,
    chainId: net.chainId,
    symbol: net.currency.symbol,
    testnet: net.testnet,
    faucet: net.faucet,
    gas: Object.fromEntries(Object.entries(gas).map(([k, v]) => [k, v.toString()])),
    gasPrice: gasPrice.toString(),
    gasPriceGwei: Number(gasPrice) / 1e9,
    live,
    cost: cost.toString(),
    costText: formatNative(net.key, cost),
    recommended: recommended.toString(),
    recommendedText: formatNative(net.key, recommended),
    balance: balance === null ? null : balance.toString(),
    balanceText: balance === null ? 'unreachable' : formatNative(net.key, balance),
    shortfall: shortfall.toString(),
    shortfallText: formatNative(net.key, shortfall),
    funded: balance !== null && shortfall === 0n,
  };
}

/** Funding table for every target network. */
export async function fundingTable(opts = {}) {
  let address = opts.address;
  if (!address) {
    try { address = new ethers.Wallet(readPrivateKey()).address; } catch { address = null; }
  }
  const rows = await Promise.all(TARGET_NETWORKS.map((n) => fundingFor(n, { ...opts, address })));
  return { address, rows };
}
