#!/usr/bin/env python3
"""Flutter map for loose cloth (e.g. bandana tails): pixels of the cloth colour inside a box,
weighted 0 at the knot -> 1 toward the tips, dilated + blurred so the warp stays smooth.
Written at reference resolution (coordinates used by animate-art / export-interactive).

usage: make-flutter.py ART OUT --rect x0,y0,x1,y1 --knot x,y --coord-height H
       (rect/knot in ART pixels)  [--reach 0.55]  (fraction of the rect diagonal to full weight)
"""
import argparse
import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument('art'); ap.add_argument('out')
ap.add_argument('--rect', required=True); ap.add_argument('--knot', required=True)
ap.add_argument('--coord-height', type=float, required=True)
ap.add_argument('--reach', type=float, default=0.55)
a = ap.parse_args()

im = np.asarray(Image.open(a.art).convert('RGB')).astype(np.float32) / 255
H, W = im.shape[:2]
x0, y0, x1, y1 = map(int, a.rect.split(',')); kx, ky = map(float, a.knot.split(','))
lum = im.mean(2)
cloth = (im[..., 2] - im[..., 0] > 0.05) & (lum < 0.42)          # navy cloth
box = np.zeros((H, W), bool); box[y0:y1, x0:x1] = True
m = ndimage.binary_opening(cloth & box, iterations=2)
m = ndimage.binary_dilation(m, iterations=max(2, W // 300))
yy, xx = np.mgrid[0:H, 0:W]
d = np.hypot(xx - kx, yy - ky) / (np.hypot(x1 - x0, y1 - y0) * a.reach)
u = np.clip(d, 0, 1); w = u * u * (3 - 2 * u)
f = ndimage.gaussian_filter(m.astype(np.float32) * w, W / 400)
k = H / a.coord_height
ref = (round(W / k), round(a.coord_height))
Image.fromarray((np.clip(f, 0, 1) * 255).astype(np.uint8)).resize(ref, Image.BILINEAR).save(a.out)
print('flutter', a.out, ref)
