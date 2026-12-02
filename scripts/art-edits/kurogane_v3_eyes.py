#!/usr/bin/env python3
"""Kurogane Rai: repaint both irises at x4 with bold BLACK star pupils that read at a glance.

Pale-blue iris (gradient + upper-lid shadow + dark limbal ring), a black 5-point star
with a thin bright rim so it pops off the iris, and crisp catchlights. Painted only inside
the eye opening, so lids and lashes stay on top.

usage: kurogane_v3_eyes.py IN_X4 OUT_X4
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

src, dst = sys.argv[1:3]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
SS = 4
# optional: --eye x,y,R,rot (pixels of IN) repeated; default = Kurogane Rai v3 x4 art
EYES = [((float(a.split(',')[0]), float(a.split(',')[1])), float(a.split(',')[2]), float(a.split(',')[3]))
        for a in sys.argv[3:] if a.count(',') == 3] or [
    ((1508.0, 501.0), 23.5, 0.0),
    ((1692.5, 472.0), 23.0, -0.06),
]

def star_dist(X, Y, R, ratio, rot):
    """Signed-ish coverage helper: >0 inside a 5-point star of outer radius R."""
    ang = np.arctan2(Y, X) - rot + np.pi / 2
    r = np.hypot(X, Y)
    seg = 2 * np.pi / 5
    a = np.mod(ang, seg) - seg / 2                      # -seg/2..seg/2, 0 at a point
    # edge radius of a star polygon between a point (R) and a notch (R*ratio)
    t = np.abs(a) / (seg / 2)
    p_out = np.array([R, 0.0]); p_in = np.array([R * ratio * np.cos(seg / 2), R * ratio * np.sin(seg / 2)])
    # ray-segment intersection radius for each angle
    dx, dy = p_in - p_out
    th = np.abs(a)
    num = p_out[0] * dy - p_out[1] * dx
    den = np.cos(th) * dy - np.sin(th) * dx
    edge = num / den
    return edge - r                                    # >0 inside (in px)

out = im.copy()
for (cx, cy), R, rot in EYES:
    n = int(R * 1.6)
    x0, y0 = int(cx) - n, int(cy) - n
    patch = im[y0:y0 + 2 * n, x0:x0 + 2 * n]
    r_, g_, b_ = patch[..., 0], patch[..., 1], patch[..., 2]
    lum = patch.mean(2)
    # eye opening = the light, neutral/bluish region (sclera + iris) enclosed by the dark lid lines,
    # taken as the connected blob at the centre. Pale skin is warm (red > blue) so it is excluded.
    neutral = (lum > 0.55) & (r_ - b_ < 0.035)
    bluish = (b_ - r_ > 0.08)
    cand = neutral | bluish
    lab, _ = ndimage.label(cand & ~(lum < 0.45))
    yy_, xx_ = np.mgrid[0:2 * n, 0:2 * n]
    near = np.hypot(yy_ - n, xx_ - n) < R * 0.5
    ids = np.unique(lab[near & (lab > 0)])
    opening = np.isin(lab, ids) & (np.hypot(yy_ - n, xx_ - n) < R * 1.45)
    opening = ndimage.binary_fill_holes(ndimage.binary_closing(opening, iterations=2)) & ~((lum < 0.4) & (b_ - r_ < 0.1))
    cov_open = ndimage.gaussian_filter(opening.astype(np.float32), 0.7)

    # supersampled coordinates (patch px, centred)
    m = 2 * n * SS
    Y, X = (np.mgrid[0:m, 0:m].astype(np.float32) + 0.5) / SS - n
    X -= (cx - int(cx)); Y -= (cy - int(cy))
    rr = np.hypot(X, Y)
    iris = np.clip((R - rr) * 1.2 + 0.5, 0, 1)
    # iris colour: pale centre -> deeper blue edge, upper-lid shadow, subtle radial fibres
    t = np.clip(rr / R, 0, 1)
    pale, deep = np.array([0.80, 0.91, 1.00]), np.array([0.36, 0.58, 0.92])
    col = pale * (1 - t[..., None] ** 1.6) + deep * (t[..., None] ** 1.6)
    shadow = np.clip((-Y - R * 0.05) / (R * 0.85), 0, 1) ** 1.2
    col *= (1 - 0.42 * shadow)[..., None]
    fibres = 0.04 * np.sin(np.arctan2(Y, X) * 26) * np.clip((rr - R * 0.55) / (R * 0.4), 0, 1)
    col = np.clip(col + fibres[..., None], 0, 1)
    limbal = np.clip(1 - np.abs(rr - (R - 1.6)) / 1.9, 0, 1)
    col = col * (1 - 0.85 * limbal[..., None]) + np.array([0.06, 0.09, 0.20]) * 0.85 * limbal[..., None]
    # black star pupil with a bright rim
    sd = star_dist(X, Y, R * 0.66, 0.46, rot)
    star = np.clip(sd * 1.3 + 0.5, 0, 1)
    rim = np.clip(1 - np.abs(sd + 1.3) / 1.0, 0, 1) * (1 - star)
    col = col * (1 - rim[..., None]) + np.array([0.93, 0.98, 1.0]) * rim[..., None]
    col = col * (1 - star[..., None]) + np.array([0.02, 0.025, 0.04]) * star[..., None]
    # catchlights: big upper-left, small lower-right
    hl1 = np.clip((1 - np.hypot((X + R * 0.38) / (R * 0.24), (Y + R * 0.36) / (R * 0.19))) * 6, 0, 1)
    hl2 = np.clip((1 - np.hypot((X - R * 0.36) / (R * 0.10), (Y - R * 0.34) / (R * 0.10))) * 6, 0, 1) * 0.85
    hl = np.maximum(hl1, hl2)
    col = col * (1 - hl[..., None]) + hl[..., None]
    # sclera inside the opening but outside the iris: soft white with lid shadow
    scl = np.array([0.95, 0.96, 1.0]) * (1 - 0.25 * np.clip((-Y + R * 0.2) / R, 0, 1))[..., None]
    full = col * iris[..., None] + scl * (1 - iris[..., None])
    small = full.reshape(2 * n, SS, 2 * n, SS, 3).mean((1, 3))
    a = cov_open[..., None]
    out[y0:y0 + 2 * n, x0:x0 + 2 * n] = patch * (1 - a) + small * a

Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(dst)
print('ok', dst)
