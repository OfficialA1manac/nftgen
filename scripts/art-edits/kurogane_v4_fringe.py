#!/usr/bin/env python3
"""Kurogane Rai v4: redraw the front fringe as clean anime hair locks.

The fringe came from recolouring the original black hair, so its edges against the forehead
were torn and chipped. This replaces it:
  1. clear the old fringe (white hair, outlines, leftover strand wedges) back to skin,
     protecting the eyebrows, eyes and lids;
  2. draw 8 smooth tapered locks hanging from under the bandana, back to front, each with
     cel shading (grey shade side + under-band shadow), a highlight, a strand line and a
     crisp outline; short locks rest above the brows, one long lock falls between the
     eyes, side locks frame the face.

usage: kurogane_v4_fringe.py IN_X4 OUT_X4        (original-art px coordinates, x4 art)
"""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

src, dst = sys.argv[1:3]
K, SS = 4, 3
art = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
RX0, RY0, RX1, RY1 = 330, 70, 480, 150                       # working region (ref px)
x0, y0, cw, ch = RX0 * K, RY0 * K, (RX1 - RX0) * K, (RY1 - RY0) * K
crop = art[y0:y0 + ch, x0:x0 + cw].copy()
Yg, Xg = np.mgrid[0:ch, 0:cw].astype(np.float32)
X = RX0 + (Xg + 0.5) / K
Y = RY0 + (Yg + 0.5) / K

def draw_mask(fn):
    m = Image.new('L', (cw * SS, ch * SS), 0)
    fn(ImageDraw.Draw(m), lambda px, py: ((px - RX0) * K * SS, (py - RY0) * K * SS))
    return np.asarray(m.resize((cw, ch), Image.BOX)).astype(np.float32) / 255

def poly(pts):
    return draw_mask(lambda d, T: d.polygon([T(*p) for p in pts], fill=255)) > 0.5

def ellipse(cx, cy, rx, ry):
    return ((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2 < 1

# ------------------------------------------------------------------ 1. clear the old fringe
lum = crop.mean(2); sat = crop.max(2) - crop.min(2)
r_, g_, b_ = crop[..., 0], crop[..., 1], crop[..., 2]
skin = (r_ > g_) & (g_ > b_) & (sat > 0.12) & (lum > 0.40) & (lum < 0.93)
eyes = ellipse(377.5, 124.5, 17.5, 8.5) | ellipse(423.5, 117.5, 18.5, 8.5)
brows = (lum < 0.38) & (poly([(363, 109), (397, 109), (397, 117.5), (363, 117.5)])
                        | poly([(406, 103), (447, 97.5), (447, 107), (431, 109), (404, 114.5), (403, 108)]))
protect = eyes | brows
clear_zone = poly([(364, 90), (447, 90), (447, 104), (441, 112), (404, 106), (401, 128), (393, 128), (392, 110), (364, 110)])
clear = clear_zone & ~protect & ~skin
# ragged white scraps at the outer eye corners (inside the eye guard, but never part of the eye)
scraps = (poly([(357, 109), (366, 108.5), (367.5, 113), (366, 122.5), (359, 125)])
          | poly([(440.5, 110), (449, 110), (449, 125), (441.5, 125)]))
scraps &= (lum > 0.35) & ~skin
clear |= ndimage.binary_dilation(scraps, iterations=2) & ~(lum < 0.35)
# old temple strands between the right eye and the ear (the new side lock frames this now)
temple = poly([(442, 112), (450.5, 112), (448, 131.5), (437, 131.5), (437, 119), (441, 116.5)])
clear |= temple & ~skin
_, (iy, ix) = ndimage.distance_transform_edt(~(skin & ~clear), return_indices=True)
filled = crop[iy, ix]
filled = np.stack([ndimage.gaussian_filter(filled[..., c], 5.0) for c in range(3)], -1)
a = ndimage.gaussian_filter(clear.astype(np.float32), 0.8)[..., None]
crop = crop * (1 - a) + filled * a

# ------------------------------------------------------------------ 2. new locks
def ribbon(pts, w0, w1):
    pts = np.array(pts, np.float32)
    P = np.vstack([pts[0], pts, pts[-1]]); dense = []
    for i in range(1, len(P) - 2):
        for s in np.linspace(0, 1, 16, endpoint=False):
            p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
            dense.append(0.5 * (2 * p1 + (-p0 + p2) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s * s + (-p0 + 3 * p1 - 3 * p2 + p3) * s ** 3))
    dense.append(pts[-1]); dense = np.array(dense)
    tang = np.gradient(dense, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True) + 1e-6
    nrm = np.c_[-tang[:, 1], tang[:, 0]]
    t = np.linspace(0, 1, len(dense))[:, None]
    w = (w0 + (w1 - w0) * t ** 0.8) / 2 * (1 - 0.15 * np.sin(np.pi * t))   # slight waist, full root
    left, right = dense + nrm * w, dense - nrm * w
    return [tuple(p) for p in left] + [tuple(dense[-1] + tang[-1] * 1.2)] + [tuple(p) for p in right[::-1]]

TOP = 86.0                     # roots sit inside the existing hair mass under the bandana
locks = [  # centreline (root -> tip), root width, tip width  -- back to front; wide + overlapping
    ([(357.5, TOP + 2), (360, 104), (358.5, 121)], 15.0, 0.5),       # left side lock beside the left eye
    ([(448, TOP + 4), (451.5, 106), (450, 122)], 14.0, 0.5),         # right side lock beside the right eye
    ([(451, TOP), (454, 99), (458, 112.5)], 16.0, 0.5),              # right side, toward the ear
    ([(368, TOP), (369.5, 98), (365.5, 108.5)], 21.0, 0.5),          # over the left brow (outer)
    ([(437, TOP), (440, 99), (444.5, 110.5)], 19.0, 0.5),            # right of the right eye
    ([(382, TOP), (383.5, 99), (379.5, 108)], 21.0, 0.5),            # over the left brow (inner)
    ([(424, TOP), (426, 95.5), (424.5, 102)], 21.0, 0.5),            # over the right brow (outer)
    ([(411, TOP), (412.5, 96), (408.5, 102.5)], 21.0, 0.5),          # over the right brow (inner)
    ([(397, TOP), (398, 104), (396.2, 121)], 19.5, 0.4),             # centre lock between the eyes
]
hair = np.median(art[int((TOP - 6) * K):int((TOP - 1) * K), 370 * K:440 * K].reshape(-1, 3), axis=0).astype(np.float32)
hair_sh = hair * np.array([0.84, 0.86, 0.91], np.float32)
hair_dk = hair * np.array([0.70, 0.73, 0.80], np.float32)
line = np.array([0.150, 0.160, 0.205], np.float32)

def mask_of(polys):
    return draw_mask(lambda d, T: [d.polygon([T(*p) for p in P], fill=255) for P in polys])

outline_ok = np.clip((Y - (TOP + 6)) / 2.5, 0, 1)            # no outline across the roots (they sit in hair)
r = 1.05 * K
foot = np.hypot(*np.mgrid[-int(r) - 1:int(r) + 2, -int(r) - 1:int(r) + 2]) <= r
for c, w0, w1 in locks:
    m = mask_of([ribbon(c, w0, w1)])
    shade = mask_of([ribbon([(px + w0 * 0.24, py) for px, py in c], w0 * 0.46, w1)]) * m
    hi = mask_of([ribbon([(px - w0 * 0.22, py + 1.5) for px, py in c], w0 * 0.12, w1 * 0.4)]) * m * np.clip((Y - (TOP + 7)) / 4.0, 0, 1)
    def _strand(d, T, c=c, w0=w0):
        pts = [(px + w0 * 0.06, py) for px, py in c]
        pts = [(pts[0][0], pts[0][1] + 4)] + pts[1:-1] + [((pts[-2][0] + pts[-1][0]) / 2, (pts[-2][1] + pts[-1][1]) / 2)]
        d.line([T(*p) for p in pts], fill=255, width=max(1, int(0.45 * K * SS)), joint='curve')
    strand = draw_mask(_strand) * m * np.clip((Y - (TOP + 7)) / 4.0, 0, 1)
    ring = np.clip(ndimage.grey_dilation(m, footprint=foot) - m, 0, 1) * outline_ok
    crop = crop * (1 - ring[..., None]) + line * ring[..., None]
    shade = shade * np.clip((Y - (TOP + 4)) / 5.0, 0, 1)
    col = hair * (1 - shade[..., None]) + hair_sh * shade[..., None]
    col = col * (1 - 0.7 * hi[..., None]) + np.ones(3) * 0.7 * hi[..., None]
    col = col * (1 - 0.35 * strand[..., None]) + hair_dk * 0.35 * strand[..., None]
    crop = crop * (1 - m[..., None]) + col * m[..., None]

# soft shadow the fringe casts on the forehead
fr = np.clip(mask_of([ribbon(c, w0, w1) for c, w0, w1 in locks]), 0, 1)
cast = np.clip(ndimage.gaussian_filter(ndimage.shift(fr, (1.4 * K, 0.4 * K), order=1), 1.2 * K) - fr, 0, 1)
skin_now = (crop[..., 0] > crop[..., 1]) & (crop[..., 1] > crop[..., 2]) & ((crop.max(2) - crop.min(2)) > 0.1)
crop = crop * (1 - (0.22 * cast * skin_now)[..., None])

out = art.copy(); out[y0:y0 + ch, x0:x0 + cw] = np.clip(crop, 0, 1)
Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(dst)
print('ok', dst)
