#!/usr/bin/env node
// Front-facing character sheet: full body + head close-up + palette.
//   node scripts/character-front.js <characterId> [out.png] [widthPx]

import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { sanitizeSvg } from '../packages/core/src/render/raster.js';
import { drawFront, FRONT_DEFS } from '../packages/core/src/art/front.js';
import { CHARACTERS } from '../packages/core/src/art/characters.js';
import { css, hsl } from '../packages/core/src/util/color.js';

const [, , id = 'kurogane-rai', out = `/tmp/front-${id}.png`, width = '3600'] = process.argv;
const ch = CHARACTERS[id];
if (!ch) throw new Error(`unknown character ${id}`);
const st = { ...ch.style, ...(ch.front ?? {}) };
const fig = drawFront(st);
const esc = (x) => String(x).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const hue = st.auraHue ?? 0;

const sw = ch.palette.map(([label, c], i) => `<g transform="translate(${1080 + (i % 2) * 340} ${1050 + Math.floor(i / 2) * 110})"><rect width="76" height="76" rx="12" fill="${css(c)}" stroke="#0002" stroke-width="2"/><text x="96" y="50" font-size="32" fill="#333">${esc(label)}</text></g>`).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1800 1500">
<defs>${FRONT_DEFS}<radialGradient id="bg" cx=".3" cy=".45" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e6e4e0"/></radialGradient>
<clipPath id="headclip"><rect x="1080" y="200" width="640" height="640" rx="24"/></clipPath></defs>
<rect width="1800" height="1500" fill="url(#bg)"/>
<ellipse cx="500" cy="1458" rx="190" ry="20" fill="#000" opacity=".12"/>
<g>${fig}</g>
<rect x="1080" y="200" width="640" height="640" rx="24" fill="#f4f2ee" stroke="#d8d4ce" stroke-width="3"/>
<g clip-path="url(#headclip)"><g transform="translate(1400 520) scale(3.3) translate(-500 -150)">${fig}</g></g>
<g font-family="DejaVu Sans">
<text x="1080" y="110" font-size="64" font-weight="700" fill="#1a1a1a">${esc(ch.name)}</text>
<text x="1080" y="164" font-size="30" fill="#666">${esc(ch.role)} · ${esc(ch.scene)}</text>
<text x="1080" y="900" font-size="34" font-weight="700" fill="#222">Power: ${esc(ch.power.name)}</text>
${(() => { const w = ch.power.desc.split(' '); const lines = ['']; for (const x of w) { if ((lines.at(-1) + ' ' + x).length > 46) lines.push(x); else lines[lines.length - 1] = (lines.at(-1) + ' ' + x).trim(); } return lines.map((l, i) => `<text x="1080" y="${946 + i * 36}" font-size="28" fill="#666">${esc(l)}</text>`).join(''); })()}
${sw}</g>
</svg>`;
const fonts = ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'];
writeFileSync(out, new Resvg(sanitizeSvg(svg), { fitTo: { mode: 'width', value: Number(width) }, font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: 'DejaVu Sans' } }).render().asPng());
console.log(out);
