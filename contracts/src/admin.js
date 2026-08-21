// Post-deploy owner operations: pointing the collection at its pinned CIDs,
// opening the sale, and the one-way metadata freeze.

import { ethers } from 'ethers';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getNetwork, explorerTxUrl, explorerAddressUrl } from './networks.js';
import { connectDeployed, loadDeployment } from './deploy.js';
import { formatNative } from './wallet.js';
import { ledgerUpdate } from './ledger.js';

async function send(contract, method, args, network, onEvent = () => {}) {
  const tx = await contract[method](...args);
  onEvent({ phase: 'sent', method, hash: tx.hash, url: explorerTxUrl(network, tx.hash) });
  const receipt = await tx.wait();
  onEvent({ phase: 'mined', method, hash: tx.hash, gasUsed: receipt.gasUsed });
  return { hash: tx.hash, gasUsed: receipt.gasUsed.toString() };
}

/**
 * Point the contract at the pinned metadata.
 * With no explicit URI, the CIDs recorded in the collection manifest are used,
 * which is what `pin` writes there.
 */
export async function setBaseURI(network, { baseURI, suffix = '.json', address, onEvent } = {}) {
  const net = getNetwork(network);
  const { contract } = await connectDeployed(net.key, { address });

  let uri = baseURI;
  if (!uri) {
    const deployment = await loadDeployment(net.key);
    const manifest = JSON.parse(await readFile(join(deployment.collectionDir, 'manifest.json'), 'utf8'));
    uri = manifest.uris?.baseTokenURI;
    if (!uri) {
      throw new Error(
        'Manifest has no baseTokenURI - pin the metadata first, or pass --base-uri ipfs://<cid>/',
      );
    }
  }
  if (!uri.endsWith('/')) uri += '/';

  if (await contract.metadataFrozen()) {
    throw new Error('Metadata is frozen on this contract; the base URI can no longer change.');
  }

  const res = await send(contract, 'setBaseURI', [uri, suffix], net.key, onEvent);
  ledgerUpdate(net.key, { baseTokenURI: uri });
  return { uri, suffix, ...res };
}

export async function setContractURI(network, { contractURI, address, onEvent } = {}) {
  const net = getNetwork(network);
  const { contract } = await connectDeployed(net.key, { address });

  let uri = contractURI;
  if (!uri) {
    const deployment = await loadDeployment(net.key);
    const manifest = JSON.parse(await readFile(join(deployment.collectionDir, 'manifest.json'), 'utf8'));
    uri = manifest.uris?.contractURI;
    if (!uri) throw new Error('Manifest has no contractURI - pin the metadata first, or pass --contract-uri.');
  }
  const res = await send(contract, 'setContractURI', [uri], net.key, onEvent);
  ledgerUpdate(net.key, { contractURI: uri });
  return { uri, ...res };
}

/** Irreversible: after this the token URIs can never be changed. */
export async function freezeMetadata(network, { address, onEvent } = {}) {
  const net = getNetwork(network);
  const { contract } = await connectDeployed(net.key, { address });
  const base = await contract.baseTokenURI();
  if (!base) throw new Error('Refusing to freeze with an empty base URI - set it first.');
  const res = await send(contract, 'freezeMetadata', [], net.key, onEvent);
  ledgerUpdate(net.key, { frozen: true });
  return { baseURI: base, ...res };
}

export async function setSale(network, { active, price = '0', perWallet = 0, address, onEvent } = {}) {
  const net = getNetwork(network);
  const { contract } = await connectDeployed(net.key, { address });
  const wei = ethers.parseUnits(String(price), net.currency.decimals);
  return {
    active: Boolean(active),
    price: formatNative(net.key, wei),
    perWallet,
    ...(await send(contract, 'setSale', [Boolean(active), wei, BigInt(perWallet)], net.key, onEvent)),
  };
}

export async function setRoyalty(network, { receiver, bps, address, onEvent } = {}) {
  const net = getNetwork(network);
  if (!ethers.isAddress(receiver)) throw new Error(`Not an address: ${receiver}`);
  if (!Number.isInteger(Number(bps)) || bps < 0 || bps > 1000) {
    throw new Error('Royalty must be an integer 0-1000 basis points (max 10%).');
  }
  const { contract } = await connectDeployed(net.key, { address });
  return { receiver, bps, ...(await send(contract, 'setRoyalty', [receiver, bps], net.key, onEvent)) };
}

export async function withdraw(network, { to, address, onEvent } = {}) {
  const net = getNetwork(network);
  const { contract, signer } = await connectDeployed(net.key, { address });
  const target = to ?? signer.address;
  if (!ethers.isAddress(target)) throw new Error(`Not an address: ${target}`);
  const balance = await signer.provider.getBalance(await contract.getAddress());
  if (balance === 0n) throw new Error('Contract holds no balance.');
  return {
    to: target,
    amount: formatNative(net.key, balance),
    ...(await send(contract, 'withdraw', [target], net.key, onEvent)),
  };
}

export async function transferOwnership(network, { newOwner, address, onEvent } = {}) {
  const net = getNetwork(network);
  if (!ethers.isAddress(newOwner)) throw new Error(`Not an address: ${newOwner}`);
  const { contract } = await connectDeployed(net.key, { address });
  return { newOwner, ...(await send(contract, 'transferOwnership', [newOwner], net.key, onEvent)) };
}

/** Everything worth knowing about a live deployment, in one read pass. */
export async function status(network, { address } = {}) {
  const net = getNetwork(network);
  const { contract, signer, address: target } = await connectDeployed(net.key, { address });

  const [
    name, symbol, owner, baseURI, contractURI, frozen,
    totalSupply, maxSupply, saleActive, mintPrice, maxPerWallet,
    royaltyReceiver, royaltyBps, provenanceHash,
  ] = await Promise.all([
    contract.name(), contract.symbol(), contract.owner(), contract.baseTokenURI(),
    contract.contractURI(), contract.metadataFrozen(), contract.totalSupply(),
    contract.maxSupply(), contract.saleActive(), contract.mintPrice(),
    contract.maxPerWallet(), contract.royaltyReceiver(), contract.royaltyBps(),
    contract.provenanceHash(),
  ]);

  const balance = await signer.provider.getBalance(target);

  return {
    network: net.key,
    address: target,
    explorer: explorerAddressUrl(net.key, target),
    name,
    symbol,
    owner,
    isOwner: owner.toLowerCase() === signer.address.toLowerCase(),
    signer: signer.address,
    baseTokenURI: baseURI,
    contractURI,
    metadataFrozen: frozen,
    totalSupply: Number(totalSupply),
    maxSupply: Number(maxSupply),
    remaining: Number(maxSupply - totalSupply),
    saleActive,
    mintPrice: formatNative(net.key, mintPrice),
    maxPerWallet: Number(maxPerWallet),
    royaltyReceiver,
    royaltyBps: Number(royaltyBps),
    provenanceHash,
    contractBalance: formatNative(net.key, balance),
  };
}
