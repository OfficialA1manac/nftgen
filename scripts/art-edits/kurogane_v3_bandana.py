#!/usr/bin/env python3
"""Kurogane Rai v3: navy cloud bandana tied high on the head, knot + two tails on the left.

Paints directly on the x4 upscaled art (crisp at 4K) and writes a matching matte
so the cut-out keeps the tails that stick out past the original silhouette.

usage: kurogane_v3_bandana.py SRC_X4 ORIGINAL OUT_X4 OUT_MATTE
  SRC_X4    x4 art (v2 edit, upscaled)       ORIGINAL  unedited original (matte source)
Coordinates below are in original-art pixels (848x1264); K = 4 maps them to the x4 art.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

src_p, orig_p, out_p, matte_p = sys.argv[1:5]
K = 4
SS = 3                                    # supersampling for drawn shapes
art = np.asarray(Image.open(src_p).convert('RGB')).astype(np.float32) / 255
orig = Image.open(orig_p).convert('RGB')
Hx, Wx = art.shape[:2]

# Work only on the head region (ref px).
RX0, RY0, RX1, RY1 = 240, 0, 520, 190
cx0, cy0, cw, ch = RX0 * K, RY0 * K, (RX1 - RX0) * K, (RY1 - RY0) * K
crop = art[cy0:cy0 + ch, cx0:cx0 + cw].copy()
crop0 = crop.copy()                       # untouched hair, used for the locks that fall over the band

# Silhouette (hair + head) from the original on white, to clip the band to the head.
o = orig.copy()
ImageDraw.floodfill(o, (0, 0), (255, 0, 255), thresh=38)
oo = np.asarray(o)
sil = ~((oo[..., 0] == 255) & (oo[..., 1] == 0) & (oo[..., 2] == 255))
sil = ndimage.binary_dilation(ndimage.binary_opening(sil, iterations=1), iterations=2)
silx = np.asarray(Image.fromarray(sil.astype(np.uint8) * 255).resize((orig.width * K, orig.height * K), Image.BILINEAR)).astype(np.float32) / 255
silx = ndimage.gaussian_filter(silx[cy0:cy0 + ch, cx0:cx0 + cw], 1.2)

# Ref-space grids for the crop.
Y, X = np.mgrid[0:ch, 0:cw].astype(np.float32)
x = RX0 + (X + 0.5) / K
y = RY0 + (Y + 0.5) / K

# ------------------------------------------------------------ band geometry
XC = 402.0
def yc(xx): return 63.0 + 0.0052 * (xx - XC) ** 2 - 0.15 * (xx - XC)   # follows skull + head tilt
def hh(xx): return np.maximum(6.0, 10.5 - 0.0009 * (xx - XC) ** 2)    # foreshortened at the sides
XL, XR = 331.0, 477.0
dv = hh(x) - np.abs(y - yc(x))                                       # >0 inside band (ref px)
# band ends curve around the skull (ellipse), so the band reads as wrapping behind the head
skull = 1 - np.hypot((x - 402) / 69.0, (y - 84) / 80)
band = np.clip(dv * K + 0.5, 0, 1) * np.clip(skull * 70 * K + 0.5, 0, 1)
v = np.clip((y - (yc(x) - hh(x))) / (2 * hh(x)), 0, 1)                # 0 top edge .. 1 bottom edge

# ------------------------------------------------------------ knot + tails (drawn, supersampled)
def draw_mask(draw_fn):
    im = Image.new('L', (cw * SS, ch * SS), 0)
    draw_fn(ImageDraw.Draw(im), lambda px, py: ((px - RX0) * K * SS, (py - RY0) * K * SS))
    return np.asarray(im.resize((cw, ch), Image.BOX)).astype(np.float32) / 255

def ribbon(pts, w0, w1):
    """Tapered ribbon polygon along a polyline (ref px)."""
    pts = np.array(pts, np.float32)
    # densify with Catmull-Rom for a smooth flowing curve
    dense = []
    P = np.vstack([pts[0], pts, pts[-1]])
    for i in range(1, len(P) - 2):
        for s in np.linspace(0, 1, 12, endpoint=False):
            p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
            dense.append(0.5 * ((2 * p1) + (-p0 + p2) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s * s + (-p0 + 3 * p1 - 3 * p2 + p3) * s ** 3))
    dense.append(pts[-1]); dense = np.array(dense)
    tang = np.gradient(dense, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True) + 1e-6
    nrm = np.c_[-tang[:, 1], tang[:, 0]]
    w = np.linspace(w0, w1, len(dense))[:, None] / 2
    left, right = dense + nrm * w, dense - nrm * w
    # pointed, slightly angled tip
    return [tuple(p) for p in left] + [tuple(dense[-1] + tang[-1] * w1)] + [tuple(p) for p in right[::-1]]

KNOT = (331.0, 96.0)
tailA = ribbon([(KNOT[0] - 2, KNOT[1]), (317, 101), (304, 109), (294, 119), (288, 131)], 14.0, 4.0)
tailB = ribbon([(KNOT[0] - 1, KNOT[1] + 3), (323, 112), (319, 124), (317, 135), (317, 145)], 12.0, 3.5)
tA = draw_mask(lambda d, T: d.polygon([T(*p) for p in tailA], fill=255))
tB = draw_mask(lambda d, T: d.polygon([T(*p) for p in tailB], fill=255))
def _knot(d, T):
    d.ellipse([*T(KNOT[0] - 8.5, KNOT[1] - 6.0), *T(KNOT[0] + 6.0, KNOT[1] + 6.5)], fill=255)
    d.ellipse([*T(KNOT[0] - 6.0, KNOT[1] - 8.5), *T(KNOT[0] + 2.0, KNOT[1] - 1.0)], fill=255)
knot = draw_mask(_knot)

# ------------------------------------------------------------ colours (sampled from the jacket)
navy = np.array([26, 38, 64], np.float32) / 255
navy_hi = np.array([46, 66, 108], np.float32) / 255
navy_sh = np.array([13, 19, 33], np.float32) / 255
line = np.array([7, 9, 16], np.float32) / 255
white = np.array([0.97, 0.97, 0.98], np.float32); gray = np.array([0.80, 0.82, 0.86], np.float32)

def paint(img, cov, rgb, outline_px=1.5):
    """Draw an outlined shape: dark lineart ring, then the fill on top."""
    r = outline_px * K
    ring = np.clip(ndimage.grey_dilation(cov, footprint=(np.hypot(*np.mgrid[-int(r):int(r) + 1, -int(r):int(r) + 1]) <= r)), 0, 1)
    ring = ndimage.gaussian_filter(ring, 0.6)
    img = img * (1 - ring[..., None]) + line * ring[..., None]
    rgb = rgb if rgb.ndim == 3 else np.broadcast_to(rgb, img.shape)
    return img * (1 - cov[..., None]) + rgb * cov[..., None]

# Soft cast shadow of the band on the hair just below it.
below = y - (yc(x) + hh(x))
shadow = np.clip(1 - below / 5.0, 0, 1) * (below > -0.5) * silx * np.clip((x - XL) * K, 0, 1) * np.clip((XR - x) * K, 0, 1)
light = (crop.mean(2) > 0.55)
crop = crop * (1 - 0.28 * (shadow * light)[..., None])

# Tails (behind the knot), darker toward the tips and a fold highlight along one edge.
dist_knot = np.hypot(x - KNOT[0], y - KNOT[1])
tail_rgb = navy[None, None] * (1 - np.clip(dist_knot / 70, 0, 0.45))[..., None]
def fold_hi(cov):
    edge = np.clip(cov - ndimage.shift(cov, (2.2 * K, 0.6 * K), order=1), 0, 1)
    return ndimage.gaussian_filter(edge, 0.8 * K)
crop = paint(crop, tB, np.clip(tail_rgb * 0.85, 0, 1))
crop = crop + (navy_hi - navy) * (0.9 * fold_hi(tB))[..., None]
crop = paint(crop, tA, tail_rgb)
crop = crop + (navy_hi - navy) * (1.1 * fold_hi(tA))[..., None]

# Band: highlight near the top, shadow toward the bottom (cel-shaded steps, softened).
step_hi = np.clip((0.26 - v) * 14, 0, 1)
step_sh = np.clip((v - 0.62) * 14, 0, 1)
band_rgb = navy * (1 - step_hi - step_sh)[..., None] + navy_hi * step_hi[..., None] + navy_sh * step_sh[..., None]
crop = paint(crop, band, band_rgb)

# Fabric creases fanning from the knot.
crease = np.zeros_like(band)
for k_, off in enumerate([-3.0, 2.0, 6.0]):
    yy0 = yc(x) + off * hh(x) / 10.5
    reach = 22 + 6 * k_
    crease += np.exp(-((y - yy0 - (x - XL) * 0.12 * (k_ - 1)) / 0.55) ** 2) * np.clip(1 - (x - XL) / reach, 0, 1)
crease = np.clip(crease, 0, 1) * band
crop = crop * (1 - 0.55 * crease[..., None]) + navy_sh * 0.55 * crease[..., None]

# Clouds on the band (same motif as the jacket), rotated with the band slope.
def cloud_mask(w, rot, SSc=4):
    n = int(w * SSc * 1.6)
    YY, XX = np.mgrid[0:n, 0:n].astype(np.float32) / SSc - w * 0.8
    c, s = np.cos(rot), np.sin(rot)
    Xr, Yr = XX * c + YY * s, -XX * s + YY * c
    m = np.zeros_like(XX, bool)
    for ccx, ccy, r in [(-0.27, 0.02, 0.21), (-0.02, -0.12, 0.27), (0.27, -0.02, 0.22), (0.44, 0.08, 0.13), (-0.44, 0.09, 0.12)]:
        m |= (Xr - ccx * w) ** 2 + (Yr - ccy * w) ** 2 < (r * w) ** 2
    m |= (np.abs(Xr) < 0.5 * w) & (Yr > -0.02 * w) & (Yr < 0.16 * w)
    m &= Yr < 0.16 * w
    curl = np.abs(np.hypot(Xr + 0.02 * w, Yr + 0.06 * w) - 0.11 * w) < 0.022 * w
    curl &= (Xr + 0.02 * w) > -0.02 * w
    shade = m & (Yr > 0.05 * w)
    edge = ndimage.binary_dilation(m, iterations=int(1.4 * SSc)) & ~m
    layer = np.zeros(m.shape + (4,), np.float32)
    layer[m] = np.r_[white, 1]; layer[shade] = np.r_[gray, 1]; layer[curl & m] = np.r_[gray * 0.9, 1]; layer[edge] = np.r_[line, 1]
    nn = m.shape[0] // SSc
    return layer[:nn * SSc, :nn * SSc].reshape(nn, SSc, nn, SSc, 4).mean((1, 3))

inner_band = np.clip(ndimage.grey_erosion(band, size=(5, 5)), 0, 1)
for bx, w in [(368.0, 21.0), (433.0, 21.0)]:
    slope = 2 * 0.0052 * (bx - XC) - 0.15
    m = cloud_mask(w * K, float(np.arctan(slope)), SSc=2)
    n = m.shape[0]
    px, py = int((bx - RX0) * K - n / 2), int((yc(bx) + 1.0 - RY0) * K - n / 2)
    sl = (slice(py, py + n), slice(px, px + n))
    a = m[..., 3:4] * inner_band[sl][..., None]
    crop[sl] = crop[sl] * (1 - a) + m[..., :3] * a

# Knot on top, with a pinched crease in the middle.
knot_rgb = np.broadcast_to(navy, crop.shape).copy()
kd = np.hypot((x - KNOT[0]) / 7, (y - KNOT[1]) / 6.5)
knot_rgb = knot_rgb * (1 - 0.35 * np.clip(kd, 0, 1))[..., None] + navy_hi * (0.5 * np.clip(1 - np.hypot(x - KNOT[0] + 2, y - KNOT[1] + 2.5) / 3.5, 0, 1))[..., None]
crop = paint(crop, knot, knot_rgb)
pinch = np.zeros_like(knot)
for ang, ln in [(0.35, 5.5), (-0.9, 4.5), (2.4, 4.0)]:
    ux, uy = np.cos(ang), np.sin(ang)
    along = (x - KNOT[0] + 1) * ux + (y - KNOT[1]) * uy
    across = -(x - KNOT[0] + 1) * uy + (y - KNOT[1]) * ux
    pinch += np.exp(-(across / 0.45) ** 2) * np.clip(1 - np.abs(along - ln / 2) / (ln / 2), 0, 1)
pinch = np.clip(pinch, 0, 1) * np.clip(ndimage.grey_erosion(knot, size=(7, 7)), 0, 1)
crop = crop * (1 - 0.75 * pinch[..., None]) + line * 0.75 * pinch[..., None]

# Hair locks falling OVER the band, so it reads as tied around the head under the hair.
# Each lock is a tapered spike filled with the original hair texture from just above it.
locks = [  # x, base width, length below band top, lean (ref px)
    (353, 12, 19, -4), (367, 8, 9, -2), (382, 14, 25, 1), (399, 9, 13, 1),
    (413, 15, 27, 3), (441, 10, 15, 3), (457, 12, 21, 5), (469, 14, 22, 5), (477, 10, 16, 6),
]
def lock_poly(lx, w, ln, lean):
    top = yc(lx) - hh(lx) - 4
    pts = []
    for s_ in np.linspace(0, 1, 12):                      # left edge, curved like a strand clump
        pts.append((lx - w / 2 * (1 - s_) ** 1.35 + lean * s_ ** 1.6 - 1.6 * np.sin(np.pi * s_) * np.sign(lean or 1), top + (ln + 4) * s_))
    for s_ in np.linspace(1, 0, 12)[1:]:
        pts.append((lx + w / 2 * (1 - s_) ** 1.35 + lean * s_ ** 1.6 - 0.4 * np.sin(np.pi * s_) * np.sign(lean or 1), top + (ln + 4) * s_))
    return pts
lockm = draw_mask(lambda d, T: [d.polygon([T(*p) for p in lock_poly(*L)], fill=255) for L in locks])
lockm *= np.clip(skull * 69 * K + 0.5, 0, 1) + (1 - np.clip(skull * 69 * K + 0.5, 0, 1)) * silx
SH = 14 * K                                               # sample hair texture from above the band
hairtex = ndimage.shift(crop0, (SH, 0, 0), order=1, mode='nearest')
# soft shadow the locks cast onto the band, then the outlined locks
lsh = np.clip(ndimage.gaussian_filter(ndimage.shift(lockm, (1.5 * K, 0.8 * K), order=1), 1.2 * K) - lockm, 0, 1) * band
crop = crop * (1 - 0.6 * lsh[..., None])
hairline = np.array([0.24, 0.25, 0.29], np.float32)
r_ = 1.1 * K
ring = np.clip(ndimage.grey_dilation(lockm, footprint=(np.hypot(*np.mgrid[-int(r_):int(r_) + 1, -int(r_):int(r_) + 1]) <= r_)), 0, 1) * band
ring = ndimage.gaussian_filter(ring, 0.6)
crop = crop * (1 - ring[..., None]) + hairline * ring[..., None]
# lock shading: slightly grey toward the tips so they read as separate strands
tipshade = np.clip((y - (yc(x) - hh(x))) / 26, 0, 1) * 0.12
crop = crop * (1 - lockm[..., None]) + np.clip(hairtex * (1 - tipshade[..., None]), 0, 1) * lockm[..., None]
# strand lines inside each clump, like the original hair's line work
def _strands(d, T):
    for lx, w, ln, lean in locks:
        top = yc(lx) - hh(lx) - 4
        for off in (-0.22, 0.18):
            pts = [T(lx + off * w * (1 - s_) + lean * s_ ** 1.6 * 0.9, top + (ln + 4) * s_ * 0.85) for s_ in np.linspace(0.15, 1, 10)]
            d.line(pts, fill=150, width=max(1, int(0.55 * K * SS)))
strand = draw_mask(_strands) * ndimage.grey_erosion(lockm, size=(5, 5))
crop = crop * (1 - 0.55 * strand[..., None]) + hairline * 0.55 * strand[..., None]

out = art.copy()
out[cy0:cy0 + ch, cx0:cx0 + cw] = np.clip(crop, 0, 1)
Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(out_p)

# Matte: original with the new shapes filled dark so the flood fill keeps them.
cover = np.clip(band + tA + tB + knot, 0, 1)
cover = ndimage.binary_dilation(cover > 0.3, iterations=2 * K)
full = np.zeros((Hx, Wx), bool); full[cy0:cy0 + ch, cx0:cx0 + cw] = cover
fm = np.asarray(Image.fromarray(full.astype(np.uint8) * 255).resize(orig.size, Image.BOX)) > 40
mo = np.asarray(orig).copy(); mo[fm] = (20, 24, 36)
Image.fromarray(mo).save(matte_p)
print('ok', out_p, matte_p)

# Flutter map (reference res): where the tails sway. 0 at the knot -> 1 toward the tips,
# never on the face (x >= 345).
fl = np.zeros((Hx, Wx), np.float32); fl[cy0:cy0 + ch, cx0:cx0 + cw] = np.clip(tA + tB, 0, 1)
fl = np.asarray(Image.fromarray((fl * 255).astype(np.uint8)).resize(orig.size, Image.BOX)).astype(np.float32) / 255
fl = ndimage.grey_dilation(fl, size=(21, 21)); fl = ndimage.gaussian_filter(fl, 4)
ry_, rx_ = np.mgrid[0:orig.height, 0:orig.width].astype(np.float32)
def ss_(e0, e1, v):
    u_ = np.clip((v - e0) / (e1 - e0), 0, 1); return u_ * u_ * (3 - 2 * u_)
fl *= ss_(6, 40, np.hypot(rx_ - KNOT[0], ry_ - KNOT[1])) * ss_(345, 330, rx_)
flutter_p = matte_p.replace('.png', '_flutter.png')
Image.fromarray((np.clip(fl, 0, 1) * 255 + 0.5).astype(np.uint8)).save(flutter_p)
print('flutter', flutter_p)
