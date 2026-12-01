#!/usr/bin/env python3
"""Kurogane Rai v2 edit of the user's own character art.

Changes from the source image: snow-white hair (from src_white.png), dark navy
jacket and lining, white/pale-gray cloud motifs on the sleeves and coat panels,
pale blue irises with star-shaped pupils and a faint silver shimmer.

usage: kurogane_v2.py <src_white.png> <out.png> [--debug dir]
"""
import sys, json, colorsys
import numpy as np
from PIL import Image
from scipy import ndimage

src, out = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
H, W, _ = im.shape
L = im.mean(2); sat = im.max(2) - im.min(2)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

# ------------------------------------------------------------ segmentation
fill = (L > 0.075) & (L < 0.32) & (sat < 0.12)
lab, _ = ndimage.label(fill)
def comp_at(x, y, r=6):
    win = lab[y - r:y + r + 1, x - r:x + r + 1]
    v, c = np.unique(win[win > 0], return_counts=True)
    return int(v[np.argmax(c)]) if len(v) else 0
coat_ids = {comp_at(x, y) for x, y in [(262, 500), (270, 850), (560, 330), (580, 760), (530, 790), (298, 830)]} - {0}
lining_ids = {comp_at(x, y) for x, y in [(530, 790), (298, 830), (415, 820)]} - {0}
pants_id = comp_at(360, 700)
coat_ids.discard(pants_id); lining_ids.discard(pants_id)
coat_fill = np.isin(lab, list(coat_ids))
lining_fill = np.isin(lab, list(lining_ids))
pants = lab == pants_id
dark = L < 0.32
region = ndimage.binary_closing(coat_fill, iterations=4) & dark & ~ndimage.binary_dilation(pants, iterations=1)
region |= coat_fill

# ------------------------------------------------------------ navy jacket
navy = np.array(colorsys.hls_to_rgb(222 / 360, 0.13, 0.42), np.float32)
navy_lining = np.array(colorsys.hls_to_rgb(224 / 360, 0.085, 0.40), np.float32)
ratio = np.clip(L / 0.11, 0, 2.2)[..., None]
col = np.where(lining_fill[..., None], navy_lining, navy)
res = np.where(region[..., None], np.clip(col * ratio, 0, 1), im)

# ------------------------------------------------------------ cloud motifs
SS = 4  # supersample
def cloud_mask(w, rot):
    n = int(w * SS * 1.6)
    Y, X = np.mgrid[0:n, 0:n].astype(np.float32) / SS - w * 0.8
    c, s = np.cos(rot), np.sin(rot)
    Xr, Yr = X * c + Y * s, -X * s + Y * c
    m = np.zeros_like(X, bool)
    for cx, cy, r in [(-0.27, 0.02, 0.21), (-0.02, -0.12, 0.27), (0.27, -0.02, 0.22), (0.44, 0.08, 0.13), (-0.44, 0.09, 0.12)]:
        m |= (Xr - cx * w) ** 2 + (Yr - cy * w) ** 2 < (r * w) ** 2
    m |= (np.abs(Xr) < 0.5 * w) & (Yr > -0.02 * w) & (Yr < 0.16 * w)
    m &= Yr < 0.16 * w
    curl = np.abs(np.hypot(Xr + 0.02 * w, Yr + 0.06 * w) - 0.11 * w) < 0.022 * w
    curl &= (Xr + 0.02 * w) > -0.02 * w
    shade = m & (Yr > 0.05 * w)
    return m, shade, curl
clouds = [(255, 300, 46, -0.1), (250, 465, 42, 0.12), (268, 690, 48, -0.06), (262, 880, 44, 0.1),
          (548, 262, 44, 0.1), (575, 375, 46, -0.12), (566, 690, 46, 0.08), (584, 865, 44, -0.1), (300, 380, 30, 0.2)]
inside = ndimage.binary_erosion(region, iterations=2)
outline = np.array(colorsys.hls_to_rgb(222 / 360, 0.10, 0.45), np.float32)
white = np.array([0.97, 0.97, 0.98], np.float32); gray = np.array([0.80, 0.82, 0.86], np.float32)
for cx, cy, w, rot in clouds:
    m, sh, curl = cloud_mask(w, rot)
    edge = ndimage.binary_dilation(m, iterations=int(1.6 * SS)) & ~m
    layer = np.zeros(m.shape + (4,), np.float32)
    layer[m] = np.r_[white, 1]; layer[sh] = np.r_[gray, 1]; layer[curl & m] = np.r_[gray * 0.9, 1]; layer[edge] = np.r_[outline, 1]
    n = m.shape[0] // SS
    small = layer[:n * SS, :n * SS].reshape(n, SS, n, SS, 4).mean((1, 3))
    x0, y0 = int(cx - n / 2), int(cy - n / 2)
    sl = (slice(y0, y0 + n), slice(x0, x0 + n))
    a = small[..., 3:4] * inside[sl][..., None]
    res[sl] = res[sl] * (1 - a) + small[..., :3] * a

# ------------------------------------------------------------ star eyes
eyes = []
for ex, ey in [(378, 125), (424, 118)]:
    b = (slice(ey - 16, ey + 17), slice(ex - 18, ex + 19))
    r, g, bl = (im[b][..., i] for i in range(3))
    lum = im[b].mean(2)
    iris = (r - g > 0.18) & (g < 0.5) & (bl < 0.45)            # red/orange iris, never skin
    iris = ndimage.binary_closing(iris, iterations=1)
    lab_i, nl = ndimage.label(iris)
    if nl > 1:
        sizes = ndimage.sum(iris, lab_i, range(1, nl + 1)); iris = lab_i == (1 + int(np.argmax(sizes)))
    sclera = (lum > 0.72) & ((im[b].max(2) - im[b].min(2)) < 0.16)
    opening = ndimage.binary_closing(iris | (sclera & ndimage.binary_dilation(iris, iterations=4)), iterations=1)
    ys, xs = np.where(iris)
    cy, cx = ys.mean() + b[0].start, xs.mean() + b[1].start
    rad_i = max(5.5, np.sqrt(iris.sum() / np.pi) * 1.15)
    eyes.append((float(cx), float(cy)))
    n = 34
    Y, X = np.mgrid[0:n * SS, 0:n * SS].astype(np.float32) / SS - n / 2
    X += (cx - round(cx)); Y += (cy - round(cy))
    rad = np.hypot(X, Y); ang = np.arctan2(Y, X) + np.pi / 2
    lay = np.zeros(rad.shape + (4,), np.float32)
    disc = rad < rad_i
    t_ = np.clip(rad / rad_i, 0, 1)[..., None]
    top = np.clip((-Y / rad_i + 1) / 2, 0, 1)[..., None]
    iris_col = np.array([0.70, 0.86, 1.0]) * (1 - 0.35 * t_) * (1 - 0.35 * top) + np.array([0.15, 0.25, 0.45]) * 0.35 * top
    lay[disc] = np.concatenate([iris_col, np.ones_like(t_)], -1)[disc]
    lay[np.abs(rad - rad_i) < 0.6] = [0.18, 0.27, 0.45, 1]          # limbal ring
    k = (np.cos(5 * ang) + 1) / 2
    star = rad < rad_i * 0.72 * (0.42 + 0.58 * k ** 2.2)
    lay[np.abs(rad - rad_i * 0.82) < 0.35] = [0.9, 0.93, 0.98, 1]   # silver shimmer
    lay[star] = [0.05, 0.08, 0.18, 1]
    hl = np.hypot(X + rad_i * 0.38, Y + rad_i * 0.42) < rad_i * 0.2
    lay[hl] = [1, 1, 1, 1]
    sm = lay.reshape(n, SS, n, SS, 4).mean((1, 3))
    x0, y0 = int(round(cx)) - n // 2, int(round(cy)) - n // 2
    sl = (slice(y0, y0 + n), slice(x0, x0 + n))
    cl = np.zeros((n, n), np.float32)
    oy, ox = y0 - b[0].start, x0 - b[1].start
    src_ = opening[max(0, oy):oy + n, max(0, ox):ox + n]
    cl[max(0, -oy):max(0, -oy) + src_.shape[0], max(0, -ox):max(0, -ox) + src_.shape[1]] = src_
    cl = ndimage.gaussian_filter(cl, 0.5)
    a = sm[..., 3:4] * cl[..., None]
    res[sl] = res[sl] * (1 - a) + sm[..., :3] * a

Image.fromarray((np.clip(res, 0, 1) * 255).astype(np.uint8)).save(out)
print(json.dumps({'eyes': eyes, 'coat_ids': sorted(coat_ids), 'lining_ids': sorted(lining_ids)}))
