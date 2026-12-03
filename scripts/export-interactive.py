#!/usr/bin/env python3
"""Export a character as a self-contained interactive HTML NFT (animation_url).

Idle: constant light power glow (wind, breathing, embers, faint aura + eyes).
Tap: power surge (flash, shake, push-in, full aura) and it STAYS powered.
Tap again: powers back down to the idle glow.

Everything runs live in WebGL from three embedded assets, so it responds
instantly at any moment and renders sharp at any screen size:
  art.webp   padded cut-out (reference px x --tex-scale)
  dist.png   silhouette distance field (1 unit = 1 reference px)
  noise.png  tileable flame-tongue noise

usage: export-interactive.py SRC OUT.html --eyes x,y x,y --hue 205 [--matte IMG]
       [--coord-height 1264] [--tex-scale 2] [--idle 0.2] [--title NAME] [--no-hint]
"""
import argparse, base64, colorsys, io, json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from artcut import cutout, pads  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--eyes', nargs='+', default=['378,125', '424,118'])
ap.add_argument('--hue', type=float, default=205)
ap.add_argument('--hue2', type=float, default=None, help='second form colour (double-tap), e.g. 278 purple')
ap.add_argument('--coat-band', default='310,550')
ap.add_argument('--coat-top', type=float, default=560)
ap.add_argument('--hair-bottom', type=float, default=130)
ap.add_argument('--matte', default=None)
ap.add_argument('--coord-height', type=float, default=None)
ap.add_argument('--tex-scale', type=float, default=2.0, help='art texture px per reference px')
ap.add_argument('--full-body', action='store_true', help='keep head and feet in frame during the power-up punch-in')
ap.add_argument('--idle', type=float, default=0.2, help='resting power level (light glow)')
ap.add_argument('--loop', type=float, default=4.0, help='seconds per wind/noise cycle')
ap.add_argument('--title', default='NaaNime')
ap.add_argument('--quality', type=int, default=90)
ap.add_argument('--flutter', default=None, help='grayscale flutter map (reference res)')
ap.add_argument('--iris-r', type=float, default=5.85)
ap.add_argument('--frame-scale', type=float, default=1.0)
ap.add_argument('--frame-top', type=float, default=None)
ap.add_argument('--double', default=None, choices=['form2', 'teleport'], help='double-tap action (default: form2 if --hue2)')
ap.add_argument('--tp-hue', type=float, default=30, help='teleport afterimage / flash colour')
ap.add_argument('--rocks', default=None, help='split-props.py output dir (props.png + props.json): floating props on power')
ap.add_argument('--rocks-ref-scale', type=float, default=1.0, help='reference px per props.json source px')
ap.add_argument('--rocks-size', type=float, default=0.8, help='prop size on screen relative to the source art')
ap.add_argument('--rocks-min-area', type=float, default=60, help='skip tiny props (source px area)')
ap.add_argument('--aura', type=float, default=1.0, help='flame aura strength (1 = full)')
ap.add_argument('--eye-glow', type=float, default=1.0, help='eye glow strength (0 = off)')
ap.add_argument('--pupil', default=None, choices=['spiral'], help='draw spiral pupils (white at rest, --pupil-hue when powered)')
ap.add_argument('--pupil-hue', type=float, default=50)
ap.add_argument('--pupil-size', type=float, default=0.7, help='pupil radius as a fraction of the iris radius')
ap.add_argument('--no-hint', action='store_true')
a = ap.parse_args()

coord_h = a.coord_height or Image.open(a.src).size[1]
rgb, alpha, k = cutout(a.src, a.matte, round(coord_h * a.tex_scale), coord_h)
H, W = alpha.shape
PT, PX = pads(W, H)
rgba = np.pad(np.dstack([rgb, alpha]), ((PT, 0), (PX, PX), (0, 0)))
Hp, Wp = rgba.shape[:2]

def b64(img, fmt, **kw):
    buf = io.BytesIO(); img.save(buf, fmt, **kw)
    return f'data:image/{fmt.lower()};base64,' + base64.b64encode(buf.getvalue()).decode()

art_img = Image.fromarray((np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
art_uri = b64(art_img, 'WEBP', quality=a.quality, alpha_quality=100, method=6)

# Distance (reference px) from the silhouette, at reference resolution.
d = ndimage.distance_transform_edt(~(rgba[..., 3] > 0.5)).astype(np.float32) / k
ref_size = (round(Wp / k), round(Hp / k))
d = np.asarray(Image.fromarray(d, 'F').resize(ref_size, Image.BILINEAR))
dch = np.clip(d + 0.5, 0, 255).astype(np.uint8)
# G channel: flutter weight (loose cloth) on the same padded reference grid.
fch = np.zeros_like(dch)
if a.flutter:
    W0r, H0r = round(W / k), round(H / k)
    f = np.asarray(Image.open(a.flutter).convert('L').resize((W0r, H0r), Image.BILINEAR))
    PTr, PXr = round(PT / k), round(PX / k)
    hh_, ww_ = min(H0r, fch.shape[0] - PTr), min(W0r, fch.shape[1] - PXr)
    fch[PTr:PTr + hh_, PXr:PXr + ww_] = f[:hh_, :ww_]
dist_uri = b64(Image.fromarray(np.dstack([dch, fch, np.zeros_like(dch)]), 'RGB'), 'PNG', optimize=True)

rng = np.random.default_rng(7)
nz = ndimage.gaussian_filter(rng.normal(size=(316 * 2, 212)), (14, 1.6), mode='wrap')
nz = (nz - nz.min()) / (nz.max() - nz.min())
noise_uri = b64(Image.fromarray((nz * 255 + 0.5).astype(np.uint8), 'L'), 'PNG', optimize=True)

def hsv(h, s, v): return [round(c, 4) for c in colorsys.hsv_to_rgb((h % 360) / 360, s, v)]
b0, b1 = map(float, a.coat_band.split(','))
cfg = {
    'title': a.title, 'idle': a.idle, 'hue': a.hue, 'hue2': a.hue2, 'double': a.double, 'tpHue': a.tp_hue, 'aura': a.aura, 'eyeGlow': a.eye_glow, 'irisR': a.iris_r, 'frameScale': a.frame_scale, 'fullBody': a.full_body, 'frameTop': a.frame_top, 'loop': a.loop, 'hint': not a.no_hint,
    'W0': W / k, 'H0': H / k, 'PX': PX / k, 'PT': PT / k, 'padW': Wp / k, 'padH': Hp / k,
    'coat': [b0, b1, a.coat_top, a.hair_bottom],
    'eyes': [[float(v) for v in e.split(',')] for e in a.eyes],
    'col': hsv(a.hue, 0.95, 1.0), 'dark': hsv(a.hue, 1.0, 0.35), 'hot': hsv(a.hue + 38, 0.55, 1.0),
}
if a.rocks:
    pj = json.load(open(os.path.join(a.rocks, 'props.json')))
    atlas = Image.open(os.path.join(a.rocks, 'props.png')).convert('RGBA')
    items = [{'x': p['x'], 'y': p['y'], 'w': p['w'], 'h': p['h'], 'sw': p['src_w'], 'sh': p['src_h']}
             for p in pj['props'] if p['area'] >= a.rocks_min_area]
    cfg['rocks'] = {'atlas': b64(atlas, 'WEBP', quality=90, alpha_quality=100, method=6), 'size': list(atlas.size),
                    'refScale': a.rocks_ref_scale, 'sizeScale': a.rocks_size, 'items': items}
if a.pupil:
    cfg['pupil'] = {'type': a.pupil, 'idle': [1.0, 1.0, 1.0], 'power': hsv(a.pupil_hue, 0.85, 1.0),
                    'back': [0.22, 0.03, 0.06], 'size': a.pupil_size, 'turns': 2.0, 'width': 0.115}
tpl = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'web', 'power-player.html')).read()
esc = a.title.replace('&', '&amp;').replace('<', '&lt;')
html = (tpl.replace('__TITLE__', esc).replace('__PARAMS__', json.dumps(cfg))
        .replace('__ART__', art_uri).replace('__DIST__', dist_uri).replace('__NOISE__', noise_uri))
open(a.out, 'w').write(html)
print(f'{a.out}: {len(html) / 1e6:.2f} MB  art {Wp}x{Hp}  dist {ref_size[0]}x{ref_size[1]}')
