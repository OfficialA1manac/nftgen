#!/usr/bin/env python3
"""Build a NaaNime release folder: metadata for each released character's editions + collection.json.

usage: naanime-release.py --collection ../naanime-collection --creator 0xWALLET --media-base URL/ --media DIR [--external-url URL] OUT
  --media DIR    holds <NNN>-<slug>.html/.mp4/.gif/.png for every released character
  --media-base   where that DIR will be served (https://.../media/ or ipfs://<CID>/)
OUT gets:  metadata/<tokenId>.json   (base URI = <where OUT is served>/metadata/)
           collection.json            (contractURI)
Characters released = <collection>/release.json "releases"; editions per character from the collection.
"""
import argparse, copy, hashlib, json, os, re, shutil

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ap = argparse.ArgumentParser()
ap.add_argument('out')
ap.add_argument('--collection', required=True, help='collection repo checkout (release.json, characters/)')
ap.add_argument('--creator', required=True)
ap.add_argument('--media', required=True)
ap.add_argument('--media-base', required=True)
ap.add_argument('--external-url', default='')
ap.add_argument('--copy-media', action='store_true', help='also copy media into OUT/media/')
a = ap.parse_args()
if not re.fullmatch(r'0x[0-9a-fA-F]{40}', a.creator):
    raise SystemExit('--creator must be a 0x wallet address')

def outside_generator(path, what):
    """The generator never writes collection data into its own repo (keeps tool and NFTs separate)."""
    p, g = os.path.realpath(path), os.path.realpath(ROOT)
    if p == g or p.startswith(g + os.sep):
        raise SystemExit(f'{what} {path} is inside the generator repo; point it at the collection repo (e.g. ../naanime-collection)')
outside_generator(a.out, 'OUT')
COL = a.collection
base = a.media_base if a.media_base.endswith('/') else a.media_base + '/'

rel = json.load(open(os.path.join(COL, 'release.json')))
C = rel['collection']; PER = C['editionsPerCharacter']
os.makedirs(os.path.join(a.out, 'metadata'), exist_ok=True)
if a.copy_media:
    os.makedirs(os.path.join(a.out, 'media'), exist_ok=True)
    if os.path.exists(os.path.join(a.media, 'banner.png')):
        shutil.copy2(os.path.join(a.media, 'banner.png'), os.path.join(a.out, 'media', 'banner.png'))

def fill(v, ctx):
    if isinstance(v, str):
        whole = re.fullmatch(r'\{\{(\w+)\}\}', v)
        if whole and not isinstance(ctx[whole.group(1)], str):
            return ctx[whole.group(1)]                       # non-string placeholder (lists)
        return re.sub(r'\{\{(\w+)\}\}', lambda m: str(ctx[m.group(1)]), v)
    if isinstance(v, list): return [fill(x, ctx) for x in v]
    if isinstance(v, dict): return {k: fill(x, ctx) for k, x in v.items()}
    return v

def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''): h.update(b)
    return h.hexdigest()

LIC = C.get('license') or {}
CON = C.get('contract') or {}                 # {"chainId","address","explorer"} once deployed
prov = []                                     # [(file, sha256, bytes)] for provenance.json
made = []
for r in rel['releases']:
    ch = json.load(open(os.path.join(COL, f"characters/{r['number']:03d}-{r['slug']}.json")))
    stem = f"{r['number']:03d}-{r['slug']}"
    files = {ext: f'{stem}.{ext}' for ext in ('html', 'mp4', 'gif', 'png')}
    for f in files.values():
        if not os.path.exists(os.path.join(a.media, f)):
            raise SystemExit(f'missing media file {f} in {a.media}')
    MIME = {'.html': 'text/html', '.mp4': 'video/mp4', '.gif': 'image/gif', '.png': 'image/png', '.webp': 'image/webp'}
    extra = sorted(f for f in os.listdir(a.media) if f.startswith(stem) and f not in files.values() and os.path.splitext(f)[1] in MIME)
    file_list = []
    for f in list(files.values()) + extra:
        fp = os.path.join(a.media, f); hx = sha256(fp)
        file_list.append({'uri': base + f, 'type': MIME[os.path.splitext(f)[1]], 'sha256': hx})
        prov.append((f, hx, os.path.getsize(fp)))
    if a.copy_media:
        for f in list(files.values()) + extra:
            shutil.copy2(os.path.join(a.media, f), os.path.join(a.out, 'media', f))
    for e in range(1, PER + 1):
        tid = (r['number'] - 1) * PER + e
        ctx = {
            'lore': ch['lore'], 'creator_wallet': a.creator, 'release': f"#{r['number']:03d}",
            'rarity': r['rarity'], 'edition': e, 'editions': PER,
            'external_url': (a.external_url.rstrip('/') + f'/characters/{stem}.html') if a.external_url else '',
            'html_uri': base + files['html'], 'mp4_uri': base + files['mp4'], 'gif_uri': base + files['gif'], 'png_uri': base + files['png'],
            'abilities': ch['abilities'], 'files': file_list,
        }
        meta = fill(copy.deepcopy(ch['metadata_template']), ctx)
        meta['name'] = f"{meta['name']} ({e}/{PER})"
        pr = meta.setdefault('properties', {})
        if LIC:
            pr['license'] = LIC['name']; pr['license_url'] = LIC['url']; pr['copyright'] = f"© Elijah Webb ({a.creator}). All rights reserved."
        if CON.get('address'):
            pr['official_contract'] = {'chain_id': CON['chainId'], 'address': CON['address']}
        if a.external_url:
            pr['authenticity'] = a.external_url.rstrip('/') + '/authenticity.html'
        if not a.external_url:
            meta.pop('external_url', None)
        left = re.findall(r'\{\{\w+\}\}', json.dumps(meta))
        if left:
            raise SystemExit(f'unfilled placeholders in token {tid}: {left}')
        json.dump(meta, open(os.path.join(a.out, 'metadata', f'{tid}.json'), 'w'), indent=2, ensure_ascii=False)
        made.append(tid)

first = rel['releases'][0]
coll = {
    'name': C['name'],
    'description': (
        f"NaaNime is a collection of {C['totalCharacters']} animated characters with different powers, drawn from different stories "
        "and brought together in one shared timeline. Each character is released one at a time, hand-finished, in "
        f"{PER} editions, with interactive artwork (tap to power up), rarity tiers and ability stats.\n\n"
        "Holders will build their own decision-based anime story from NaaNime characters and their abilities — the outcome "
        "depends on the choices you make. The story platform is in development.\n\n"
        f"Created and founded by {a.creator}."
    ),
    'image': base + f"{first['number']:03d}-{first['slug']}.png",
    'banner_image': base + 'banner.png' if os.path.exists(os.path.join(a.media, 'banner.png')) else None,
    'seller_fee_basis_points': C['royaltyBps'],
    'fee_recipient': a.creator,
    'creator': a.creator,
    'founder': a.creator,
    'total_characters': C['totalCharacters'],
    'editions_per_character': PER,
    'max_supply': C['maxSupply'],
}
if a.external_url:
    coll['external_link'] = a.external_url.rstrip('/') + '/'
if LIC:
    coll['license'] = LIC['name']; coll['license_url'] = LIC['url']
if CON.get('address'):
    coll['official_contract'] = {'chain_id': CON['chainId'], 'address': CON['address']}
# provenance: every media file's sha256 + one combined hash (the value the launch page commits on-chain at deploy)
if os.path.exists(os.path.join(a.media, 'banner.png')):
    fp = os.path.join(a.media, 'banner.png'); prov.append(('banner.png', sha256(fp), os.path.getsize(fp)))
prov.sort()
combined = hashlib.sha256(''.join(f'{f} {h}\n' for f, h, _ in prov).encode()).hexdigest()
json.dump({'collection': C['name'], 'founder': a.creator, 'algorithm': 'sha256',
           'combined': '0x' + combined, 'combined_rule': 'sha256 of the lines "<file> <sha256>\\n" sorted by file name',
           'files': [{'file': f, 'sha256': h, 'bytes': n, 'uri': base + f} for f, h, n in prov]},
          open(os.path.join(a.out, 'provenance.json'), 'w'), indent=2)
coll['provenance'] = '0x' + combined
coll = {k: v for k, v in coll.items() if v is not None}
json.dump(coll, open(os.path.join(a.out, 'collection.json'), 'w'), indent=2, ensure_ascii=False)
print(f"{a.out}: tokens {made[0]}-{made[-1]} + collection.json")
