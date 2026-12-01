#!/usr/bin/env python3
"""Animate a finished character illustration into a looping power-up NFT.

The artwork itself is used as-is (no redraw), so the result looks exactly
like the source art. On top of it:
  - background removal (flood fill from the borders)
  - wind: hair and coat flaps sway, stronger during the power-up
  - breathing bob, camera push-in and shake at the peak
  - power aura from the character's own silhouette, eye glow, embers

usage: animate-art.py SRC OUTDIR --eyes x,y x,y --hue 0 [--size 1080] [--frames 96]
       [--coat-band 310,550 --coat-top 560 --hair-bottom 130]
"""
import argparse, math, os, subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--eyes', nargs='+', default=['378,125', '424,118'])
ap.add_argument('--hue', type=float, default=0)
ap.add_argument('--size', type=int, default=1080)
ap.add_argument('--frames', type=int, default=96)
ap.add_argument('--fps', type=int, default=24)
ap.add_argument('--coat-band', default='310,550')
ap.add_argument('--coat-top', type=float, default=560)
ap.add_argument('--hair-bottom', type=float, default=130)
ap.add_argument('--matte', default=None, help='cut out using this image (e.g. the unedited original)')
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)

def hsv(h, s, v):
    import colorsys
    r, g, b = colorsys.hsv_to_rgb((h % 360) / 360, s, v)
    return np.array([r, g, b], np.float32)

# ---------------------------------------------------------------- cut-out
src = Image.open(a.src).convert('RGB')
W, H = src.size
key = (Image.open(a.matte).convert('RGB') if a.matte else src).copy()
for p in [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1), (W // 2, 0), (W // 2, H - 1), (0, H // 2), (W - 1, H // 2)]:
    if sum(key.getpixel(p)) > 600:
        ImageDraw.floodfill(key, p, (255, 0, 255), thresh=38)
k = np.asarray(key).astype(np.int16)
bgmask = (k[..., 0] == 255) & (k[..., 1] == 0) & (k[..., 2] == 255)
alpha = (~bgmask).astype(np.float32)
alpha = ndimage.binary_opening(alpha > 0.5, iterations=1).astype(np.float32)
alpha = ndimage.gaussian_filter(alpha, 0.8)                 # feathered edge
rgb = np.asarray(src).astype(np.float32) / 255
# De-fringe: pull edge pixels toward the inner colour so no white halo remains.
inner = ndimage.grey_erosion(rgb, size=(3, 3, 1))
edge = ((alpha > 0.02) & (alpha < 0.98))[..., None]
rgb = np.where(edge, np.minimum(rgb, inner + 0.08), rgb)
art = np.dstack([rgb, alpha])

# ---------------------------------------------------------------- warp fields
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
ss = lambda e0, e1, x: np.clip((x - e0) / (e1 - e0), 0, 1) ** 2 * (3 - 2 * np.clip((x - e0) / (e1 - e0), 0, 1))
b0, b1 = map(float, a.coat_band.split(','))
outside = np.maximum(ss(b0 + 10, b0 - 40, xx), ss(b1 - 10, b1 + 40, xx))
coatW = ss(a.coat_top, a.coat_top + 380, yy) * outside            # coat flaps outside the legs
hairW = ss(a.hair_bottom, 10, yy)                                  # hair above the brow line
torsoW = ss(H * 0.85, H * 0.15, yy)                                # breathing lift fades to the feet

sil = alpha > 0.5
sil_dist = ndimage.distance_transform_edt(~sil)

# ---------------------------------------------------------------- power curve
def power(t):
    """0 calm -> 1 full power. Ramp 0.25-0.45, hold, release 0.85-1."""
    if t < 0.25: return 0.0
    if t < 0.45: x = (t - 0.25) / 0.2; return x * x * (3 - 2 * x)
    if t < 0.85: return 1.0
    x = (t - 0.85) / 0.15; return 1 - x * x * (3 - 2 * x)

rng = np.random.default_rng(7)
N_EMB = 90
emb = np.c_[rng.uniform(-0.15, 1.15, N_EMB), rng.uniform(0, 1, N_EMB), rng.uniform(0.6, 1.6, N_EMB), rng.uniform(2, 7, N_EMB), rng.uniform(0, 1, N_EMB)]
noise = ndimage.gaussian_filter(rng.normal(size=(H // 4 * 2, W // 4)), (14, 1.6))  # tall streaks = flame tongues
noise = (noise - noise.min()) / (noise.max() - noise.min())

col = hsv(a.hue, 0.95, 1.0)
col_dark = hsv(a.hue, 1.0, 0.35)
S = a.size
fig_h = S * 0.9
scale = fig_h / H
ox = (S - W * scale) / 2
oy = S * 0.975 - H * scale
eyes = [tuple(map(float, e.split(','))) for e in a.eyes]

yS, xS = np.mgrid[0:S, 0:S].astype(np.float32)
bg_r = np.hypot((xS - S / 2) / S, (yS - S * 0.48) / S)

def frame(t):
    P = power(t)
    TAU = 2 * math.pi
    # --- warp the art (backward map: sample source at x - dx)
    wind = (0.35 + 1.0 * P)
    dx = coatW * (math.sin(TAU * t * 2) * 7 + math.sin(TAU * t * 5 + 1.3) * 3 * P - 6 * P) * wind \
        + hairW * (math.sin(TAU * t * 3 + 0.4) * 2.2 - 3.5 * P) * wind
    dy = torsoW * (math.sin(TAU * t * 2) * 1.6 - 3 * P) + coatW * (-4 * P) * np.abs(np.sin(TAU * t * 4 + xx / 60))
    coords = [yy - dy, xx - dx]
    warped = np.dstack([ndimage.map_coordinates(art[..., c], coords, order=1, mode='constant') for c in range(4)])
    al = warped[..., 3]

    # --- background (stage): dark radial + floor band
    base = np.clip(0.11 - bg_r * 0.09, 0.02, 1)[..., None] * np.array([1.0, 0.92, 0.95], np.float32)
    base = base + (col_dark * 0.55 * P)[None, None, :] * np.clip(0.7 - bg_r, 0, 1)[..., None]
    floor = np.clip((yS - S * 0.9) / (S * 0.1), 0, 1)[..., None]
    base = base * (1 - floor * 0.35) + floor * 0.35 * np.array([0.08, 0.06, 0.06])
    canvas = base.copy()

    # --- camera: slight push-in with power, shake at the surge
    zoom = 1.0 + 0.22 * P
    shake = (math.sin(t * 977) * 6, math.cos(t * 613) * 4) if 0.43 < t < 0.52 else (0, 0)
    sc = scale * zoom
    cx0 = ox - (W * sc - W * scale) / 2 + shake[0]
    cy0 = oy - (H * sc - H * scale) * 0.12 + shake[1]

    def place(img):  # img HxWxC float -> SxSxC
        im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)) if img.ndim == 3 and img.shape[2] in (3, 4) else Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
        im = im.resize((round(W * sc), round(H * sc)), Image.LANCZOS)
        outi = Image.new(im.mode, (S, S))
        outi.paste(im, (round(cx0), round(cy0)))
        return np.asarray(outi).astype(np.float32) / 255

    # --- aura: dilated silhouette x rising noise
    if P > 0.01:
        d = ndimage.distance_transform_edt(~(al > 0.5))
        rise = (t * 3.0) % 1.0
        nz = ndimage.shift(noise, (-rise * noise.shape[0], 0), order=1, mode='wrap')
        nz = ndimage.zoom(nz, (H / nz.shape[0], W / nz.shape[1]), order=3)[:H, :W]
        nz = np.clip(nz, 0, 1)
        reach = 16 + 40 * P
        up = np.clip(1.25 - yy / H, 0.4, 1.25)                     # flames reach further above
        flame = np.clip(1 - d / (reach * up * (0.15 + 1.6 * nz ** 2)), 0, 1) * (d > 0)
        flame = ndimage.gaussian_filter(flame, 2.5) * P
        fl = place(flame)
        hot = hsv(a.hue + 38, 0.55, 1.0)
        canvas = canvas + fl[..., None] * col[None, None, :] * 1.05 + (fl ** 3)[..., None] * hot[None, None, :] * 0.9
        canvas = canvas + ndimage.gaussian_filter(fl, 22)[..., None] * col[None, None, :] * 0.45

    # --- embers
    ov = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    dr = ImageDraw.Draw(ov)
    for ex0, ey0, spd, sz, ph in emb:
        y = (ey0 - t * spd * (0.6 + P)) % 1.0
        x = ex0 + math.sin(TAU * (t * 2 + ph)) * 0.02
        X, Y = x * S, y * S
        a_ = int(255 * (0.25 + 0.75 * P) * (0.4 + 0.6 * abs(math.sin(TAU * (t * 3 + ph)))))
        c = (np.clip(col * 255 + 60 * ph, 0, 255)).astype(int)
        s_ = sz * (0.7 + 0.6 * P) * S / 1080
        dr.polygon([(X, Y - s_), (X + s_ * 0.6, Y), (X, Y + s_), (X - s_ * 0.6, Y)], fill=(int(c[0]), int(c[1]), int(c[2]), a_))
    ov = ov.filter(ImageFilter.GaussianBlur(0.6))
    o = np.asarray(ov).astype(np.float32) / 255
    canvas = canvas * (1 - o[..., 3:4]) + o[..., :3] * o[..., 3:4]

    # --- figure (alpha over)
    fig = place(warped)
    fa = fig[..., 3:4]
    figrgb = fig[..., :3]
    if P > 0.01:  # rim light from the aura
        rim = np.clip(ndimage.gaussian_filter(fa[..., 0], 2) - ndimage.grey_erosion(fa[..., 0], size=(7, 7)), 0, 1)
        figrgb = figrgb + rim[..., None] * col[None, None, :] * 0.9 * P
    canvas = canvas * (1 - fa) + figrgb * fa

    # --- eye glow
    glow = np.zeros((S, S), np.float32)
    for ex, ey in eyes:
        exs = cx0 + (ex - float(np.mean(dx[int(ey), int(ex)] if False else 0))) * sc
        eys = cy0 + ey * sc
        r = np.hypot(xS - exs, yS - eys)
        glow += np.exp(-(r / (2.5 + 3.5 * P)) ** 2) * (0.5 + 1.2 * P) + np.exp(-(r / (8 + 10 * P)) ** 2) * 0.22 * P
        if P > 0.5:  # light streak trailing from the eye
            streak = np.exp(-((yS - eys) / 1.6) ** 2) * np.clip(1 - (exs - xS) / (110 * P), 0, 1) * (xS < exs) * (xS > exs - 110 * P)
            glow += streak * 0.8 * (P - 0.5) * 2
    canvas = canvas + glow[..., None] * col[None, None, :]

    # --- flash at the surge
    if 0.448 < t < 0.462:
        canvas = canvas + (1 - abs(t - 0.455) / 0.007) * 0.35
    # vignette
    canvas = canvas * np.clip(1.15 - bg_r * 0.6, 0, 1)[..., None]
    return Image.fromarray((np.clip(canvas, 0, 1) * 255).astype(np.uint8))

frames = []
for i in range(a.frames):
    im = frame(i / a.frames)
    im.save(f'{a.out}/f{i:03d}.png')
    if i == int(a.frames * 0.62):
        im.save(f'{a.out}/still.png')
    print(f'frame {i + 1}/{a.frames}', end='\r', flush=True)
print()
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(a.fps), '-i', f'{a.out}/f%03d.png', '-c:v', 'libx264', '-crf', '17',
                '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f'{a.out}/anim.mp4'], check=True)
pal = f'{a.out}/pal.png'
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(a.fps), '-i', f'{a.out}/f%03d.png', '-vf', 'fps=12,scale=720:-1:flags=lanczos,palettegen=stats_mode=full', pal], check=True)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(a.fps), '-i', f'{a.out}/f%03d.png', '-i', pal, '-lavfi', 'fps=12,scale=720:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=sierra2_4a', '-loop', '0', f'{a.out}/anim.gif'], check=True)
print('done', a.out)
