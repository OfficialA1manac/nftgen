#!/usr/bin/env node
// Contact-sheet preview: renders a grid of tokens into one PNG so a whole
// batch can be eyeballed at once.
//
//   node packages/core/bin/sheet.js [count] [seed] [--animated] [--cast "A,B"]

import { writeFileSync, mkdirSync } from 'node:fs';
import { resolveCast } from '../src/traits/characters.js';
import { rollCollection } from '../src/traits/roll.js';
import { renderSVG } from '../src/art/scene.js';
import { rasterize } from '../src/render/raster.js';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const count = Number(argv.find((a) => /^\d+$/.test(a)) ?? 9);
const seed = flag('seed', 'sheet-1');
const animated = argv.includes('--animated');
const t = Number(flag('t', 0));
const cast = resolveCast(flag('cast', ''));

const tokens = rollCollection({ cast, count, seedBase: seed, animated });
const cols = Math.ceil(Math.sqrt(count));
const rows = Math.ceil(count / cols);

const cells = tokens.map((tk, i) => {
  const svg = renderSVG(tk, { t, size: 1000 })
    .replace(/^<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '');
  return `<g transform="translate(${(i % cols) * 1000} ${Math.floor(i / cols) * 1000})">${svg}</g>`;
});

const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * 1000}" height="${rows * 1000}" viewBox="0 0 ${cols * 1000} ${rows * 1000}">${cells.join('')}</svg>`;

mkdirSync('output/preview', { recursive: true });
const out = `output/preview/sheet-${seed}.png`;
writeFileSync(out, rasterize(sheet, Math.min(cols * 420, 1600)).png);

for (const tk of tokens) {
  console.log(
    String(tk.index).padStart(3),
    tk.character.name.padEnd(18),
    Object.values(tk.traits).map((o) => o.name).join(' / '),
  );
}
console.log('\nwrote', out);
