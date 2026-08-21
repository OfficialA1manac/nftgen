#!/usr/bin/env node
// Deploy the collection contract.
//
//   node contracts/scripts/deploy.js [network] [options]
//
//   --network <key>            flare | songbird | coston2 | coston (default coston2)
//   --collection <dir>         generated collection directory (auto-detected)
//   --royalty-recipient 0x..   override the manifest value
//   --royalty-bps <n>          override the manifest value
//   --base-uri <uri>           set at deploy instead of after pinning
//   --dry-run                  estimate gas and stop
//   --yes                      skip the mainnet confirmation

import { deploy } from '../src/deploy.js';
import { getNetwork, explorerAddressUrl } from '../src/networks.js';
import { formatNative } from '../src/wallet.js';
import { parseArgs, pickNetwork, bool, run, heading, row, confirmMainnet } from '../src/cli.js';

run(async () => {
  const args = parseArgs();
  const { flags } = args;
  const network = pickNetwork(args);
  const net = getNetwork(network);
  const dryRun = bool(flags['dry-run']);

  heading(`Deploying to ${net.name}`);

  const overrides = {};
  if (flags['royalty-recipient']) overrides.royaltyRecipient = flags['royalty-recipient'];
  if (flags['royalty-bps']) overrides.royaltyBps = Number(flags['royalty-bps']);
  if (flags['base-uri']) overrides.baseTokenURI = flags['base-uri'];
  if (flags['contract-uri']) overrides.contractURI = flags['contract-uri'];
  if (flags.name) overrides.name = flags.name;
  if (flags.symbol) overrides.symbol = flags.symbol;

  let confirmed = dryRun;

  const record = await deploy({
    network,
    collectionDir: flags.collection,
    overrides,
    dryRun,
    onEvent: async (e) => {
      if (e.phase === 'args') {
        row('collection', e.manifestDir);
        row('name', `${e.args.name} (${e.args.symbol})`);
        row('max supply', e.args.maxSupply.toString());
        row('base URI', e.args.baseTokenURI || '(empty - set after pinning)');
        row('royalty', `${e.args.royaltyBps / 100}% to ${e.args.royaltyReceiver}`);
        row('provenance', e.args.provenanceHash);
      }
      if (e.phase === 'estimate') {
        row('deployer', e.address);
        row('gas', `${e.gasLimit.toString()} @ ${(Number(e.gasPrice) / 1e9).toFixed(2)} gwei`);
        row('est. cost', e.costText);
        if (!confirmed) {
          await confirmMainnet(network, flags, 'deploy a contract');
          confirmed = true;
        }
      }
      if (e.phase === 'sent') {
        console.log(`\n  tx ${e.hash}`);
        console.log(`     ${e.url}`);
      }
    },
  });

  if (dryRun) {
    console.log(`\nDry run only - nothing was sent. Estimated ${formatNative(network, record.cost)}.\n`);
    return;
  }

  heading('Deployed');
  row('address', record.address);
  row('block', record.blockNumber);
  row('gas used', Number(record.gasUsed).toLocaleString());
  row('explorer', explorerAddressUrl(network, record.address));
  console.log(`\nNext: node contracts/scripts/verify.js ${network}\n`);
});
