#!/usr/bin/env node
// Pre-generate the Genesis sets: one collection per target network, two
// animated 1-of-1 tokens each (Itaru Kurogane + Madoka Rensei), max quality.
//
//   npm run prepare-sets [-- --force] [--networks coston2,songbird]
//
// Re-running is a no-op for collections that already exist unless --force,
// which drops their (unminted) registry rows and regenerates.

import '../packages/core/src/util/env.js';
import { existsSync, rmSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { generateCollection, openRegistry, slugifyName } from '@naanime/core';

const RECIPIENT = process.env.RECIPIENT ?? process.env.ROYALTY_RECIPIENT ?? '0x78993B71051de91C2D2595BC3475F07748927dc0';
const CAST = ['Itaru Kurogane', 'Madoka Rensei'];
const NETWORKS = { coston2: 'Coston2', songbird: 'Songbird', flare: 'Flare' };

const argv = process.argv.slice(2);
const force = argv.includes('--force');
const ni = argv.indexOf('--networks');
const only = (ni === -1 ? '' : argv[ni + 1] ?? '').split(',').filter(Boolean);
const targets = Object.keys(NETWORKS).filter((n) => !only.length || only.includes(n));

const registry = openRegistry();
const bar = (done, total) => `[${'#'.repeat(Math.round((done / total) * 20)).padEnd(20, '.')}] ${done}/${total}`;

for (const network of targets) {
  const label = NETWORKS[network];
  const collectionName = `NaAnime ${label} Genesis`;
  const slug = slugifyName(collectionName);
  const dir = join('output', slug);

  if (existsSync(join(dir, 'manifest.json')) && !force) {
    console.log(`\n${collectionName}: already generated at ${dir} (use --force to redo)`);
    continue;
  }
  if (existsSync(dir)) {
    if (registry.getCollection(slug)) registry.forgetCollection(slug); // throws if minted
    rmSync(dir, { recursive: true, force: true });
  }

  console.log(`\n${collectionName}  ->  ${dir}`);
  const t0 = Date.now();
  const result = await generateCollection({
    count: CAST.length,
    characters: CAST.join(','),
    animated: true,
    seed: `naanime-${network}-genesis-1`,
    collectionName,
    symbol: 'NAAN',
    description:
      `NaAnime ${label} Genesis - two original, animated 1-of-1 anime characters born on the ${label} network. ` +
      'Every trait, frame and palette is generated from a published seed; the DNA and image hash of each token ' +
      'are unique across every NaAnime collection on every chain.',
    externalUrl: 'https://naanime.art',
    royaltyBps: 500,
    royaltyRecipient: RECIPIENT,
    imageSize: 2048,
    animationSize: 1024,
    formats: { gif: true, apng: true, svg: true },
    quality: 'max',
    generation: 1,
    extraFields: {
      collection: collectionName,
      network,
      edition: 'Genesis',
      series: 'NaAnime Genesis 2026',
      license: 'CC BY-NC 4.0 - original NaAnime characters, not affiliated with any franchise',
    },
    extraAttributes: [
      { trait_type: 'Network', value: label },
      { trait_type: 'Edition', value: 'Genesis' },
      { trait_type: 'Quality', value: 'Max 2048/1024' },
      { display_type: 'number', trait_type: 'Edition Size', value: CAST.length },
    ],
  }, (p) => {
    if (p.phase === 'render') process.stdout.write(`\r  ${bar(p.done, p.total)} ${p.message}`.padEnd(90));
  });
  process.stdout.write('\n');

  console.log(`  done in ${((Date.now() - t0) / 1000).toFixed(1)}s  provenance ${result.summary.provenanceHash}`);
  for (const w of result.warnings) console.log(`  warning: ${w}`);

  await mkdir('contracts/recipients', { recursive: true });
  await writeFile(
    join('contracts/recipients', `${network}.txt`),
    `# ${collectionName} airdrop\n# address,quantity\n${RECIPIENT},${CAST.length}\n`,
  );
}

const s = registry.stats();
console.log(`\nRegistry: ${s.tokens} tokens, ${s.uniqueDna} unique DNA, ${s.uniqueImages} unique images across ${s.collections} collections.`);
if (s.uniqueDna !== s.tokens || s.uniqueImages !== s.tokens) {
  console.error('UNIQUENESS VIOLATION - investigate before shipping.');
  process.exit(1);
}
registry.close();
