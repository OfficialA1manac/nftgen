#!/usr/bin/env node
// Mint tokens from the deployed contract.
//
//   node contracts/scripts/mint.js [network] [options]
//
//   --to 0x...            recipient (default: the deployer)
//   --quantity <n>        how many (default: the whole remaining supply)
//   --recipients <file>   one "address[,quantity]" per line, instead of --to
//   --batch <n>           tokens per transaction (default 25)
//   --address 0x...       override the recorded contract address
//   --yes                 skip the mainnet confirmation

import { readFile } from 'node:fs/promises';
import { airdrop, airdropBatch, parseRecipients, DEFAULT_BATCH } from '../src/mint.js';
import { getNetwork } from '../src/networks.js';
import { parseArgs, pickNetwork, run, heading, row, confirmMainnet } from '../src/cli.js';

run(async () => {
  const args = parseArgs();
  const { flags } = args;
  const network = pickNetwork(args);
  const net = getNetwork(network);
  const batchSize = Number(flags.batch ?? DEFAULT_BATCH);

  heading(`Minting on ${net.name}`);

  const onEvent = (e) => {
    if (e.phase === 'plan') {
      if (e.recipient) row('recipient', e.recipient);
      if (e.recipients) row('recipients', e.recipients);
      row('to mint', e.quantity);
      row('batches', e.batches);
      if (e.maxSupply) row('supply', `${e.minted} / ${e.maxSupply} already minted`);
      console.log();
    }
    if (e.phase === 'sent') console.log(`  ${String(e.label).padEnd(16)} ${e.hash}`);
    if (e.phase === 'progress') row('minted', `${e.done} / ${e.total}`);
  };

  let result;
  if (flags.recipients) {
    const rows = parseRecipients(await readFile(flags.recipients, 'utf8'));
    const total = rows.reduce((n, r) => n + r.quantity, 0);
    await confirmMainnet(network, flags, `mint ${total} tokens`);
    result = await airdropBatch(network, { rows, address: flags.address, batchSize, onEvent });
  } else {
    await confirmMainnet(network, flags, `mint ${flags.quantity ?? 'the remaining supply'}`);
    result = await airdrop(network, {
      to: flags.to,
      quantity: flags.quantity ? Number(flags.quantity) : undefined,
      address: flags.address,
      batchSize,
      onEvent,
    });
  }

  heading('Minted');
  row('tokens', result.minted);
  row('total supply', result.totalSupply);
  console.log();
});
