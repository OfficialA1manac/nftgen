#!/usr/bin/env node
// Token registry CLI.
//
//   npm run registry -- stats                      totals + per-network / per-character breakdown
//   npm run registry -- list [--network x] [--collection slug]
//   npm run registry -- deployments
//   npm run registry -- events [--limit 50]
//   npm run registry -- export [--out file.json|file.csv]
//   npm run registry -- forget <slug>              drop an unminted collection's rows

import '../packages/core/src/util/env.js';
import { writeFile } from 'node:fs/promises';
import { openRegistry, DEFAULT_DB_PATH } from '@naanime/core';

const argv = process.argv.slice(2);
const cmd = argv.find((a) => !a.startsWith('--')) ?? 'stats';
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  if (i !== -1) return argv[i + 1] ?? true;
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  return eq ? eq.slice(name.length + 3) : undefined;
};

const reg = openRegistry();

function table(rows, cols) {
  if (!rows.length) { console.log('  (none)'); return; }
  const widths = cols.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c] ?? '').length)));
  const line = (r) => cols.map((c, i) => String(r[c] ?? '').padEnd(widths[i])).join('  ');
  console.log('  ' + line(Object.fromEntries(cols.map((c) => [c, c]))));
  console.log('  ' + widths.map((w) => '-'.repeat(w)).join('  '));
  for (const r of rows) console.log('  ' + line(r));
}

switch (cmd) {
  case 'stats': {
    const s = reg.stats();
    console.log(`\nRegistry ${DEFAULT_DB_PATH}\n`);
    console.log(`  collections   ${s.collections}`);
    console.log(`  tokens        ${s.tokens}  (${s.animated} animated)`);
    console.log(`  unique DNA    ${s.uniqueDna}${s.uniqueDna === s.tokens ? '  OK - every token is a 1-of-1' : '  MISMATCH'}`);
    console.log(`  unique images ${s.uniqueImages}`);
    console.log(`  deployments   ${s.deployments}`);
    console.log(`  minted        ${s.minted}`);
    if (s.byNetwork.length) { console.log('\n  by network'); table(s.byNetwork, ['network', 'minted']); }
    if (s.byCharacter.length) { console.log('\n  by character'); table(s.byCharacter, ['character', 'tokens']); }
    if (s.byTier.length) { console.log('\n  by tier'); table(s.byTier, ['tier', 'tokens']); }
    console.log();
    break;
  }
  case 'list': {
    const rows = reg.listTokens({ network: flag('network'), collectionSlug: flag('collection') })
      .map((t) => ({ ...t, anim: t.animated ? 'gif' : 'png', tx: t.txHash ? t.txHash.slice(0, 12) + '…' : '' }));
    console.log();
    table(rows, ['collectionSlug', 'tokenId', 'characterName', 'rarityTier', 'anim', 'dnaHash', 'network', 'contract', 'tx', 'status']);
    console.log();
    break;
  }
  case 'deployments': {
    console.log();
    table(reg.listDeployments(), ['network', 'contract', 'collectionSlug', 'baseTokenURI', 'verified', 'frozen', 'deployedAt']);
    console.log();
    break;
  }
  case 'events': {
    console.log();
    table(reg.recentEvents(Number(flag('limit')) || 50), ['id', 'at', 'kind', 'network', 'ref', 'detail']);
    console.log();
    break;
  }
  case 'export': {
    const out = flag('out') ?? 'naanime-ledger.json';
    const body = out.endsWith('.csv') ? reg.exportCsv() : JSON.stringify(reg.exportJson(), null, 2);
    await writeFile(out, body);
    console.log(`wrote ${out}`);
    break;
  }
  case 'forget': {
    const slug = argv[argv.indexOf('forget') + 1];
    if (!slug || slug.startsWith('--')) { console.error('usage: registry forget <slug>'); process.exit(1); }
    reg.forgetCollection(slug);
    console.log(`forgot ${slug}`);
    break;
  }
  default:
    console.error(`unknown command "${cmd}" - use stats | list | deployments | events | export | forget`);
    process.exit(1);
}
reg.close();
