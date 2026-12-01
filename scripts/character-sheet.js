#!/usr/bin/env node
// Character design sheet: one fighter, full body, three poses + palette.
//   node scripts/character-sheet.js <characterId> [out.png] [size]
// Uses the real figure renderer, so what is approved here is what animates.

import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { sanitizeSvg } from '../packages/core/src/render/raster.js';
import { solvePose } from '../packages/core/src/art/rig.js';
import { drawStick, stickSkeleton } from '../packages/core/src/art/stick.js';
import { css, hsl } from '../packages/core/src/util/color.js';
import { CHARACTERS } from '../packages/core/src/art/characters.js';

const [, , id = 'kurogane-rai', out = `/tmp/sheet-${id}.png`, size = '2400'] = process.argv;
const ch = CHARACTERS[id];
if (!ch) throw new Error(`unknown character ${id}; known: ${Object.keys(CHARACTERS).join(', ')}`);

const base = { root: [0, 8], lean: 6, head: -3, fF: [50, 0], fB: [-58, 0], hF: [86, -8], hB: [118, 14], handF: 'fist', handB: 'fist', face: {} };
const esc = (x) => String(x).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function figure(poseOver, faceOver = {}) {
  const sk = stickSkeleton(ch.scale ?? 1);
  const pose = { ...base, ...poseOver };
  const J = solvePose(pose, sk);
  J.bend = pose.bend ?? pose.lean * 0.5;
  return drawStick({ st: ch.style, sk, J, prevJ: null, pose, vel: { x: 0, y: 0 }, t: 0.15, face: { ...pose.face, ...faceOver }, glow: pose.glow ?? 0 });
}

const panels = [
  ['Standing', figure(ch.poses.stand)],
  ['Guard', figure(ch.poses.guard)],
  [ch.power.name, figure(ch.poses.power, { glow: 1 })],
];
const hue = ch.style.auraHue ?? 0;
const swatches = ch.palette.map(([label, c], i) =>
  `<g transform="translate(${140 + i * 330} 1420)"><rect width="70" height="70" rx="10" fill="${css(c)}" stroke="#0003" stroke-width="2"/><text x="90" y="46" font-size="30" fill="#333">${esc(label)}</text></g>`).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${Math.round(size * 1560 / 3000)}" viewBox="0 0 3000 1560">
<defs><filter id="glow-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
<radialGradient id="pg" cx=".5" cy=".6" r=".55"><stop offset="0" stop-color="${css(hsl(hue, 90, 60))}" stop-opacity=".35"/><stop offset="1" stop-color="${css(hsl(hue, 90, 60))}" stop-opacity="0"/></radialGradient></defs>
<rect width="3000" height="1560" fill="#ecebe8"/>
${panels.map(([label, g], i) => `<g transform="translate(${i * 1000} 220)">
  ${i === 2 ? '<ellipse cx="500" cy="560" rx="420" ry="520" fill="url(#pg)"/>' : ''}
  <ellipse cx="500" cy="924" rx="200" ry="22" fill="#000" opacity=".15"/>
  <g transform="translate(500 918) scale(1.42) translate(-460 -918)">${g}</g>
  <text x="500" y="1010" text-anchor="middle" font-family="DejaVu Sans" font-size="38" fill="#444">${esc(label)}</text>
</g>`).join('')}
<rect width="3000" height="200" fill="#ecebe8"/>
<text x="80" y="110" font-family="DejaVu Sans" font-size="78" font-weight="700" fill="#1a1a1a">${esc(ch.name)}</text>
<text x="80" y="170" font-family="DejaVu Sans" font-size="36" fill="#555">${esc(ch.role)} · Scene: ${esc(ch.scene)} · Power: ${esc(ch.power.name)}</text>
<line x1="80" y1="1370" x2="2920" y2="1370" stroke="#ccc" stroke-width="3"/>
<g font-family="DejaVu Sans">${swatches}</g>
<text x="2920" y="1530" text-anchor="end" font-family="DejaVu Sans" font-size="28" fill="#777">${esc(ch.power.desc)}</text>
</svg>`;
const fonts = ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'];
writeFileSync(out, new Resvg(sanitizeSvg(svg), { fitTo: { mode: 'width', value: Number(size) }, font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: 'DejaVu Sans' } }).render().asPng());
console.log(out);
