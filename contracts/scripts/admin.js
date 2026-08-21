#!/usr/bin/env node
// Owner operations on a deployed collection.
//
//   node contracts/scripts/admin.js status       [network]
//   node contracts/scripts/admin.js base-uri     [network] [--base-uri ipfs://cid/] [--suffix .json]
//   node contracts/scripts/admin.js contract-uri [network] [--contract-uri ipfs://cid/collection.json]
//   node contracts/scripts/admin.js sale         [network] --active --price 5 --per-wallet 10
//   node contracts/scripts/admin.js royalty      [network] --receiver 0x.. --bps 500
//   node contracts/scripts/admin.js withdraw     [network] [--to 0x..]
//   node contracts/scripts/admin.js freeze       [network]          (irreversible)
//   node contracts/scripts/admin.js owner        [network] --new-owner 0x..

import {
  status, setBaseURI, setContractURI, freezeMetadata, setSale, setRoyalty,
  withdraw, transferOwnership,
} from '../src/admin.js';
import { getNetwork } from '../src/networks.js';
import { parseArgs, pickNetwork, bool, run, heading, row, confirmMainnet } from '../src/cli.js';

const COMMANDS = ['status', 'base-uri', 'contract-uri', 'sale', 'royalty', 'withdraw', 'freeze', 'owner'];

run(async () => {
  const args = parseArgs();
  const { flags, positional } = args;
  const command = positional.find((p) => COMMANDS.includes(p)) ?? 'status';
  const network = pickNetwork(args);
  const net = getNetwork(network);
  const address = flags.address;

  const onEvent = (e) => {
    if (e.phase === 'sent') console.log(`  tx ${e.hash}\n     ${e.url}`);
  };

  if (command === 'status') {
    const s = await status(network, { address });
    heading(`${s.name} (${s.symbol}) on ${net.name}`);
    row('address', s.address);
    row('supply', `${s.totalSupply} / ${s.maxSupply}  (${s.remaining} left)`);
    row('owner', `${s.owner}${s.isOwner ? '  <- you' : ''}`);
    row('base URI', s.baseTokenURI || '(unset)');
    row('contract URI', s.contractURI || '(unset)');
    row('metadata', s.metadataFrozen ? 'FROZEN' : 'mutable');
    row('sale', s.saleActive ? `open at ${s.mintPrice}, max ${s.maxPerWallet || 'unlimited'}/wallet` : 'closed');
    row('royalty', `${s.royaltyBps / 100}% to ${s.royaltyReceiver}`);
    row('provenance', s.provenanceHash);
    row('balance', s.contractBalance);
    row('explorer', s.explorer);
    console.log();
    return;
  }

  if (command === 'freeze') {
    await confirmMainnet(network, flags, 'PERMANENTLY freeze metadata');
    const r = await freezeMetadata(network, { address, onEvent });
    heading('Metadata frozen');
    row('base URI', r.baseURI);
    console.log('\n  Token URIs on this contract can never change again.\n');
    return;
  }

  if (command === 'base-uri') {
    await confirmMainnet(network, flags, 'change the base URI');
    const r = await setBaseURI(network, {
      baseURI: typeof flags['base-uri'] === 'string' ? flags['base-uri'] : undefined,
      suffix: typeof flags.suffix === 'string' ? flags.suffix : '.json',
      address,
      onEvent,
    });
    heading('Base URI set');
    row('base URI', r.uri);
    row('suffix', r.suffix);
    console.log();
    return;
  }

  if (command === 'contract-uri') {
    await confirmMainnet(network, flags, 'change the contract URI');
    const r = await setContractURI(network, {
      contractURI: typeof flags['contract-uri'] === 'string' ? flags['contract-uri'] : undefined,
      address,
      onEvent,
    });
    heading('Contract URI set');
    row('contract URI', r.uri);
    console.log();
    return;
  }

  if (command === 'sale') {
    const active = bool(flags.active, true);
    await confirmMainnet(network, flags, active ? 'open the public sale' : 'close the public sale');
    const r = await setSale(network, {
      active,
      price: flags.price ?? '0',
      perWallet: Number(flags['per-wallet'] ?? 0),
      address,
      onEvent,
    });
    heading(r.active ? 'Sale open' : 'Sale closed');
    row('price', r.price);
    row('per wallet', r.perWallet || 'unlimited');
    console.log();
    return;
  }

  if (command === 'royalty') {
    await confirmMainnet(network, flags, 'change royalty terms');
    const r = await setRoyalty(network, {
      receiver: flags.receiver,
      bps: Number(flags.bps),
      address,
      onEvent,
    });
    heading('Royalty updated');
    row('receiver', r.receiver);
    row('rate', `${r.bps / 100}%`);
    console.log();
    return;
  }

  if (command === 'withdraw') {
    await confirmMainnet(network, flags, 'withdraw the contract balance');
    const r = await withdraw(network, { to: flags.to, address, onEvent });
    heading('Withdrawn');
    row('to', r.to);
    row('amount', r.amount);
    console.log();
    return;
  }

  if (command === 'owner') {
    await confirmMainnet(network, flags, `transfer ownership to ${flags['new-owner']}`);
    const r = await transferOwnership(network, { newOwner: flags['new-owner'], address, onEvent });
    heading('Ownership transferred');
    row('new owner', r.newOwner);
    console.log();
  }
});
