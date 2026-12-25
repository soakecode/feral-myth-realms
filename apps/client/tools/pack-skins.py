# Writes the pictures of bodies, clothes and weapons. Each sheet is one image of six squares: colour, the two slopes of the
# relief, shade, roughness and kind of surface, in greys so that the compressor does not smear one into another.
import sys
import numpy as np
from PIL import Image
raw, n, size, out, own = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5:]
a = np.fromfile(raw, np.uint8).reshape(2, n + len(own), size, size, 4)
def sheet(c, r):
    s = c.shape[0]; w = np.zeros((s * 2, s * 3, 3), np.uint8); w[:s, :s] = c[..., :3]
    for x, y, ch in ((1, 0, r[..., 0]), (2, 0, r[..., 1]), (0, 1, r[..., 2]), (1, 1, r[..., 3]), (2, 1, c[..., 3])): w[y * s:y * s + s, x * s:x * s + s] = ch[..., None]
    return Image.fromarray(w)
total = 0; small = 96; tiles = []
for i in range(n):
    im = sheet(a[0, i], a[1, i]); p = f'{out}skin{i}.webp'; im.save(p, 'WEBP', quality=82, method=6); import os; total += os.path.getsize(p)
    f = size // small; q = a[:, i].reshape(2, small, f, small, f, 4).astype(np.float32).mean((2, 4)).round().astype(np.uint8); tiles.append(np.asarray(sheet(q[0], q[1])))
# the hero's own arms: loaded one at a time, whoever is being played
for i, name in enumerate(own): p = f'{out}{name}.webp'; sheet(a[0, n + i], a[1, n + i]).save(p, 'WEBP', quality=84, method=6); total += os.path.getsize(p)
Image.fromarray(np.concatenate(tiles)).save(out + 'skins.webp', 'WEBP', quality=80, method=6)
print(n, 'sheets', total // 1024, 'KB, first look', os.path.getsize(out + 'skins.webp') // 1024, 'KB')
