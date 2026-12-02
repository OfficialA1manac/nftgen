#!/usr/bin/env python3
"""Build the public NaaNime website around a release folder (made by naanime-release.py --copy-media).

usage: naanime-site.py OUT --collection ../naanime-collection --site https://officiala1manac.github.io/NaaNime-Collection/

Adds to OUT:
  index.html                     collection page (searchable: title/description/OpenGraph/JSON-LD)
  characters/<NNN>-<slug>.html   one page per released character (lore, abilities, stats, live artwork, tokens)
  launch/index.html              (built by apps/launch/build.mjs) marked noindex
  sitemap.xml, robots.txt, .nojekyll
Every token's external_url points at its character page.
"""
import argparse, html, json, os, re, shutil, markdown

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ap = argparse.ArgumentParser()
ap.add_argument('out')
ap.add_argument('--site', required=True)
ap.add_argument('--collection', required=True)
ap.add_argument('--launch', default=None, help='launch page to copy in (default: keep OUT/launch/index.html from apps/launch/build.mjs)')
a = ap.parse_args()

def outside_generator(path, what):
    """The generator never writes collection data into its own repo (keeps tool and NFTs separate)."""
    p, g = os.path.realpath(path), os.path.realpath(ROOT)
    if p == g or p.startswith(g + os.sep):
        raise SystemExit(f'{what} {path} is inside the generator repo; point it at the collection repo (e.g. ../naanime-collection)')
outside_generator(a.out, 'OUT')
COL = a.collection
SITE = a.site.rstrip('/') + '/'
E = html.escape

rel = json.load(open(os.path.join(COL, 'release.json')))
C = rel['collection']; PER = C['editionsPerCharacter']
coll = json.load(open(os.path.join(a.out, 'collection.json')))
founder = coll['creator']
contract = C.get('contract') or {}
prov = json.load(open(os.path.join(a.out, 'provenance.json')))
hashes = {f['file']: f['sha256'] for f in prov['files']}
LIC = C.get('license') or {}          # {"chainId":14,"address":"0x..","explorer":"https://..."} once deployed

CSS = """
:root{--bg:#0b0d14;--card:#141824;--line:#232a3b;--tx:#e8ecf5;--mut:#98a2b8;--acc:#6fb6ff;--gold:#ffcf5a;--vio:#b58cff}
*{box-sizing:border-box}p,td{overflow-wrap:anywhere}body{margin:0;background:var(--bg);color:var(--tx);font:16px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
a{color:var(--acc)}main{max-width:1080px;margin:0 auto;padding:20px}
header.hero{position:relative;border-radius:18px;overflow:hidden;background:#000}
header.hero img{width:100%;display:block;max-height:360px;object-fit:cover;opacity:.85}
header.hero>div{padding:14px 20px 18px;background:#000}
h1{margin:.1em 0;font-size:clamp(28px,6vw,48px);letter-spacing:.5px}h2{margin-top:1.6em}
.sub{color:var(--mut)}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden;text-decoration:none;color:inherit;display:block}
.card img{width:100%;aspect-ratio:1;object-fit:cover;display:block;background:#fff}.card div{padding:12px 14px}
.pill{display:inline-block;padding:1px 9px;border-radius:99px;font-size:12px;border:1px solid var(--line);margin-right:4px}
.Mythic{color:var(--vio);border-color:var(--vio)}.Legendary{color:var(--gold);border-color:var(--gold)}
.art{width:100%;aspect-ratio:1;border:0;border-radius:14px;background:#000;display:block}
.two{display:grid;grid-template-columns:1fr 1fr;gap:22px}@media(max-width:760px){.two{grid-template-columns:1fr}}
table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}
.bar{height:8px;background:var(--line);border-radius:9px}.bar i{display:block;height:100%;border-radius:9px;background:var(--acc)}
code{background:var(--card);padding:1px 5px;border-radius:5px;word-break:break-all}footer{color:var(--mut);font-size:13px;margin:40px 0 10px}
.lore h1{font-size:26px}.lore{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:6px 20px}
"""

def page(path, title, desc, image, body, ld):
    url = SITE + path
    doc = f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{E(title)}</title><meta name="description" content="{E(desc)}">
<link rel="canonical" href="{url}"><meta name="robots" content="index,follow">
<meta property="og:type" content="website"><meta property="og:site_name" content="NaaNime">
<meta property="og:title" content="{E(title)}"><meta property="og:description" content="{E(desc)}">
<meta property="og:image" content="{image}"><meta property="og:url" content="{url}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{E(title)}">
<meta name="twitter:description" content="{E(desc)}"><meta name="twitter:image" content="{image}">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<style>{CSS}</style></head><body><main>{body}
<footer>NaaNime · created and founded by <code>{founder}</code> · {E(C['name'])} on Flare ·
<a href="{SITE}">collection</a> · <a href="{SITE}authenticity.html">authenticity</a> · <a href="{SITE}license.html">license</a> · © Elijah Webb, all rights reserved</footer></main></body></html>"""
    os.makedirs(os.path.dirname(os.path.join(a.out, path)) or a.out, exist_ok=True)
    open(os.path.join(a.out, path), 'w').write(doc)
    return url

def contract_html():
    if contract.get('address'):
        return f"<a href=\"{contract['explorer'].rstrip('/')}/address/{contract['address']}\"><code>{contract['address']}</code></a> (chain {contract['chainId']})"
    return 'not deployed yet — the official address will be published here first; any NaaNime contract you see before that is not ours'

urls, cards = [], []
for r in rel['releases']:
    stem = f"{r['number']:03d}-{r['slug']}"
    ch = json.load(open(os.path.join(COL, f'characters/{stem}.json')))
    lore_md = open(os.path.join(COL, f'characters/{stem}.lore.md')).read()
    lore_html = markdown.markdown(lore_md, extensions=['tables'])
    tids = [(r['number'] - 1) * PER + e for e in range(1, PER + 1)]
    nick = ch['title']
    title = f"{nick} — {ch['name']} · NaaNime #{r['number']:03d}"
    desc = f"{nick} ({ch['name']}), NaaNime character #{r['number']:03d} of {C['totalCharacters']}. {r['rarity']}{' · Origin' if r.get('origin') else ''} · {PER} editions. " + ch['lore'][:220]
    img = SITE + f'media/{stem}.png'
    abil = ''.join(f"<tr><td><b>{E(x['name'])}</b><br><span class=sub>{E(x['type'])}</span></td><td>{E(x['text'])}</td></tr>" for x in ch['abilities'])
    stats = ''.join(f"<tr><td>{E(k)}</td><td style='width:60%'><div class=bar><i style='width:{v}%'></i></div></td><td>{v}</td></tr>" for k, v in ch['stats'].items())
    toks = ''.join(f"<tr><td>#{t}</td><td>Edition {i+1} of {PER}</td><td><a href='{SITE}metadata/{t}.json'>metadata</a></td></tr>" for i, t in enumerate(tids))
    media = ''.join(f"<tr><td><a href='{SITE}media/{f}'>{f}</a></td><td><code>{hashes.get(f, '')}</code></td></tr>" for f in sorted(os.listdir(os.path.join(a.out, 'media'))) if f.startswith(stem))
    body = f"""<p><a href="{SITE}">← NaaNime</a></p>
<h1>{E(nick)}</h1><p class=sub>{E(ch['name'])} · NaaNime #{r['number']:03d} of {C['totalCharacters']} ·
<span class="pill {r['rarity']}">{r['rarity']}</span>{'<span class=pill>Origin</span>' if r.get('origin') else ''}<span class=pill>{PER} editions</span></p>
<div class=two><div><iframe class=art src="{SITE}media/{stem}.html" title="{E(nick)} interactive artwork" loading="lazy" sandbox="allow-scripts"></iframe>
<p class=sub>Tap the artwork to power up · double-tap for the second power · tap again to power down.</p></div>
<div><p>{E(ch['lore'])}</p><h2>Abilities</h2><table>{abil}</table></div></div>
<h2>Stats</h2><table>{stats}</table>
<h2>Tokens</h2><table>{toks}</table><p class=sub>Contract: {contract_html()}</p>
<h2 id=full-lore>Full lore</h2><div class=lore>{lore_html}</div>
<h2>Official files &amp; fingerprints</h2><p class=sub>Each file's SHA-256 fingerprint is also stored in every token's metadata. A copy that has been edited will not match. <a href="{SITE}authenticity.html">How to check</a></p>
<table><tr><th>File</th><th>SHA-256</th></tr>{media}</table>
<p class=sub>{E(LIC.get('summary', ''))} <a href="{SITE}license.html">Full license</a></p>"""
    ld = {'@context': 'https://schema.org', '@type': 'CreativeWork', 'name': f"{nick} ({ch['name']})", 'alternateName': ch['aliases'] + [ch['name']],
          'description': ch['lore'], 'image': img, 'url': SITE + f'characters/{stem}.html', 'isPartOf': {'@type': 'CreativeWorkSeries', 'name': 'NaaNime', 'url': SITE},
          'creator': {'@type': 'Person', 'name': 'Elijah Webb', 'identifier': founder}, 'keywords': f"NaaNime, NFT, Flare, anime, {nick}, {ch['name']}, " + ', '.join(ch.get('powers') or [x['name'] for x in ch['abilities']])}
    urls.append(page(f'characters/{stem}.html', title, desc, img, body, ld))
    cards.append(f"""<a class=card href="characters/{stem}.html"><img src="media/{stem}.png" alt="{E(nick)} — {E(ch['name'])}" loading="lazy">
<div><b>{E(nick)}</b><br><span class=sub>{E(ch['name'])} · #{r['number']:03d}</span><br><span class="pill {r['rarity']}">{r['rarity']}</span>{'<span class=pill>Origin</span>' if r.get('origin') else ''}</div></a>""")

desc = coll['description'].split('\n\n')[0]
body = f"""<header class=hero><img src="media/banner.png" alt="NaaNime banner"><div><h1>NaaNime</h1>
<div>{len(rel['releases'])} of {C['totalCharacters']} characters released · {PER} editions each · on Flare</div></div></header>
<p>{E(coll['description']).replace(chr(10)+chr(10), '</p><p>')}</p>
<h2>Characters</h2><div class=grid>{''.join(cards)}</div>
<h2>Collection</h2><table>
<tr><td>Founder / creator</td><td><code>{founder}</code></td></tr>
<tr><td>Contract</td><td>{contract_html()}</td></tr>
<tr><td>Royalty</td><td>{C['royaltyBps']/100:g}% to the founder (ERC-2981)</td></tr>
<tr><td>Supply</td><td>{C['maxSupply']} max ({C['totalCharacters']} characters × {PER})</td></tr>
<tr><td>Provenance</td><td><code>{prov['combined']}</code> — <a href="provenance.json">every file's fingerprint</a>; this value is written into the contract at deploy and can never change</td></tr>
<tr><td>License</td><td><a href="license.html">{E(LIC.get('name', ''))}</a> — {E(LIC.get('summary', ''))}</td></tr>
<tr><td>Data</td><td><a href="collection.json">collection.json</a> · token metadata at <code>{SITE}metadata/&lt;id&gt;.json</code></td></tr></table>"""
ld = {'@context': 'https://schema.org', '@type': 'CreativeWorkSeries', 'name': 'NaaNime', 'url': SITE, 'description': desc, 'image': SITE + 'media/banner.png',
      'creator': {'@type': 'Person', 'name': 'Elijah Webb', 'identifier': founder}, 'keywords': 'NaaNime, NFT, Flare, anime, interactive NFT, collectible'}
auth = f"""<p><a href="{SITE}">← NaaNime</a></p><h1>Is it real NaaNime?</h1>
<p>Anyone can save a picture. Only the official contract can create a real NaaNime token. Check these three things:</p>
<h3>1. Contract</h3><p>Official contract: {contract_html()}.</p><p>A real token must come from that contract. Copies on any other contract or chain are fakes, whatever they look like.</p>
<h3>2. Creator</h3><p>The contract owner and royalty receiver is the founder wallet <code>{founder}</code>. Check it on the Flare explorer under the contract's "Read contract": <code>owner()</code> and <code>royaltyInfo()</code>.</p>
<h3>3. Fingerprint</h3><p>The contract's <code>provenanceHash()</code> equals <code>{prov['combined']}</code>, the combined fingerprint of every official file in <a href="provenance.json">provenance.json</a>. Any file can be checked by downloading it and running <code>shasum -a 256 &lt;file&gt;</code> (Mac/Linux) or <code>certutil -hashfile &lt;file&gt; SHA256</code> (Windows); the result must match its fingerprint.</p>
<h2>Report a copy</h2><p>Found a fake collection or a re-mint? The artwork is copyrighted and only licensed to holders of official tokens (<a href="license.html">license</a>). Report it to the marketplace showing it and contact the founder.</p>
<h2>Keep your NaaNime safe</h2><ul><li>Never share your seed phrase. Nobody from NaaNime will ever ask for it.</li>
<li>Don't sign approvals or transactions from links in DMs.</li><li>Check and revoke old approvals regularly.</li></ul>"""
urls.append(page('authenticity.html', 'NaaNime — authenticity & official contract', 'How to tell a real NaaNime token from a copy: official contract, founder wallet and file fingerprints.', SITE + 'media/banner.png', auth, {'@context': 'https://schema.org', '@type': 'WebPage', 'name': 'NaaNime authenticity'}))
lic_path = os.path.join(COL, 'LICENSE.md')
if os.path.exists(lic_path):
    urls.append(page('license.html', 'NaaNime Holder License', LIC.get('summary', 'NaaNime license'), SITE + 'media/banner.png',
                     f'<p><a href="{SITE}">← NaaNime</a></p><div class=lore>{markdown.markdown(open(lic_path).read())}</div>', {'@context': 'https://schema.org', '@type': 'WebPage', 'name': 'NaaNime Holder License'}))
urls.insert(0, page('index.html', 'NaaNime — 100 interactive anime characters on Flare', desc, SITE + 'media/banner.png', body, ld))

lp = os.path.join(a.out, 'launch/index.html')
if a.launch:
    os.makedirs(os.path.dirname(lp), exist_ok=True); shutil.copy2(a.launch, lp)
if os.path.exists(lp):
    t = open(lp).read()
    if 'noindex' not in t:
        open(lp, 'w').write(t.replace('<head>', '<head><meta name="robots" content="noindex">', 1))
urls = [u.replace('index.html', '') for u in urls]
open(os.path.join(a.out, 'sitemap.xml'), 'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + ''.join(f'  <url><loc>{u}</loc></url>\n' for u in urls) + '</urlset>\n')
open(os.path.join(a.out, 'robots.txt'), 'w').write(f'User-agent: *\nAllow: /\nDisallow: /launch/\nSitemap: {SITE}sitemap.xml\n')
open(os.path.join(a.out, '.nojekyll'), 'w').write('')
print(f'site: {len(urls)} pages -> {a.out}')
