#!/usr/bin/env python3
"""Animate a finished character illustration into a looping power-up NFT.

The artwork itself is used as-is (no redraw), so the result looks exactly
like the source art. On top of it:
  - background removal (flood fill from the borders, optionally from --matte)
  - wind: hair and coat flaps sway, stronger during the power-up
  - breathing bob, camera push-in and shake at the peak
  - power aura from the character's own silhouette, eye glow, embers

Resolution independent: coordinates and amplitudes are given in a reference
image space (--coord-height, the height of the original art) and scaled to the
working art; screen-space sizes scale with the output size (tuned at 1080).

usage: animate-art.py SRC OUTDIR --eyes x,y x,y --hue 205 [--size 2160] [--fps 60]
       [--seconds 4] [--matte IMG] [--coord-height 1264] [--work-height 2600] [--workers 2]
"""
import argparse, math, os, subprocess
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFilter  # noqa
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--eyes', nargs='+', default=['378,125', '424,118'])
ap.add_argument('--hue', type=float, default=0)
ap.add_argument('--hue2', type=float, default=None, help='second form colour (e.g. 278 purple): timeline idle -> hue -> hue2 -> back')
ap.add_argument('--size', type=int, default=1080)
ap.add_argument('--fps', type=int, default=24)
ap.add_argument('--seconds', type=float, default=4.0)
ap.add_argument('--coat-band', default='310,550')
ap.add_argument('--coat-top', type=float, default=560)
ap.add_argument('--hair-bottom', type=float, default=130)
ap.add_argument('--matte', default=None, help='cut out using this image (e.g. the unedited original)')
ap.add_argument('--coord-height', type=float, default=None, help='height of the image the coordinates refer to')
ap.add_argument('--work-height', type=int, default=None, help='resample the art to this height first')
ap.add_argument('--workers', type=int, default=2)
ap.add_argument('--flutter', default=None, help='grayscale map (reference res) of loose cloth that flutters, e.g. bandana tails')
ap.add_argument('--iris-r', type=float, default=5.85, help='iris radius (reference px); eye glow rings it')
ap.add_argument('--frame-scale', type=float, default=1.0, help='1 = full body; 1.6 = head to knees (bigger face/eyes)')
ap.add_argument('--frame-top', type=float, default=None, help='screen y (0-1) of the art top edge when framing closer')
ap.add_argument('--idle', type=float, default=0.0, help='resting power level (0 = no glow, 0.2 = light glow)')
ap.add_argument('--crf', type=int, default=14)
ap.add_argument('--gif-size', type=int, default=720)
ap.add_argument('--gif-fps', type=int, default=12)
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
NF = int(round(a.fps * a.seconds))

def hsv(h, s, v):
    import colorsys
    r, g, b = colorsys.hsv_to_rgb((h % 360) / 360, s, v)
    return np.array([r, g, b], np.float32)

# ---------------------------------------------------------------- load + cut-out
from artcut import cutout, pads
rgb, alpha, k = cutout(a.src, a.matte, a.work_height, a.coord_height)
H, W = alpha.shape
kS = a.size / 1080                       # tuned-at-1080 screen px -> output px
art = np.dstack([rgb, alpha]).astype(np.float32)
# Transparent margin so the aura can extend beyond the art's own canvas.
W0, H0 = W, H
PT, PX = pads(W0, H0)
art = np.pad(art, ((PT, 0), (PX, PX), (0, 0)))
alpha = art[..., 3]
H, W = art.shape[:2]

# ---------------------------------------------------------------- warp fields
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
yy -= PT; xx -= PX                        # field coordinates stay in unpadded art space
def ss(e0, e1, x):
    u = np.clip((x - e0) / (e1 - e0), 0, 1); return u * u * (3 - 2 * u)
b0, b1 = (float(v) * k for v in a.coat_band.split(','))
outside = np.maximum(ss(b0 + 10 * k, b0 - 40 * k, xx), ss(b1 - 10 * k, b1 + 40 * k, xx))
coatW = (ss(a.coat_top * k, (a.coat_top + 380) * k, yy) * outside).astype(np.float32)
hairW = ss(a.hair_bottom * k, 10 * k, yy).astype(np.float32)
torsoW = ss(H0 * 0.85, H0 * 0.15, yy).astype(np.float32)
if a.flutter:
    flW = np.asarray(Image.open(a.flutter).convert('L').resize((W0, H0), Image.BILINEAR)).astype(np.float32) / 255
    flW = np.pad(flW, ((PT, 0), (PX, PX)))
else:
    flW = np.zeros((H, W), np.float32)

# Aura works on a half-resolution grid (it is blurred anyway).
AH, AW = (H + 1) // 2, (W + 1) // 2
sil_dist_half = ndimage.distance_transform_edt(~(alpha[::2, ::2] > 0.5)).astype(np.float32) * 2
ayy, axx = np.mgrid[0:AH, 0:AW].astype(np.float32)

def _sm(x): x = min(1.0, max(0.0, x)); return x * x * (3 - 2 * x)
if a.hue2 is None:
    # idle -> power: ramp 0.25-0.45, hold, release 0.85-1
    def power(t):
        u = _sm((t - 0.25) / 0.2) if t < 0.85 else 1 - _sm((t - 0.85) / 0.15)
        return a.idle + (1 - a.idle) * u
    def form2(t): return 0.0
    SURGES = [0.45 * a.seconds]
else:
    # idle -> blue (0.10-0.22) -> second form (0.45-0.55) -> back to blue (0.80-0.88) -> idle (0.88-1)
    def power(t):
        u = _sm((t - 0.10) / 0.12) if t < 0.88 else 1 - _sm((t - 0.88) / 0.12)
        return a.idle + (1 - a.idle) * u
    def form2(t):
        return _sm((t - 0.45) / 0.10) if t < 0.8 else 1 - _sm((t - 0.80) / 0.08)
    SURGES = [0.215 * a.seconds, 0.545 * a.seconds]

rng = np.random.default_rng(7)
N_EMB = 90
emb = np.c_[rng.uniform(-0.15, 1.15, N_EMB), rng.uniform(0, 1, N_EMB), rng.uniform(0.6, 1.6, N_EMB), rng.uniform(2, 7, N_EMB), rng.uniform(0, 1, N_EMB)]
noise = ndimage.gaussian_filter(rng.normal(size=(316 * 2, 212)), (14, 1.6), mode='wrap')   # tall streaks = flame tongues
noise = ((noise - noise.min()) / (noise.max() - noise.min())).astype(np.float32)
col = hsv(a.hue, 0.95, 1.0)
col_dark = hsv(a.hue, 1.0, 0.35)
hot = hsv(a.hue + 38, 0.55, 1.0)
S = a.size
scale = S * 0.9 * a.frame_scale / H0
ox = (S - W0 * scale) / 2
oy = S * a.frame_top if a.frame_top is not None else S * 0.975 - H0 * scale
eyes = [tuple(float(v) * k for v in e.split(',')) for e in a.eyes]

yS, xS = np.mgrid[0:S, 0:S].astype(np.float32)
bg_r = np.hypot((xS - S / 2) / S, (yS - S * 0.48) / S)
vignette = np.clip(1.15 - bg_r * 0.6, 0, 1)[..., None]
base0 = np.clip(0.11 - bg_r * 0.09, 0.02, 1)[..., None] * np.array([1.0, 0.92, 0.95], np.float32)
floor = np.clip((yS - S * 0.9) / (S * 0.1), 0, 1)[..., None]
base0 = base0 * (1 - floor * 0.35) + floor * 0.35 * np.array([0.08, 0.06, 0.06], np.float32)
glow_field = np.clip(0.7 - bg_r, 0, 1)[..., None]

def blur_big(img, sigma):
    """Gaussian blur via a 4x-downsampled pass (large sigmas at 4K)."""
    sm = ndimage.zoom(img, 0.25, order=1)
    sm = ndimage.gaussian_filter(sm, sigma / 4)
    return ndimage.zoom(sm, (img.shape[0] / sm.shape[0], img.shape[1] / sm.shape[1]), order=1)[:img.shape[0], :img.shape[1]]

def frame(i):
    t = i / NF
    P, V = power(t), form2(t)
    hue_t = a.hue + ((a.hue2 - a.hue) * V if a.hue2 is not None else 0)
    col, col_dark, hot = hsv(hue_t, 0.95, 1.0), hsv(hue_t, 1.0, 0.35), hsv(hue_t + 38 - 22 * V, 0.55, 1.0)
    P = P * (1 + 0.18 * V)                       # second form: stronger aura, wind and push-in
    TAU = 2 * math.pi
    wind = 0.35 + 1.0 * P
    dx = (coatW * (math.sin(TAU * t * 2) * 7 + math.sin(TAU * t * 5 + 1.3) * 3 * P - 6 * P) * wind
          + hairW * (math.sin(TAU * t * 3 + 0.4) * 2.2 - 3.5 * P) * wind
          + flW * (np.sin(TAU * t * 3 + 0.8 + yy / (22 * k)) * 4.0 - 8 * P) * wind) * k
    dy = (torsoW * (math.sin(TAU * t * 2) * 1.6 - 3 * P) + coatW * (-4 * P) * np.abs(np.sin(TAU * t * 4 + xx / (60 * k)))
          + flW * (np.sin(TAU * t * 4 + xx / (16 * k)) * 2.5 * (0.6 + P) - 3 * P)) * k
    coords = [yy + PT - dy, xx + PX - dx]
    warped = np.dstack([ndimage.map_coordinates(art[..., c], coords, order=1, mode='constant') for c in range(4)])

    canvas = base0 + (col_dark * 0.55 * P)[None, None, :] * glow_field

    zoom = 1.0 + 0.22 * P
    ts = t * a.seconds
    shake, flash = (0, 0), 0.0
    for sg in SURGES:                            # surge = the moment a form is reached
        d_ = ts - sg
        if -0.08 < d_ < 0.28:
            shake = (math.sin(d_ / 4 * 977) * 6 * kS, math.cos(d_ / 4 * 613) * 4 * kS)
        if abs(d_ - 0.02) < 0.028:
            flash = max(flash, (1 - abs(d_ - 0.02) / 0.028) * 0.35)
    sc = scale * zoom
    cx0 = ox - (W0 * sc - W0 * scale) / 2 + shake[0] - PX * sc
    cy0 = oy - (H0 * sc - H0 * scale) * 0.12 + shake[1] - PT * sc

    def place(img, mode=None):
        im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
        im = im.resize((round(W * sc), round(H * sc)), Image.LANCZOS)
        outi = Image.new(im.mode, (S, S))
        outi.paste(im, (round(cx0), round(cy0)))
        return np.asarray(outi).astype(np.float32) / 255

    if P > 0.01:
        # Distance from the (warped) silhouette, on the half-res grid.
        d = ndimage.map_coordinates(sil_dist_half, [ayy - dy[::2, ::2] / 2, axx - dx[::2, ::2] / 2], order=1, mode='nearest')
        rise = (t * 3.0) % 1.0
        nz = ndimage.shift(noise, (-rise * noise.shape[0], 0), order=1, mode='wrap')
        nz = np.clip(ndimage.zoom(nz, (AH / nz.shape[0], AW / nz.shape[1]), order=3)[:AH, :AW], 0, 1)
        # second, finer octave rising faster -> crisper flame tongues
        n2 = np.tile(noise, (2, 2))
        n2 = ndimage.shift(n2, (-((t * 5.0) % 1.0) * n2.shape[0] / 2, 0), order=1, mode='wrap')
        n2 = np.clip(ndimage.zoom(n2, (AH / n2.shape[0], AW / n2.shape[1]), order=1)[:AH, :AW], 0, 1)
        nz = 0.62 * nz + 0.38 * n2
        reach = (24 + 64 * P) * k
        up = np.clip(1.25 - (ayy * 2 - PT) / H0, 0.4, 1.25)
        flame = np.clip(1 - d / (reach * up * (0.15 + 1.6 * nz ** 2)), 0, 1) * (d > 0)
        flame = ndimage.gaussian_filter(flame, 0.8 * k) * P
        fl = place(flame)
        canvas = canvas + fl[..., None] * col[None, None, :] * 1.05 + (fl ** 3)[..., None] * hot[None, None, :] * 0.9
        canvas = canvas + blur_big(fl, 22 * kS)[..., None] * col[None, None, :] * 0.45

    ov = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    dr = ImageDraw.Draw(ov)
    for ex0, ey0, spd, sz, ph in emb:
        y = (ey0 - t * spd * (0.6 + P)) % 1.0
        x = ex0 + math.sin(TAU * (t * 2 + ph)) * 0.02
        X, Y = x * S, y * S
        a_ = int(255 * (0.25 + 0.75 * P) * (0.4 + 0.6 * abs(math.sin(TAU * (t * 3 + ph)))))
        c = (np.clip(col * 255 + 60 * ph, 0, 255)).astype(int)
        s_ = sz * (0.7 + 0.6 * P) * kS
        dr.polygon([(X, Y - s_), (X + s_ * 0.6, Y), (X, Y + s_), (X - s_ * 0.6, Y)], fill=(int(c[0]), int(c[1]), int(c[2]), a_))
    ov = ov.filter(ImageFilter.GaussianBlur(0.6 * kS))
    o = np.asarray(ov).astype(np.float32) / 255
    canvas = canvas * (1 - o[..., 3:4]) + o[..., :3] * o[..., 3:4]

    fig = place(warped)
    fa = fig[..., 3:4]
    figrgb = fig[..., :3]
    if P > 0.01:
        rim = np.clip(ndimage.gaussian_filter(fa[..., 0], 1.2 * kS) - ndimage.grey_erosion(fa[..., 0], size=(round(5 * kS) | 1,) * 2), 0, 1)
        figrgb = figrgb + rim[..., None] * col[None, None, :] * 0.9 * P
    canvas = canvas * (1 - fa) + figrgb * fa

    # Eye glow, computed in a local window around each eye.
    R = int(140 * kS)
    emid = sum(e[0] for e in eyes) / len(eyes)
    for ex, ey in eyes:
        sd = -1.0 if ex < emid else 1.0                 # streak points outward, never across the face
        exs, eys = cx0 + (ex + PX) * sc, cy0 + (ey + PT) * sc
        x0, x1 = max(0, int(exs) - R), min(S, int(exs) + R)
        y0, y1 = max(0, int(eys) - R // 3), min(S, int(eys) + R // 3)
        X, Y = xS[y0:y1, x0:x1], yS[y0:y1, x0:x1]
        r = np.hypot(X - exs, Y - eys)
        Ri = a.iris_r * k * sc                       # iris radius on screen: glow rings it, star stays visible
        eq = np.hypot((X - exs) / (2.1 * Ri), (Y - eys + 0.25 * Ri) / (0.7 * Ri))   # soft eye-shaped glow, kept off the iris
        g = np.exp(-1.8 * eq ** 2) * (0.12 + 0.38 * P) * ss(0.95 * Ri, 1.6 * Ri, r)
        g = g + np.exp(-(r / ((9 + 12 * P) * kS)) ** 2) * 0.14 * P * ss(1.1 * Ri, 1.8 * Ri, r)
        if P > 0.5:
            L = 80 * P * kS
            ox_ = (X - exs) * sd - Ri                        # distance outward past the iris
            g = g + np.exp(-((Y - eys) / (1.6 * kS)) ** 2) * np.clip(1 - ox_ / L, 0, 1) * (ox_ > -0.2 * Ri) * (ox_ < L) * 0.8 * (P - 0.5) * 2
        canvas[y0:y1, x0:x1] += g[..., None] * col[None, None, :]

    if flash > 0:
        canvas = canvas + flash
    canvas = canvas * vignette
    im = Image.fromarray((np.clip(canvas, 0, 1) * 255 + 0.5).astype(np.uint8))
    im.save(f'{a.out}/f{i:04d}.png')
    if i == int(NF * 0.62):
        im.save(f'{a.out}/still.png')
    return i

if __name__ == '__main__':
    with Pool(a.workers) as pool:
        for n, _ in enumerate(pool.imap_unordered(frame, range(NF)), 1):
            print(f'frame {n}/{NF}', flush=True)
    level = '5.2' if S > 1920 and a.fps > 30 else ('5.1' if S > 1920 else '4.2')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(a.fps), '-i', f'{a.out}/f%04d.png', '-c:v', 'libx264', '-crf', str(a.crf),
                    '-preset', 'slow', '-profile:v', 'high', '-level:v', level, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f'{a.out}/anim.mp4'], check=True)
    pal = f'{a.out}/pal.png'
    vf = f'fps={a.gif_fps},scale={a.gif_size}:-1:flags=lanczos'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(a.fps), '-i', f'{a.out}/f%04d.png', '-vf', f'{vf},palettegen=stats_mode=full', pal], check=True)
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(a.fps), '-i', f'{a.out}/f%04d.png', '-i', pal, '-lavfi', f'{vf}[x];[x][1:v]paletteuse=dither=sierra2_4a', '-loop', '0', f'{a.out}/anim.gif'], check=True)
    print('done', a.out)
