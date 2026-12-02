#!/usr/bin/env python3
"""Matte for line art on a white background where the character also has white areas
(white hair, white shirt): a plain flood fill leaks through small gaps in the outline.

Close the line work first (dilate dark lines by --gap px), flood the background from the
image border through what is still open, then write a black-on-white matte (black = character).
artcut.cutout(..., matte_path=...) snaps that coarse edge back onto the real line work.

usage: make-matte.py IN OUT_MATTE [--gap 7] [--line 0.55]
"""
import argparse
import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--gap', type=int, default=7, help='close outline gaps up to about 2x this many px')
ap.add_argument('--line', type=float, default=0.55, help='luminance below which a pixel is line work')
ap.add_argument('--bg-seed', nargs='*', default=[], help='x,y (px) inside enclosed background, e.g. the gap between the legs')
ap.add_argument('--floor', type=float, default=None, help='below this fraction of the height, light-grey floor shadow is background')
a = ap.parse_args()

im = np.asarray(Image.open(a.src).convert('RGB')).astype(np.float32) / 255
lum = im.mean(2); sat = im.max(2) - im.min(2)
lines = lum < a.line
walls = ndimage.binary_dilation(lines, iterations=a.gap)
# background = near-white, connected to the border, not blocked by the (thickened) line work
open_bg = (lum > 0.9) & (sat < 0.08) & ~walls
lab, _ = ndimage.label(open_bg)
border = np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]); border = border[border > 0]
bg = np.isin(lab, border)
H, W = lum.shape
grow_extra = np.zeros_like(bg)
seeded = np.zeros_like(bg)
if a.floor is not None:
    yy = np.arange(H)[:, None] * np.ones((1, W))
    grow_extra = (yy > a.floor * H) & (lum > 0.62) & (sat < 0.08)
for sd in a.bg_seed:
    sx, sy = map(int, sd.split(','))
    reg = (((lum > 0.85) & (sat < 0.08)) | grow_extra) & ~walls
    lab2, _ = ndimage.label(reg)
    if lab2[sy, sx]:
        seeded |= lab2 == lab2[sy, sx]
        bg |= seeded
if a.floor is not None:
    bg = ndimage.binary_propagation(bg, mask=bg | grow_extra)
# grow the background back over the thickened walls where it is still near-white
grow = ((lum > 0.9) & (sat < 0.08) & ~lines) | grow_extra
bg = ndimage.binary_propagation(bg, mask=bg | (grow & ndimage.binary_dilation(bg, iterations=a.gap + 2)))
fg = ndimage.binary_fill_holes(~bg) & ~seeded & ~(bg & grow_extra)
if a.floor is not None:
    # near the floor only the dark shoes are character; grey floor shadow is cut
    yy = np.arange(H)[:, None] * np.ones((1, W))
    shoes = ndimage.binary_closing(lum < 0.45, iterations=3)
    fg &= ~((yy > a.floor * H) & ~shoes)
    fg &= ~((yy > (a.floor + 0.02) * H) & (lum > 0.5))   # light sole rims read as a fringe on dark
    fg = ndimage.binary_opening(fg, iterations=2)
out = np.where(fg, 0, 255).astype(np.uint8)
Image.fromarray(np.dstack([out, out, out])).save(a.out)
print('matte', a.out, f'{fg.mean() * 100:.1f}% character')
