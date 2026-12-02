#!/usr/bin/env python3
"""Split a generated character image into: the character (matte) + floating props (sprites).

For art where the character stands among loose props (rocks, crystals) with painted glow /
rings on a white background. Classifies background (white, cream glow, yellow rings), finds the
character as the connected piece at the seed points, and extracts every prop of the prop colour
as its own RGBA sprite packed into one atlas.

usage: split-props.py IMG OUTDIR --seeds x,y [x,y ...] [--prop-hue red] [--min-area 25] [--scale 1]
  --seeds   points on the character in IMG px (head, torso, legs)
  --scale   IMG px per seed px (e.g. 4 when seeds were picked on the original and IMG is x4)
writes: OUTDIR/matte.png (black = character, white = background; artcut uses it as-is)
        OUTDIR/props.png (RGBA atlas), OUTDIR/props.json (atlas rects + source centre/size)
"""
import argparse, json, os
import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument('img'); ap.add_argument('out')
ap.add_argument('--seeds', nargs='+', required=True)
ap.add_argument('--scale', type=float, default=1.0)
ap.add_argument('--min-area', type=float, default=25, help='min prop area in seed-scale px')
ap.add_argument('--below', type=float, default=470, help='prop-coloured pixels below this y (seed px) are never character')
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
S = a.scale

pil = Image.open(a.img).convert('RGB')
im = np.asarray(pil).astype(np.float32) / 255
H, W = im.shape[:2]
lum = im.mean(2); sat = im.max(2) - im.min(2)
hsv = np.asarray(pil.convert('HSV')).astype(np.float32)
hue, s_, v_ = hsv[..., 0] / 255 * 360, hsv[..., 1] / 255, hsv[..., 2] / 255
yy = np.arange(H)[:, None] * np.ones((1, W))

white = (lum > 0.9) & (sat < 0.1)
glow = (hue >= 34) & (hue <= 75) & (s_ > 0.18) & (v_ > 0.6)          # yellow rings / glow / afterimage
cream = (hue >= 28) & (hue <= 85) & (s_ < 0.32) & (v_ > 0.8)          # pale glow wash
prop = ((hue < 22) | (hue > 340)) & (s_ > 0.45) & (v_ > 0.3) & (v_ < 0.85)   # red-brown rock (not skin)

cand = ~white & ~glow & ~cream & ~(prop & (yy > a.below * S))
lab, _ = ndimage.label(cand)
ids = set()
for sd in a.seeds:
    x, y = (float(v) * S for v in sd.split(','))
    if lab[int(y), int(x)]: ids.add(lab[int(y), int(x)])
char = ndimage.binary_fill_holes(np.isin(lab, list(ids)))
char = ndimage.binary_opening(char, iterations=max(1, int(S)))
Image.fromarray(np.where(char, 0, 255).astype(np.uint8)).convert('RGB').save(os.path.join(a.out, 'matte.png'))

# ---- props: strict prop colour seeds, grown into the lighter faces of each rock
loose = ((hue < 25) | (hue > 335)) & (s_ > 0.22) & (v_ < 0.98) & ~char
strict = ndimage.binary_opening(prop & ~char, iterations=1)
pl, pn = ndimage.label(strict)
areas = ndimage.sum(strict, pl, range(1, pn + 1))
sprites = []
for i, ar in enumerate(areas, 1):
    if ar < a.min_area * S * S: continue
    sl = ndimage.find_objects((pl == i).astype(np.uint8))[0]
    pad = int(6 * S)
    y0, y1 = max(0, sl[0].start - pad), min(H, sl[0].stop + pad)
    x0, x1 = max(0, sl[1].start - pad), min(W, sl[1].stop + pad)
    core = pl[y0:y1, x0:x1] == i
    grow = ndimage.binary_propagation(core, mask=loose[y0:y1, x0:x1] | core)
    m = ndimage.binary_fill_holes(ndimage.binary_closing(grow, iterations=max(1, int(S))))
    alpha = ndimage.gaussian_filter(m.astype(np.float32), 0.6 * S)
    rgb = im[y0:y1, x0:x1]
    sprites.append({'rgba': np.dstack([rgb, alpha]), 'cx': (x0 + x1) / 2 / S, 'cy': (y0 + y1) / 2 / S,
                    'w': (x1 - x0) / S, 'h': (y1 - y0) / S, 'area': float(ar) / (S * S)})

# shelf-pack into an atlas
sprites.sort(key=lambda s: -s['rgba'].shape[0])
AW = 2048 if S >= 2 else 1024
x = y = row_h = 0; placed = []
for sp in sprites:
    h, w = sp['rgba'].shape[:2]
    if x + w > AW: x, y, row_h = 0, y + row_h + 2, 0
    placed.append((x, y)); x += w + 2; row_h = max(row_h, h)
AH = y + row_h
atlas = np.zeros((AH, AW, 4), np.float32)
meta = []
for sp, (px, py) in zip(sprites, placed):
    h, w = sp['rgba'].shape[:2]
    atlas[py:py + h, px:px + w] = sp['rgba']
    meta.append({'x': px, 'y': py, 'w': w, 'h': h, 'src_cx': round(sp['cx'], 1), 'src_cy': round(sp['cy'], 1),
                 'src_w': round(sp['w'], 1), 'src_h': round(sp['h'], 1), 'area': round(sp['area'])})
Image.fromarray((np.clip(atlas, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(a.out, 'props.png'))
json.dump({'atlas': [AW, AH], 'scale': S, 'props': meta}, open(os.path.join(a.out, 'props.json'), 'w'), indent=1)
print(f'character {char.mean() * 100:.1f}% · {len(meta)} props · atlas {AW}x{AH}')
