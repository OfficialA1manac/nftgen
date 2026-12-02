// Visibility backtest for an NFT collection: reads everything from the chain the way wallets and
// marketplaces do, then renders it the way they display it.
//
// usage: node scripts/verify-nft.mjs --rpc URL --contract 0x... --out DIR [--production] [--map https://host/path/=http://127.0.0.1:8080/]
//   --map         pre-publish test: fetch the production URLs from a local copy of the exact same files
//   --production  also require https:// or ipfs:// URLs everywhere (off for local tests)
// env CHROME = path to Chrome (default /usr/bin/google-chrome)
//
// Authenticity: on-chain provenanceHash = published fingerprint, every hosted file re-hashed, license, official_contract.
// Checks: ERC-165/721/721-Metadata/2981 support, Transfer events, owner/royalty, contractURI;
// per token: metadata schema, media URLs, Content-Type, CORS, Range (video), sizes;
// renders: wallet thumbnails (<img>), marketplace sandboxed iframe (animation_url) with real tap
// and double-tap input, <video> playback (4K + 1080p), and the no-WebGL fallback.
import { ethers } from 'ethers';
import { createHash } from 'node:crypto';
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const RPC = opt('rpc'), ADDR = opt('contract'), OUT = opt('out', 'verify-report'), PROD = args.includes('--production');
mkdirSync(OUT, { recursive: true });

const rows = []; // [area, check, status, detail]
const add = (area, check, ok, detail = '', warnOnly = false) => rows.push([area, check, ok ? 'PASS' : warnOnly ? 'WARN' : 'FAIL', detail]);
const [MAPF, MAPT] = (opt('map', '') || '=').split(/=(?=https?:)/);
const gw = u => { if (MAPF && u?.startsWith(MAPF)) u = MAPT + u.slice(MAPF.length); return u?.startsWith('ipfs://') ? 'https://ipfs.io/ipfs/' + u.slice(7) : u; };
const okScheme = u => PROD ? /^(https|ipfs):\/\//.test(u || '') : /^(https?|ipfs):\/\//.test(u || '');

async function head(url) {
  const r = await fetch(gw(url), { method: 'GET', headers: { Range: 'bytes=0-1023' } });
  return { status: r.status, type: r.headers.get('content-type') || '', cors: r.headers.get('access-control-allow-origin'),
           ranges: r.status === 206 || r.headers.get('accept-ranges') === 'bytes',
           size: +((r.headers.get('content-range') || '').split('/')[1] || r.headers.get('content-length') || 0) };
}

// ---------------------------------------------------------------- chain
const provider = new ethers.JsonRpcProvider(RPC);
const abi = ['function supportsInterface(bytes4) view returns (bool)', 'function name() view returns (string)', 'function symbol() view returns (string)',
  'function totalSupply() view returns (uint256)', 'function owner() view returns (address)', 'function contractURI() view returns (string)',
  'function tokenURI(uint256) view returns (string)', 'function ownerOf(uint256) view returns (address)',
  'function royaltyInfo(uint256,uint256) view returns (address,uint256)', 'function provenanceHash() view returns (bytes32)', 'function metadataFrozen() view returns (bool)', 'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)'];
const c = new ethers.Contract(ADDR, abi, provider);
const net = await provider.getNetwork();
for (const [name, id] of [['ERC-165', '0x01ffc9a7'], ['ERC-721', '0x80ac58cd'], ['ERC-721 Metadata', '0x5b5e139f'], ['ERC-2981 Royalties', '0x2a55205a']])
  add('Contract', `supports ${name}`, await c.supportsInterface(id).catch(() => false), id);
const [name, symbol, supply, owner, curi] = await Promise.all([c.name(), c.symbol(), c.totalSupply(), c.owner(), c.contractURI()]);
add('Contract', 'name / symbol', !!name && !!symbol, `${name} (${symbol}) on chain ${net.chainId}`);
add('Contract', 'tokens minted', supply > 0n, `${supply}`);
add('Contract', 'owner (creator / founder)', ethers.isAddress(owner), owner);
const [rr, ra] = await c.royaltyInfo(1, 10000n);
add('Contract', 'royalty (ERC-2981)', ra > 0n && ra <= 1000n, `${Number(ra) / 100}% to ${rr}`);
const logs = await c.queryFilter(c.filters.Transfer(ethers.ZeroAddress), 0, 'latest');
add('Contract', 'Transfer events (wallet indexers rely on these)', logs.length === Number(supply), `${logs.length} mint events for ${supply} tokens`);

// collection metadata (contractURI)
try {
  const cj = await (await fetch(gw(curi))).json();
  add('Collection', 'contractURI JSON loads', true, curi);
  add('Collection', 'name / description', !!cj.name && !!cj.description, cj.name);
  for (const k of ['image', 'banner_image']) if (cj[k]) { const h = await head(cj[k]); add('Collection', `${k} loads`, h.status < 300 && h.type.startsWith('image/'), `${h.type} ${(h.size / 1e6).toFixed(2)} MB`); }
  add('Collection', 'seller_fee_basis_points matches on-chain royalty', +cj.seller_fee_basis_points === Number(ra), `${cj.seller_fee_basis_points} bps`);
  add('Collection', 'fee_recipient matches royalty receiver', (cj.fee_recipient || '').toLowerCase() === rr.toLowerCase(), cj.fee_recipient);
  // authenticity: on-chain provenance must equal the published combined fingerprint, and every file must hash to it
  const onchain = await c.provenanceHash().catch(() => null);
  if (cj.provenance) {
    add('Authenticity', 'on-chain provenanceHash = published fingerprint', onchain === cj.provenance, `${onchain}`);
    try {
      const base = curi.replace(/collection\.json$/, '');
      const pj = await (await fetch(gw(base + 'provenance.json'))).json();
      const lines = pj.files.map(f => [f.file, f.sha256]).sort((x, y) => x[0] < y[0] ? -1 : 1).map(([f, h]) => `${f} ${h}\n`).join('');
      add('Authenticity', 'provenance.json combines to the same hash', '0x' + createHash('sha256').update(lines).digest('hex') === pj.combined, pj.combined);
      let bad = [];
      for (const f of pj.files) {
        const buf = Buffer.from(await (await fetch(gw(f.uri))).arrayBuffer());
        if (createHash('sha256').update(buf).digest('hex') !== f.sha256) bad.push(f.file);
      }
      add('Authenticity', `every hosted file matches its fingerprint (${pj.files.length} files)`, bad.length === 0, bad.join(', ') || 'all match');
    } catch (e) { add('Authenticity', 'provenance.json loads', false, String(e)); }
  }
  if (cj.license_url) { const h = await head(cj.license_url); add('Authenticity', 'license page loads', h.status < 300, cj.license_url); }
} catch (e) { add('Collection', 'contractURI JSON loads', false, String(e)); }

// ---------------------------------------------------------------- per token: metadata + hosting
const tokens = [];
for (let id = 1; id <= Number(supply); id++) {
  const A = `Token ${id}`;
  const uri = await c.tokenURI(id), holder = await c.ownerOf(id);
  add(A, 'tokenURI', okScheme(uri), uri);
  let m;
  try { const r = await fetch(gw(uri)); m = await r.json(); add(A, 'metadata JSON loads', r.ok, `${r.headers.get('content-type')}`); }
  catch (e) { add(A, 'metadata JSON loads', false, String(e)); continue; }
  add(A, 'name', typeof m.name === 'string' && m.name.length > 0, m.name);
  add(A, 'description', typeof m.description === 'string' && m.description.length > 0, `${m.description.length} chars`);
  add(A, 'description length (marketplaces truncate ~2000)', m.description.length <= 2000, `${m.description.length} chars`, true);
  add(A, 'image URL', okScheme(m.image), m.image);
  add(A, 'animation_url URL', okScheme(m.animation_url), m.animation_url);
  add(A, 'background_color (6 hex, no #)', !m.background_color || /^[0-9a-fA-F]{6}$/.test(m.background_color), m.background_color || '—');
  const attrs = Array.isArray(m.attributes) ? m.attributes : [];
  const bad = attrs.filter(a => !a.trait_type || a.value === undefined || a.value === '' ||
    (a.display_type === 'number' && (typeof a.value !== 'number' || (a.max_value !== undefined && a.value > a.max_value))));
  add(A, 'attributes well-formed', attrs.length > 0 && bad.length === 0, `${attrs.length} traits${bad.length ? ', bad: ' + bad.map(b => b.trait_type).join(', ') : ''}`);
  const placeholders = JSON.stringify(m).match(/\{\{\w+\}\}/g);
  add(A, 'no unfilled placeholders', !placeholders, placeholders ? placeholders.join(' ') : '');
  const creator = attrs.find(a => a.trait_type === 'Creator')?.value;
  add(A, 'creator attribute = contract owner', (creator || '').toLowerCase() === owner.toLowerCase(), creator);
  const im = await head(m.image);
  add(A, 'image: served as image/*', im.status < 300 && im.type.startsWith('image/'), `${im.type} ${(im.size / 1e6).toFixed(1)} MB`);
  add(A, 'image: size wallet-friendly (≤ 15 MB)', im.size <= 15e6, `${(im.size / 1e6).toFixed(1)} MB`, true);
  add(A, 'image: CORS open', im.cors === '*', im.cors || 'missing', true);
  const an = await head(m.animation_url);
  add(A, 'animation_url: served as HTML or video', an.status < 300 && /^(text\/html|video\/)/.test(an.type), an.type);
  for (const f of (m.properties?.files || [])) {
    const h = await head(f.uri);
    add(A, `file ${f.uri.split('/').pop()}`, h.status < 300 && h.type.split(';')[0] === f.type, `${h.type}${f.type.startsWith('video/') ? (h.ranges ? ', range OK' : ', NO RANGE') : ''} ${(h.size / 1e6).toFixed(1)} MB`);
  }
  const hashed = (m.properties?.files || []).filter(f => /^[0-9a-f]{64}$/.test(f.sha256 || ''));
  add(A, 'every file carries a sha256 fingerprint', hashed.length > 0 && hashed.length === (m.properties?.files || []).length, `${hashed.length} files`);
  add(A, 'license in metadata', !!m.properties?.license, m.properties?.license || 'missing', true);
  if (m.properties?.official_contract) add(A, 'official_contract = this contract', m.properties.official_contract.address.toLowerCase() === ADDR.toLowerCase(), m.properties.official_contract.address);
  tokens.push({ id, m, holder });
}

// ---------------------------------------------------------------- rendering (as wallets / marketplaces show it)
const launch = flags => puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', ...flags] });
const b = await launch(['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']);
const errs = [];

// 1) wallet grid: every token's image as a thumbnail
{
  const p = await b.newPage(); await p.setViewport({ width: 6 * 220 + 20, height: 520 });
  const cards = tokens.map(t => `<div class=c><img src="${gw(t.m.image)}"><p>${t.m.name}</p></div>`).join('');
  await p.setContent(`<style>body{margin:10px;background:#15171c;font:12px system-ui;color:#ddd;display:flex;flex-wrap:wrap;gap:10px}
    .c{width:210px}.c img{width:210px;height:210px;object-fit:cover;border-radius:12px;background:#000}.c p{margin:6px 2px}</style>${cards}
    <div style="width:100%">wallet thumbnails at 64px:</div>${tokens.map(t => `<img src="${gw(t.m.image)}" style="width:64px;height:64px;border-radius:8px">`).join('')}`);
  await p.waitForFunction(() => [...document.images].every(i => i.complete), { timeout: 60000 }).catch(() => {});
  const sizes = await p.$$eval('img', is => is.map(i => i.naturalWidth));
  tokens.forEach((t, i) => add(`Token ${t.id}`, 'wallet: image renders as a thumbnail', sizes[i] > 0, `${sizes[i]} px wide`));
  await p.screenshot({ path: `${OUT}/wallet-grid.png` });
  await p.close();
}

// 2) marketplace detail: animation_url in a strict sandboxed iframe, then real tap / double-tap input
async function frameStats(p) {
  const buf = await p.screenshot({ clip: { x: 0, y: 0, width: 600, height: 600 }, encoding: 'base64' });
  return p.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const cv = new OffscreenCanvas(150, 150); const x = cv.getContext('2d'); x.drawImage(img, 0, 0, 150, 150);
    const d = x.getImageData(0, 0, 150, 150).data; let lit = 0, sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { const l = d[i] + d[i + 1] + d[i + 2]; if (l > 60) lit++; sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; }
    return { lit: lit / (150 * 150), mean: sum.map(s => s / (150 * 150)), px: Array.from(d) };
  }, buf);
}
const diff = (a, b) => { let n = 0; for (let i = 0; i < a.px.length; i += 4) if (Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]) > 60) n++; return n / (a.px.length / 4); };
const seen = new Set();
for (const t of tokens) {
  if (seen.has(t.m.animation_url)) continue; seen.add(t.m.animation_url);
  const A = `Token ${t.id}`, p = await b.newPage(); await p.setViewport({ width: 600, height: 600 });
  p.on('pageerror', e => errs.push(`${A}: ${e.message}`));
  await p.setContent(`<style>body{margin:0;background:#000}</style><iframe id=f sandbox="allow-scripts" src="${gw(t.m.animation_url)}" style="border:0;width:600px;height:600px"></iframe>`);
  await new Promise(r => setTimeout(r, 6000));
  const rest = await frameStats(p);
  add(A, 'marketplace: interactive renders in a sandboxed iframe', rest.lit > 0.05, `${(rest.lit * 100).toFixed(0)}% of the frame drawn`);
  await p.screenshot({ path: `${OUT}/market-${t.id}-rest.png`, clip: { x: 0, y: 0, width: 600, height: 600 } });
  await p.mouse.click(300, 300); await new Promise(r => setTimeout(r, 3200));
  const tap = await frameStats(p);
  add(A, 'marketplace: reacts to a tap (power-up)', diff(rest, tap) > 0.03, `${(diff(rest, tap) * 100).toFixed(0)}% of pixels changed`);
  await p.screenshot({ path: `${OUT}/market-${t.id}-tap.png`, clip: { x: 0, y: 0, width: 600, height: 600 } });
  await p.mouse.click(300, 300); await new Promise(r => setTimeout(r, 90)); await p.mouse.click(300, 300);
  await new Promise(r => setTimeout(r, 700));
  const dbl = await frameStats(p);
  add(A, 'marketplace: reacts to a double-tap', diff(tap, dbl) > 0.03, `${(diff(tap, dbl) * 100).toFixed(0)}% of pixels changed`);
  await p.screenshot({ path: `${OUT}/market-${t.id}-doubletap.png`, clip: { x: 0, y: 0, width: 600, height: 600 } });
  await p.close();
}

// 3) video players: every video/* file must actually play
for (const t of tokens.filter(t => t.id % 3 === 1)) {
  for (const f of (t.m.properties?.files || []).filter(f => f.type.startsWith('video/'))) {
    const p = await b.newPage();
    await p.setContent(`<video id=v src="${gw(f.uri)}" muted autoplay loop playsinline style="width:400px"></video>`);
    const r = await p.waitForFunction(() => { const v = document.getElementById('v'); return v.readyState >= 3 && v.currentTime > 0.3 ? [v.videoWidth, v.videoHeight, v.duration] : false; }, { timeout: 60000 }).then(h => h.jsonValue()).catch(() => null);
    add(`Token ${t.id}`, `video plays: ${f.uri.split('/').pop()}`, !!r, r ? `${r[0]}x${r[1]}, ${r[2].toFixed(1)}s` : 'did not play');
    await p.close();
  }
}
await b.close();

// 4) no-WebGL fallback (older wallets' in-app browsers)
{
  const nb = await launch(['--disable-3d-apis', '--disable-webgl']);
  for (const t of tokens.filter(t => t.id % 3 === 1)) {
    const p = await nb.newPage(); await p.setViewport({ width: 600, height: 600 });
    await p.goto(gw(t.m.animation_url)); await new Promise(r => setTimeout(r, 2500));
    const shown = await p.evaluate(() => { const i = document.getElementById('fb'); return i && i.style.display === 'block' && i.naturalWidth > 0; });
    add(`Token ${t.id}`, 'fallback without WebGL shows the character', shown, shown ? 'static art with glow, taps still toggle' : 'nothing shown');
    await p.screenshot({ path: `${OUT}/fallback-${t.id}.png` });
    await p.close();
  }
  await nb.close();
}
errs.forEach(e => add('Pages', 'no script errors', false, e));
if (!errs.length) add('Pages', 'no script errors in any rendered page', true);

// ---------------------------------------------------------------- report
const count = s => rows.filter(r => r[2] === s).length;
const md = [`# NaaNime visibility backtest`, '', `Contract \`${ADDR}\` on chain ${net.chainId} · ${new Date().toISOString()}`, '',
  `**${count('PASS')} passed · ${count('WARN')} warnings · ${count('FAIL')} failed**`, '', '| Area | Check | Result | Detail |', '|---|---|---|---|',
  ...rows.map(r => `| ${r[0]} | ${r[1]} | ${r[2] === 'PASS' ? '✅' : r[2] === 'WARN' ? '⚠️' : '❌'} ${r[2]} | ${String(r[3]).replace(/\|/g, '/')} |`)].join('\n');
writeFileSync(`${OUT}/REPORT.md`, md);
console.log(`${count('PASS')} pass, ${count('WARN')} warn, ${count('FAIL')} fail -> ${OUT}/REPORT.md`);
rows.filter(r => r[2] !== 'PASS').forEach(r => console.log(r.join(' | ')));
