// Minting.
//
// A whole collection rarely fits in one transaction, so every mint path here
// chunks. Each chunk is sent and awaited in turn: sequential is slower than
// firing them all at once, but a nonce gap on a flaky RPC costs far more time
// than it saves.

import { ethers } from 'ethers';
import { getNetwork, explorerTxUrl } from './networks.js';
import { connectDeployed } from './deploy.js';
import { ledgerMint } from './ledger.js';

/** Tokens per transaction. Sized to stay clear of the block gas limit. */
export const DEFAULT_BATCH = 25;

function chunk(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function send(label, network, txPromise, onEvent) {
  const tx = await txPromise;
  onEvent({ phase: 'sent', label, hash: tx.hash, url: explorerTxUrl(network, tx.hash) });
  const receipt = await tx.wait();
  onEvent({ phase: 'mined', label, hash: tx.hash, gasUsed: receipt.gasUsed });
  return receipt;
}

/**
 * Mint `quantity` sequential tokens to one address, in batches.
 * Defaults to the deployer's own address, which is the usual case for a
 * reveal-later drop.
 */
export async function airdrop(network, {
  to,
  quantity,
  address,
  batchSize = DEFAULT_BATCH,
  onEvent = () => {},
} = {}) {
  const net = getNetwork(network);
  const { contract, signer } = await connectDeployed(net.key, { address });
  const recipient = to ?? signer.address;
  if (!ethers.isAddress(recipient)) throw new Error(`Not an address: ${recipient}`);

  const maxSupply = Number(await contract.maxSupply());
  const minted = Number(await contract.totalSupply());
  const remaining = maxSupply - minted;
  const want = Number(quantity ?? remaining);

  if (want <= 0) throw new Error('Nothing to mint - quantity must be positive.');
  if (want > remaining) {
    throw new Error(`Only ${remaining} of ${maxSupply} left to mint, asked for ${want}.`);
  }

  onEvent({ phase: 'plan', recipient, quantity: want, minted, maxSupply, batches: Math.ceil(want / batchSize) });

  const receipts = [];
  const contractAddress = await contract.getAddress();
  let baseURI = '';
  try { baseURI = await contract.baseTokenURI(); } catch { /* optional */ }
  let done = 0;
  while (done < want) {
    const size = Math.min(batchSize, want - done);
    const label = `${done + 1}-${done + size}`;
    const fromTokenId = minted + done + 1;
    const receipt = await send(label, net.key, contract.airdrop(recipient, size), onEvent);
    receipts.push(receipt);
    ledgerMint({ network: net.key, contract: contractAddress, fromTokenId, quantity: size, recipient, txHash: receipt.hash, baseTokenURI: baseURI });
    done += size;
    onEvent({ phase: 'progress', done, total: want });
  }

  const total = Number(await contract.totalSupply());
  return { recipient, minted: want, totalSupply: total, receipts };
}

/**
 * One token each to a list of addresses.
 * Duplicates are left alone - sending two to the same address is a legitimate
 * ask, and silently deduping would be worse than surprising.
 */
export async function airdropEach(network, {
  recipients,
  address,
  batchSize = DEFAULT_BATCH,
  onEvent = () => {},
} = {}) {
  const net = getNetwork(network);
  const list = recipients.map((r) => String(r).trim()).filter(Boolean);
  const bad = list.filter((r) => !ethers.isAddress(r));
  if (bad.length) throw new Error(`Invalid address(es):\n${bad.map((b) => `  ${b}`).join('\n')}`);
  if (!list.length) throw new Error('Recipient list is empty.');

  const { contract } = await connectDeployed(net.key, { address });
  const batches = chunk(list, batchSize);
  onEvent({ phase: 'plan', quantity: list.length, batches: batches.length });

  const contractAddress = await contract.getAddress();
  let nextId = Number(await contract.totalSupply()) + 1;
  let baseURI = '';
  try { baseURI = await contract.baseTokenURI(); } catch { /* optional */ }
  const receipts = [];
  let done = 0;
  for (const [i, batch] of batches.entries()) {
    const receipt = await send(`batch ${i + 1}/${batches.length}`, net.key, contract.airdropEach(batch), onEvent);
    receipts.push(receipt);
    for (const to of batch) {
      ledgerMint({ network: net.key, contract: contractAddress, fromTokenId: nextId++, quantity: 1, recipient: to, txHash: receipt.hash, baseTokenURI: baseURI });
    }
    done += batch.length;
    onEvent({ phase: 'progress', done, total: list.length });
  }

  return { minted: list.length, totalSupply: Number(await contract.totalSupply()), receipts };
}

/**
 * Parse a recipients file: one address per line, optionally `address,quantity`.
 * Blank lines and `#` comments are ignored.
 */
export function parseRecipients(text) {
  const rows = [];
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const [addr, qty = '1'] = line.split(/[,\s]+/);
    if (!ethers.isAddress(addr)) throw new Error(`Line ${i + 1}: not an address - "${addr}"`);
    const quantity = Number(qty);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new Error(`Line ${i + 1}: quantity must be a positive integer - "${qty}"`);
    }
    rows.push({ address: addr, quantity });
  }
  return rows;
}

/** `amounts[i]` tokens to `recipients[i]`, from a parsed recipients file. */
export async function airdropBatch(network, {
  rows,
  address,
  batchSize = DEFAULT_BATCH,
  onEvent = () => {},
} = {}) {
  const net = getNetwork(network);
  const { contract } = await connectDeployed(net.key, { address });

  // Batch by token count, not row count: one row asking for 200 tokens costs
  // as much gas as 200 rows asking for one.
  const groups = [];
  let current = [];
  let currentTokens = 0;
  for (const row of rows) {
    if (currentTokens + row.quantity > batchSize && current.length) {
      groups.push(current);
      current = [];
      currentTokens = 0;
    }
    current.push(row);
    currentTokens += row.quantity;
  }
  if (current.length) groups.push(current);

  const total = rows.reduce((n, r) => n + r.quantity, 0);
  onEvent({ phase: 'plan', quantity: total, recipients: rows.length, batches: groups.length });

  const contractAddress = await contract.getAddress();
  let nextId = Number(await contract.totalSupply()) + 1;
  let baseURI = '';
  try { baseURI = await contract.baseTokenURI(); } catch { /* optional */ }
  const receipts = [];
  let done = 0;
  for (const [i, group] of groups.entries()) {
    const addrs = group.map((r) => r.address);
    const amounts = group.map((r) => BigInt(r.quantity));
    const receipt = await send(
      `batch ${i + 1}/${groups.length}`,
      net.key,
      contract.airdropBatch(addrs, amounts),
      onEvent,
    );
    receipts.push(receipt);
    for (const r of group) {
      ledgerMint({ network: net.key, contract: contractAddress, fromTokenId: nextId, quantity: r.quantity, recipient: r.address, txHash: receipt.hash, baseTokenURI: baseURI });
      nextId += r.quantity;
    }
    done += group.reduce((n, r) => n + r.quantity, 0);
    onEvent({ phase: 'progress', done, total });
  }

  return { minted: total, totalSupply: Number(await contract.totalSupply()), receipts };
}
