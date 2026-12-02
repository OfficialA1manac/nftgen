// Render an interactive NFT page (power-player) to video frames, frame-exact.
// The page runs in capture mode (?capture=1): it draws one frame per call at an exact time and
// taps are scripted, so the video matches exactly what people see when they tap.
//
// usage: node scripts/capture-video.mjs PAGE.html OUTDIR --size 2160 --fps 60 --seconds 8 \
//          --taps "1.0:single,3.4:double,6.3:single" [--still 2.9:4096]
//   --still T:PX   also save OUTDIR/still.png rendered at time T with a PX-square canvas
// env CHROME = path to Chrome (default /usr/bin/google-chrome)
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const [page, out] = args;
const size = +opt('size', 2160), fps = +opt('fps', 60), seconds = +opt('seconds', 8);
const taps = (opt('taps', '') || '').split(',').filter(Boolean).map(s => { const [t, k] = s.split(':'); return { t: +t, k }; });
const still = opt('still', null);
mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

async function open(px) {
  const p = await browser.newPage();
  p.on('pageerror', e => { console.error('page error:', e.message); process.exitCode = 1; });
  await p.setViewport({ width: px, height: px, deviceScaleFactor: 1 });
  await p.goto('file://' + resolve(page) + `?capture=1&max=${px}`);
  await p.waitForFunction('window.__ready === true', { timeout: 120000 });
  return p;
}
async function grab(p, ms) {
  const data = await p.evaluate(m => { window.__frame(m); return document.getElementById('c').toDataURL('image/png'); }, ms);
  return Buffer.from(data.split(',')[1], 'base64');
}

// video frames: the clock steps at exactly 1/fps; scripted taps fire at their times
{
  const p = await open(size);
  const N = Math.round(seconds * fps);
  let ti = 0;
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const ms = (i / fps) * 1000;
    while (ti < taps.length && taps[ti].t * 1000 <= ms) {
      await p.evaluate(k => (k === 'double' ? window.__double() : window.__single()), taps[ti].k); ti++;
    }
    writeFileSync(`${out}/f${String(i).padStart(4, '0')}.png`, await grab(p, ms));
    if (i % 30 === 0) console.log(`frame ${i}/${N}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  await p.close();
}

// optional big still: replay the taps up to T, render at the requested size
if (still) {
  const [T, px] = still.split(':').map(Number);
  const p = await open(px);
  let ti = 0;
  for (let ms = 0; ms <= T * 1000; ms += 1000 / 30) {
    while (ti < taps.length && taps[ti].t * 1000 <= ms) {
      await p.evaluate(k => (k === 'double' ? window.__double() : window.__single()), taps[ti].k); ti++;
    }
    await p.evaluate(m => window.__frame(m), ms);
  }
  writeFileSync(`${out}/still.png`, await grab(p, T * 1000));
  await p.close();
}
await browser.close();
console.log('done', out);
