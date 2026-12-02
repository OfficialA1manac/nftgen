"""Shared cut-out for animate-art.py and export-interactive.py.

cutout() removes the flat background (flood fill from the borders, optionally on
a separate --matte image), feathers and de-fringes the edge, and resamples to a
working height. Returns (rgb float32 HxWx3, alpha float32 HxW, k) where k is
working px per reference px (reference = the image the coordinates refer to).
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage


def cutout(src_path, matte_path=None, work_height=None, coord_height=None, sharpen=1.0):
    src = Image.open(src_path).convert('RGB')
    key = Image.open(matte_path).convert('RGB') if matte_path else src.copy()
    if key.size != src.size:
        key = key.resize(src.size, Image.LANCZOS)
    coord_h = coord_height or src.size[1]
    if work_height and work_height != src.size[1]:
        f = work_height / src.size[1]
        nsz = (round(src.size[0] * f), work_height)
        src, key = src.resize(nsz, Image.LANCZOS), key.resize(nsz, Image.LANCZOS)
    W, H = src.size
    k = H / coord_h
    if sharpen:
        from PIL import ImageFilter
        src = src.filter(ImageFilter.UnsharpMask(radius=1.6, percent=int(85 * sharpen), threshold=2))

    key = key.copy()
    for p in [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1), (W // 2, 0), (W // 2, H - 1), (0, H // 2), (W - 1, H // 2)]:
        if sum(key.getpixel(p)) > 600:
            ImageDraw.floodfill(key, p, (255, 0, 255), thresh=38)
    kk = np.asarray(key).astype(np.int16)
    bgmask = (kk[..., 0] == 255) & (kk[..., 1] == 0) & (kk[..., 2] == 255)
    if matte_path:
        mk = np.asarray(Image.open(matte_path).convert('L').resize(src.size, Image.BILINEAR))
        if np.mean((mk > 20) & (mk < 235)) < 0.02:
            bgmask = mk > 127          # binary matte (make-matte.py): white = background, used as-is
    rgb = np.asarray(src).astype(np.float32) / 255
    if matte_path:
        # The matte is coarse (traced at its own, lower resolution). Snap the edge to the
        # high-res art: inside a narrow band around the coarse edge, near-white pixels that
        # connect to the background are background, so the cut lands on the art's line work.
        fg = ~bgmask
        r = max(2, round(3 * k))
        outer = ndimage.binary_dilation(fg, iterations=r)
        inner_fg = ndimage.binary_erosion(fg, iterations=r)
        lum = rgb.mean(2); sat = rgb.max(2) - rgb.min(2)
        whiteish = (lum > 0.9) & (sat < 0.08)
        grow = ~outer | (outer & ~inner_fg & whiteish)
        lab, _ = ndimage.label(grow)
        keep = np.unique(lab[~outer]); keep = keep[keep > 0]
        bgmask = bgmask | np.isin(lab, keep)          # snapping only ever removes character pixels, never adds
    alpha = ndimage.binary_opening(~bgmask, iterations=max(1, round(k * 0.5))).astype(np.float32)
    alpha = ndimage.gaussian_filter(alpha, 0.65)          # ~1 px anti-aliasing, not a blur
    inner = ndimage.grey_erosion(rgb, size=(3, 3, 1))
    edge = ((alpha > 0.02) & (alpha < 0.98))[..., None]
    rgb = np.where(edge, np.minimum(rgb, inner + 0.08), rgb)
    return rgb.astype(np.float32), alpha.astype(np.float32), k


def pads(W0, H0):
    """Transparent margin (top, sides) so the aura can extend past the art."""
    return round(0.14 * H0), round(0.2 * W0)
