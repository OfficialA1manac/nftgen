#!/usr/bin/env node
// Generate a collection from the command line.
//
//   node packages/core/bin/generate.js --count 20 --cast "Itaru Kurogane,Madoka Rensei" --animated mixed
//
//   --count <n>            how many tokens          (default 10)
//   --cast "A,B,C"         characters to draw from  (default: the full roster)
//   --animated <mode>      true | false | mixed     (default false)
//   --ratio <0..1>         animated share when mixed
//   --seed <string>        deterministic seed
//   --name <string>        collection name
//   --symbol <string>      collection symbol
//   --description <text>   collection description
//   --royalty-bps <n>      royalty in basis points  (max 1000)
//   --royalty-recipient 0x..
//   --external-url <url>
//   --size <px>            still image size         (default 1024)
//   --anim-size <px>       animation size           (default 512)
//   --svg                  also write the raw SVG
//   --apng                 also write an APNG
//   --out <dir>            output root              (default output)
//   --concurrency <n>      render workers, 0 = auto
//   --config <file.json>   JSON config, overridden by any flag given
//   --extra key=value      extra metadata field, repeatable
//   --attr Trait=Value     extra attribute, repeatable
//   --max-quality          2048px stills, 1024px animation, GIF+APNG+SVG
//   --allow-licensed       bypass the trademarked-name guard (not recommended)

import '../src/util/env.js';
import { readFile } from 'node:fs/promises';
import { generateCollection, DEFAULTS } from '../src/generate.js';

const argv = process.argv.slice(2);

/** Collect a repeatable flag: every `--name value` occurrence, in order. */
function multi(name) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === `--${name}` && argv[i + 1] !== undefined) out.push(argv[++i]);
    else if (argv[i].startsWith(`--${name}=`)) out.push(argv[i].slice(name.length + 3));
  }
  return out;
}

function flag(name, fallback) {
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const next = argv[i + 1];
  return next === undefined || next.startsWith('--') ? true : next;
}

function has(name) {
  return argv.includes(`--${name}`);
}

/** `key=value` pairs into an object, with the value JSON-parsed when it can be. */
function pairs(items, sep = '=') {
  const out = {};
  for (const item of items) {
    const at = item.indexOf(sep);
    if (at < 0) throw new Error(`Expected key${sep}value, got "${item}"`);
    const key = item.slice(0, at).trim();
    const raw = item.slice(at + 1).trim();
    try {
      out[key] = JSON.parse(raw);
    } catch {
      out[key] = raw;
    }
  }
  return out;
}

function parseAnimated(value) {
  if (value === undefined) return DEFAULTS.animated;
  if (value === true) return true;
  const v = String(value).toLowerCase();
  if (v === 'mixed') return 'mixed';
  return !/^(0|false|no|off|static)$/.test(v);
}

/** A single-line progress bar that stays on one row in a TTY. */
function progressReporter() {
  const isTty = process.stdout.isTTY;
  let lastPhase = '';

  return (e) => {
    if (e.phase !== lastPhase && !isTty) {
      lastPhase = e.phase;
      console.log(`[${e.phase}] ${e.message}`);
      return;
    }
    lastPhase = e.phase;
    if (!isTty) {
      if (e.phase === 'render' && e.done % 10 === 0) console.log(`  ${e.done}/${e.total}`);
      return;
    }

    const width = 28;
    const ratio = e.total ? e.done / e.total : 0;
    const filled = Math.round(ratio * width);
    const bar = '#'.repeat(filled) + '.'.repeat(width - filled);
    const line = `  [${bar}] ${String(e.done).padStart(4)}/${e.total}  ${e.message}`;
    process.stdout.write(`\r${line.slice(0, (process.stdout.columns ?? 100) - 1).padEnd(60)}`);
    if (e.phase === 'done') process.stdout.write('\n');
  };
}

async function main() {
  const fileConfig = flag('config') ? JSON.parse(await readFile(flag('config'), 'utf8')) : {};

  const config = {
    ...fileConfig,
    ...(flag('count') !== undefined ? { count: Number(flag('count')) } : {}),
    ...(flag('cast') !== undefined ? { characters: String(flag('cast')) } : {}),
    ...(has('animated') ? { animated: parseAnimated(flag('animated')) } : {}),
    ...(flag('ratio') !== undefined ? { animatedRatio: Number(flag('ratio')) } : {}),
    ...(flag('seed') !== undefined ? { seed: String(flag('seed')) } : {}),
    ...(flag('name') !== undefined ? { collectionName: String(flag('name')) } : {}),
    ...(flag('symbol') !== undefined ? { symbol: String(flag('symbol')) } : {}),
    ...(flag('description') !== undefined ? { description: String(flag('description')) } : {}),
    ...(flag('royalty-bps') !== undefined ? { royaltyBps: Number(flag('royalty-bps')) } : {}),
    ...(flag('royalty-recipient') !== undefined ? { royaltyRecipient: String(flag('royalty-recipient')) } : {}),
    ...(flag('external-url') !== undefined ? { externalUrl: String(flag('external-url')) } : {}),
    ...(flag('size') !== undefined ? { imageSize: Number(flag('size')) } : {}),
    ...(flag('anim-size') !== undefined ? { animationSize: Number(flag('anim-size')) } : {}),
    ...(flag('out') !== undefined ? { outDir: String(flag('out')) } : {}),
    ...(flag('concurrency') !== undefined ? { concurrency: Number(flag('concurrency')) } : {}),
  };

  if (has('svg') || has('apng')) {
    config.formats = { ...(fileConfig.formats ?? {}), gif: true, svg: has('svg'), apng: has('apng') };
  }
  if (has('max-quality')) {
    config.imageSize = 2048;
    config.animationSize = 1024;
    config.formats = { gif: true, svg: true, apng: true };
    config.quality = 'max';
  }
  if (has('allow-licensed')) config.allowLicensed = true;

  const extra = pairs(multi('extra'));
  if (Object.keys(extra).length) config.extraFields = { ...(fileConfig.extraFields ?? {}), ...extra };

  const attrs = multi('attr');
  if (attrs.length) {
    config.extraAttributes = [
      ...(fileConfig.extraAttributes ?? []),
      ...Object.entries(pairs(attrs)).map(([trait_type, value]) => ({ trait_type, value })),
    ];
  }

  const merged = { ...DEFAULTS, ...config };
  console.log(`\nNaAnime - generating ${merged.count} token(s)`);
  console.log(`  cast:      ${merged.characters || 'full roster'}`);
  console.log(`  animated:  ${merged.animated}`);
  console.log(`  seed:      ${merged.seed}`);
  console.log(`  output:    ${merged.outDir}\n`);

  const started = Date.now();
  const result = await generateCollection(config, progressReporter());
  const seconds = ((Date.now() - started) / 1000).toFixed(1);

  console.log(`\nDone in ${seconds}s`);
  console.log(`  directory:   ${result.dir}`);
  console.log(`  tokens:      ${result.summary.count} (${result.summary.animated} animated, ${result.summary.static} static)`);
  console.log(`  characters:  ${result.summary.characters.join(', ')}`);
  console.log(`  provenance:  ${result.summary.provenanceHash}`);

  for (const w of result.warnings) console.warn(`  warning: ${w}`);

  console.log('\nNext:');
  console.log('  1. pin the images and metadata      (apps/server UI, or the pin module)');
  console.log('  2. node contracts/scripts/deploy.js coston2');
  console.log('  3. node contracts/scripts/mint.js   coston2 --to 0x...\n');
}

main().catch((err) => {
  console.error(`\n${err.message}\n`);
  process.exit(1);
});
