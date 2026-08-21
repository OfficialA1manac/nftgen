// Registry hooks for chain actions.
//
// Every deploy, mint, URI change and freeze is mirrored into the token
// registry (data/naanime.db) so the Ledger always reflects what is on chain.
// Failures here are logged, never fatal: a bookkeeping hiccup must not strand a
// transaction that has already been mined.

import { basename } from 'node:path';
import { openRegistry } from '@naanime/core';
import { getNetwork, explorerAddressUrl, explorerTokenUrl } from './networks.js';

let disabled = process.env.NAANIME_REGISTRY === 'off';

export function registry() {
  if (disabled) return null;
  try { return openRegistry(); } catch (err) {
    disabled = true;
    console.warn(`registry unavailable: ${err.message}`);
    return null;
  }
}

export const slugOf = (collectionDir) => basename(collectionDir);

export function ledgerDeploy(record) {
  const reg = registry(); if (!reg) return;
  try {
    reg.recordDeployment({
      network: record.network,
      chainId: record.chainId,
      collectionSlug: slugOf(record.collectionDir),
      contract: record.address,
      deployer: record.deployer,
      txHash: record.txHash,
      blockNumber: record.blockNumber,
      verified: Boolean(record.verified),
      frozen: false,
      baseTokenURI: record.constructorArgs?.baseTokenURI || null,
      contractURI: record.constructorArgs?.contractURI || null,
      explorer: record.explorer ?? explorerAddressUrl(record.network, record.address),
      deployedAt: record.deployedAt,
    });
  } catch (err) { console.warn(`registry: deploy not recorded - ${err.message}`); }
}

export function ledgerUpdate(network, patch) {
  const reg = registry(); if (!reg) return;
  try { reg.updateDeployment(network, patch); } catch (err) { console.warn(`registry: update failed - ${err.message}`); }
}

/** Record `quantity` tokens minted from `fromTokenId` in `txHash`. */
export function ledgerMint({ network, contract, fromTokenId, quantity, recipient, txHash, baseTokenURI, suffix = '.json' }) {
  const reg = registry(); if (!reg) return;
  try {
    const dep = reg.getDeployment(network);
    const net = getNetwork(network);
    reg.recordMints({
      network,
      chainId: net.chainId,
      contract,
      collectionSlug: dep?.collectionSlug ?? 'unknown',
      fromTokenId,
      quantity,
      recipient,
      txHash,
      tokenURIBase: baseTokenURI || dep?.baseTokenURI || null,
      tokenURISuffix: suffix,
      explorerBase: explorerTokenUrl(network, contract),
    });
  } catch (err) { console.warn(`registry: mint not recorded - ${err.message}`); }
}
