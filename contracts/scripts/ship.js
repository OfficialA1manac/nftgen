#!/usr/bin/env node
// Ship a collection to one network - or all three - in a single command.
//
//   node contracts/scripts/ship.js --network coston2 [--to 0x..] [--freeze] [--dry-run]
//   node contracts/scripts/ship.js --all [--yes]         coston2 (frozen) -> songbird -> flare
//
//   --network <key>        coston2 | songbird | flare
//   --all                  run every target network in order; stops at the first failure
//   --collection <dir>     defaults to output/naanime-<network>*
//   --to 0x..              airdrop recipient (default: RECIPIENT / ROYALTY_RECIPIENT from .env)
//   --quantity <n>         tokens to airdrop (default: whole collection)
//   --freeze               freeze metadata after minting (irreversible)
//   --pin vault|pinata|kubo  hosting provider (default vault: free, content-addressed, no account)
//   --public-url <url>     vault public base (or VAULT_PUBLIC_URL), e.g. https://<you>.github.io/<repo>
//   --vault-remote <git>   push vault/site there before deploying (or VAULT_GIT_REMOTE)
//   --allow-local          let token URIs point at the local gateway (testing only)
//   --skip-verify          do not submit source to the explorer
//   --dry-run              plan and estimate only - nothing is pinned or sent
//   --yes                  skip the mainnet confirmation prompt

import { parseArgs, pickNetwork, bool, run, heading, row, confirmMainnet, fail } from '../src/cli.js';
import { ship } from '../src/ship.js';
import { TARGET_NETWORKS, getNetwork } from '../src/networks.js';

const DEFAULT_RECIPIENT = '0x78993B71051de91C2D2595BC3475F07748927dc0';

function logger() {
  let lastStep = null;
  return (e) => {
    if (e.step !== lastStep && e.step !== 'done') { heading(`[${e.network}] ${e.step}`); lastStep = e.step; }
    switch (e.phase) {
      case 'plan': {
        const rows = e.plan ?? { recipient: e.recipient, quantity: e.quantity, minted: e.minted, batches: e.batches };
        for (const [k, v] of Object.entries(rows)) if (v !== undefined) row(k, Array.isArray(v) ? (v.join(', ') || '-') : String(v));
        break;
      }
      case 'dry-run':
        row('deploy estimate', e.estimate.error ? `ERROR ${e.estimate.error}` : `${e.estimate.gas} gas ~ ${e.estimate.cost}`);
        break;
      case 'skip': row('skipped', 'already done' + (e.cid ? ` (${e.cid})` : e.address ? ` (${e.address})` : '')); break;
      case 'not-requested': row('freeze', 'not requested (use --freeze)'); break;
      case 'pinned': row('set / cid', `${e.cid}  (${e.files} files, ${(e.bytes / 1024).toFixed(0)} KB)`); if (e.url) row('url', e.url); break;
      case 'exported': row('site', e.dir); break;
      case 'repo-created': row('github repo', `${e.url} (created)`); break;
      case 'repo-exists': row('github repo', e.url); break;
      case 'pages': row('public url', e.publicUrl); break;
      case 'pushed': row('pushed', `${e.remote} (${e.branch})`); break;
      case 'manual': row('publish', `${e.hint}: ${e.site}`); break;
      case 'verified': row('host check', `OK - ${e.bytes} bytes match at ${e.url}`); break;
      case 'estimate': row('gas', `${e.gasLimit} @ ${(Number(e.gasPrice) / 1e9).toFixed(1)} gwei = ${e.costText}`); break;
      case 'sent': row('tx', e.url ?? e.hash); break;
      case 'mined': row('mined', `${e.label ?? e.method ?? ''} gas ${e.gasUsed}`); break;
      case 'queued': row('verify', `queued ${e.guid}`); break;
      case 'poll': row('verify', e.result); break;
      case 'already': row('verify', 'already verified'); break;
      case 'failed': row('FAILED', e.error); break;
      case 'done': {
        if (!e.summary) { row('done', e.record?.address ?? ''); break; }
        const s = e.summary;
        heading(`[${s.network}] shipped`);
        row('contract', s.contract);
        row('explorer', s.explorer);
        row('recipient', s.recipient);
        row('tokens', s.tokens.map((t) => `#${t.id}`).join(', '));
        for (const t of s.tokens) row(`  #${t.id}`, t.url);
        row('base URI', s.baseTokenURI);
        row('verified', s.verified ? 'yes' : 'no (re-run later: npm run contracts:verify -- ' + s.network + ')');
        row('frozen', s.frozen ? 'yes' : 'no');
        row('tokenURI(1)', s.check.tokenURI ?? '-');
        row('metadata', s.check.metadataValid ? `valid via ${s.check.gateway}` : `UNCHECKED: ${s.check.errors.join('; ')}`);
        break;
      }
      default:
        if (e.phase !== 'start') row(e.phase, JSON.stringify(e, (k, v) => (typeof v === 'bigint' ? v.toString() : v)).slice(0, 160));
    }
  };
}

run(async () => {
  const args = parseArgs();
  const { flags } = args;
  const to = flags.to ?? process.env.RECIPIENT ?? process.env.ROYALTY_RECIPIENT ?? DEFAULT_RECIPIENT;
  const dryRun = bool(flags['dry-run']);
  const common = {
    to,
    quantity: flags.quantity ? Number(flags.quantity) : undefined,
    pinner: flags.pin,
    publicUrl: flags['public-url'],
    vaultRemote: flags['vault-remote'],
    allowLocalUrls: bool(flags['allow-local']),
    skipVerify: bool(flags['skip-verify']),
    dryRun,
    collectionDir: flags.collection,
    onEvent: logger(),
  };

  const networks = bool(flags.all) ? TARGET_NETWORKS : [pickNetwork(args)];
  const results = [];

  for (const network of networks) {
    // In --all mode the testnet run is the gate and gets frozen; mainnets stay
    // mutable unless --freeze is given explicitly.
    const freeze = bool(flags.freeze) || (bool(flags.all) && getNetwork(network).testnet);
    if (!dryRun) await confirmMainnet(network, flags, `pin, deploy, mint${freeze ? ' and freeze' : ''}`);
    try {
      results.push(await ship({ ...common, network, freeze }));
    } catch (err) {
      fail(`[${network}] ${err.message}\n\nFix the cause and re-run the same command - completed steps are skipped.`);
    }
  }

  if (dryRun) console.log('\nDry run only - nothing was pinned or sent.\n');
  else console.log(`\n${results.length} network(s) shipped. Ledger: npm run registry -- list\n`);
});
