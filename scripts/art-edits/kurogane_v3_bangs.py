#!/usr/bin/env python3
"""Kurogane Rai: finish the white-hair conversion in the bangs.

The white-hair edit left some of the ORIGINAL black hair visible: strand tips over the
forehead above the right brow, the strand that falls between the eyes, and a skin-coloured
blob where a hair tip ended beside the left eye. Recolour those to the same white hair
(thin dark outline kept, so they read as clean white locks). Eyebrows and eye lines are
outside the zones and untouched.

usage: kurogane_v3_bangs.py IN_X4 OUT_X4 ORIGINAL   (zones in original-art px, x4 art)
"""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

src, dst = sys.argv[1:3]
K = 4
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
H, W = im.shape[:2]

def poly(pts):
    m = Image.new('L', (W, H), 0)
    ImageDraw.Draw(m).polygon([(x * K, y * K) for x, y in pts], fill=255)
    return np.asarray(m) > 0

lum = im.mean(2)
sat = im.max(2) - im.min(2)
r_, g_, b_ = im[..., 0], im[..., 1], im[..., 2]
skin = (r_ > g_) & (g_ > b_) & (sat > 0.12) & (lum > 0.45) & (lum < 0.92)
white = (lum > 0.72) & (sat < 0.12)
yy, xx = np.mgrid[0:H, 0:W]
X, Y = xx / K, yy / K
line = np.array([0.20, 0.21, 0.26], np.float32)
hair_base = np.array([0.885, 0.895, 0.925], np.float32)

def inpaint(img, mask, source):
    """Fill mask from the nearest source pixel colour, then smooth inside the mask."""
    _, (iy, ix) = ndimage.distance_transform_edt(~source, return_indices=True)
    filled = img[iy, ix]
    sm = np.stack([ndimage.gaussian_filter(filled[..., c], 1.5) for c in range(3)], -1)
    a = ndimage.gaussian_filter(mask.astype(np.float32), 0.7)[..., None]
    return img * (1 - a) + sm * a

# 1) Black strand between the eyes (traced path), removed down to where it becomes the nose line.
path_y = np.array([92, 95, 100, 105, 110, 113.5]); path_x = np.array([376.4, 376.8, 378.0, 383.5, 385.8, 387.0])
px_ = np.interp(Y, path_y, path_x)
strand = (np.abs(X - px_) < 3.2) & (Y > 93.5) & (Y < 113.5) & (lum < 0.5)
strand = ndimage.binary_dilation(strand, iterations=2) & (np.abs(X - px_) < 4.0) & (Y > 93) & (Y < 114) & ~white
out = inpaint(im, strand, skin & ~strand)

# 2) Black strand tips above the right brow -> white hair joined to the bangs.
# The whole strip above the right brow becomes white hair (bangs resting on the brow);
# its left edge follows the clean skin triangle beside it.
zoneA = poly([(418.5, 88), (442, 90), (442, 100.5), (432, 102.2), (420, 104.4), (415.6, 105.4), (416.6, 97)])
keep_brow = (lum < 0.3) & (Y > np.interp(X, [415, 420, 432, 442], [104.6, 103.8, 101.6, 100.2]))
newhair = zoneA & ~keep_brow
near = ndimage.binary_dilation(zoneA, iterations=4 * K) & ~zoneA & white
hair_local = np.median(im[near], axis=0)
a_hard = ndimage.gaussian_filter(newhair.astype(np.float32), 0.7)
a_soft = ndimage.gaussian_filter(newhair.astype(np.float32), 3.0 * K)
a = np.where(white & ~newhair, a_soft, a_hard)[..., None]          # soft into hair, crisp at the brow
out = out * (1 - a) + hair_local * a

# 3) Blob beside the left eye (a hair tip that ended up skin-coloured): fill with the hair next to it.
orig = np.asarray(Image.open(sys.argv[3]).convert('RGB').resize((W, H), Image.BILINEAR)).astype(np.float32) / 255
orig_hair = orig.mean(2) < 0.38
# the skin-coloured patch is exactly this little square beside the eye (not hair in the original either)
cur = out
cur_skin = (cur[..., 0] > cur[..., 1]) & (cur[..., 1] > cur[..., 2]) & ((cur.max(2) - cur.min(2)) > 0.08)
blob = (((np.hypot(X - 362.4, Y - 117.2) < 5.6) & orig_hair)
        | ((X > 360.3) & (X < 366.6) & (Y > 114.3) & (Y < 121.6) & (cur_skin | (cur.mean(2) > 0.45))))
blob &= ~((lum < 0.35) & (X > 365.2))
nearL = ndimage.binary_dilation(blob, iterations=3 * K) & ~blob & white
hair_left = np.median(im[nearL], axis=0)
a = np.where(white & ~blob, ndimage.gaussian_filter(blob.astype(np.float32), 2.0 * K), ndimage.gaussian_filter(blob.astype(np.float32), 0.7))[..., None]
out = out * (1 - a) + hair_left * a

# 4) Right temple: black strand tips between the eye and ear, and the black sideburn below the
#    ear -> white hair. Fill the inside of each dark piece; its edge stays as the outline,
#    so the jaw and ear lines are kept.
zoneR = (poly([(439, 116), (450, 115.5), (450.5, 131), (445, 131.5), (439, 122)])
         | poly([(442.5, 133.5), (456, 133.5), (456, 159), (446, 159), (442.5, 146)]))
pieces = (out.mean(2) < 0.45) & zoneR
inside = ndimage.binary_erosion(pieces, iterations=int(0.9 * K))
inside = ndimage.binary_propagation(inside, mask=pieces) & ndimage.binary_erosion(pieces, iterations=int(0.9 * K) - 1)
d_in = ndimage.distance_transform_edt(inside)
shade = np.clip(1 - d_in / (1.8 * K), 0, 1) * 0.5           # greyer near the edges, like the hair's cel shade
hair_grey = np.array([0.74, 0.76, 0.82], np.float32)
fillc = hair_base * (1 - shade[..., None]) + hair_grey * shade[..., None]
a = ndimage.gaussian_filter(inside.astype(np.float32), 0.6)[..., None]
out = out * (1 - a) + fillc * a

# Thin hair outline wherever the (new) white hair meets skin in the edited zones.
hair_now = white | newhair | blob
edited = ndimage.binary_dilation(strand | newhair | blob, iterations=3 * K)
ring = ndimage.binary_dilation(hair_now, iterations=int(0.7 * K)) & ~hair_now & edited & (out.mean(2) > 0.4)
ring = ndimage.gaussian_filter(ring.astype(np.float32), 0.6)[..., None]
out = out * (1 - ring) + line * ring
Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(dst)
print('ok', dst, int(strand.sum()), 'strand px', int(newhair.sum()), 'new hair px', int(blob.sum()), 'blob px')
