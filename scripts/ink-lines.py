#!/usr/bin/env python3
"""Deepen line art after AI upscaling (which tends to thin and lighten outlines).
Darkens pixels that are darker than their neighbourhood (lines), leaves flat colour alone.
usage: ink-lines.py IN OUT [--radius 6] [--amount 0.9]"""
import argparse
import numpy as np
from PIL import Image
from scipy import ndimage
ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--radius', type=float, default=6); ap.add_argument('--amount', type=float, default=0.9)
a = ap.parse_args()
im = np.asarray(Image.open(a.src).convert('RGB')).astype(np.float32) / 255
lum = im.mean(2)
local = ndimage.gaussian_filter(lum, a.radius)
line = np.clip(local - lum, 0, 1)                      # how much darker than the surroundings
k = np.clip(1 - a.amount * line / (lum + 0.05), 0.35, 1.0)[..., None]
Image.fromarray((np.clip(im * k, 0, 1) * 255 + 0.5).astype(np.uint8)).save(a.out)
print('inked', a.out)
