#!/usr/bin/env python3
"""4x anime-art upscaler (Real-ESRGAN x4plus_anime_6B) in pure NumPy.

No PyTorch needed: the .pth checkpoint is unpickled directly and the RRDBNet
forward pass is run with im2col + BLAS matmuls, tile by tile.

usage: upscale.py MODEL.pth IN.png OUT.png [--tile 160] [--pad 12]
"""
import argparse, io, pickle, time, zipfile
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('model'); ap.add_argument('inp'); ap.add_argument('out')
ap.add_argument('--tile', type=int, default=160); ap.add_argument('--pad', type=int, default=12)
a = ap.parse_args()

# ------------------------------------------------------------ load checkpoint
def load_pth(path):
    zf = zipfile.ZipFile(path)
    root = zf.namelist()[0].split('/')[0]
    dtypes = {'FloatStorage': np.float32, 'HalfStorage': np.float16, 'DoubleStorage': np.float64, 'LongStorage': np.int64}

    class U(pickle.Unpickler):
        def find_class(self, mod, name):
            if name == '_rebuild_tensor_v2':
                def rebuild(storage, offset, size, stride, *rest):
                    arr, = storage
                    item = arr.itemsize
                    return np.lib.stride_tricks.as_strided(arr[offset:], shape=size, strides=[s * item for s in stride]).copy()
                return rebuild
            if mod == 'collections' and name == 'OrderedDict':
                import collections; return collections.OrderedDict
            if name.endswith('Storage'):
                return name
            return super().find_class(mod, name)

        def persistent_load(self, pid):
            _, stype, key, _, numel = pid
            buf = zf.read(f'{root}/data/{key}')
            return (np.frombuffer(buf, dtype=dtypes[stype if isinstance(stype, str) else stype.__name__])[:numel],)

    obj = U(io.BytesIO(zf.read(f'{root}/data.pkl'))).load()
    return obj.get('params_ema', obj.get('params', obj))

P = {k: v.astype(np.float32) for k, v in load_pth(a.model).items()}
n_block = 1 + max(int(k.split('.')[1]) for k in P if k.startswith('body.') and k.split('.')[1].isdigit())

# ------------------------------------------------------------ ops
def conv(x, name):
    w, b = P[name + '.weight'], P[name + '.bias']
    O, C, kh, kw = w.shape
    _, H, W = x.shape
    xp = np.pad(x, ((0, 0), (1, 1), (1, 1)), mode='reflect' if False else 'constant')
    win = np.lib.stride_tricks.sliding_window_view(xp, (3, 3), axis=(1, 2))  # C,H,W,3,3
    cols = np.ascontiguousarray(win.transpose(1, 2, 0, 3, 4)).reshape(H * W, C * 9)
    y = cols @ w.reshape(O, C * 9).T + b
    return y.T.reshape(O, H, W)

lrelu = lambda x: np.where(x > 0, x, 0.2 * x)
up2 = lambda x: x.repeat(2, axis=1).repeat(2, axis=2)

def rdb(x, p):
    x1 = lrelu(conv(x, p + '.conv1'))
    x2 = lrelu(conv(np.concatenate([x, x1]), p + '.conv2'))
    x3 = lrelu(conv(np.concatenate([x, x1, x2]), p + '.conv3'))
    x4 = lrelu(conv(np.concatenate([x, x1, x2, x3]), p + '.conv4'))
    x5 = conv(np.concatenate([x, x1, x2, x3, x4]), p + '.conv5')
    return x5 * 0.2 + x

def net(img):  # img 3,H,W in [0,1]
    feat = conv(img, 'conv_first')
    body = feat
    for i in range(n_block):
        r = body
        for j in (1, 2, 3):
            r = rdb(r, f'body.{i}.rdb{j}')
        body = r * 0.2 + body
    feat = feat + conv(body, 'conv_body')
    feat = lrelu(conv(up2(feat), 'conv_up1'))
    feat = lrelu(conv(up2(feat), 'conv_up2'))
    return conv(lrelu(conv(feat, 'conv_hr')), 'conv_last')

# ------------------------------------------------------------ tiled run
src = np.asarray(Image.open(a.inp).convert('RGB')).astype(np.float32) / 255
H, W, _ = src.shape
out = np.zeros((H * 4, W * 4, 3), np.float32)
T, pad = a.tile, a.pad
tiles = [(y, x) for y in range(0, H, T) for x in range(0, W, T)]
t0 = time.time()
for k, (y, x) in enumerate(tiles):
    y0, x0 = max(0, y - pad), max(0, x - pad)
    y1, x1 = min(H, y + T + pad), min(W, x + T + pad)
    o = net(src[y0:y1, x0:x1].transpose(2, 0, 1)).transpose(1, 2, 0)
    ty, tx = (y - y0) * 4, (x - x0) * 4
    th, tw = min(T, H - y) * 4, min(T, W - x) * 4
    out[y * 4:y * 4 + th, x * 4:x * 4 + tw] = o[ty:ty + th, tx:tx + tw]
    el = time.time() - t0
    print(f'tile {k + 1}/{len(tiles)}  {el:.0f}s  eta {el / (k + 1) * (len(tiles) - k - 1):.0f}s', flush=True)
Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(a.out)
print('saved', a.out, out.shape)
