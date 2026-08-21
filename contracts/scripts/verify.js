#!/usr/bin/env node
// Verify the deployed source on the network's Blockscout explorer.
//
//   node contracts/scripts/verify.js [network] [--address 0x..]

import { verify } from '../src/verify.js';
import { getNetwork } from '../src/networks.js';
import { parseArgs, pickNetwork, run, heading, row } from '../src/cli.js';

run(async () => {
  const args = parseArgs();
  const network = pickNetwork(args);
  const net = getNetwork(network);

  heading(`Verifying on ${net.name}`);

  const result = await verify({
    network,
    address: args.flags.address,
    onEvent: (e) => {
      if (e.phase === 'already') row('status', 'already verified');
      if (e.phase === 'submit') row('address', e.address);
      if (e.phase === 'queued') row('guid', e.guid);
      if (e.phase === 'poll') row('polling', e.result);
    },
  });

  heading(result.status === 'verified' ? 'Verified' : 'Nothing to do');
  row('address', result.address);
  row('explorer', result.url);
  console.log();
});
