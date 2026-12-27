# Writes the pictures of faces and of hair, a file each. Skin: colour, the two slopes of the relief, shade and roughness; strands: light,
# how solid, and which way they run (twice the angle). All but colour in greys, so that the compressor does not smear one into another.
import glob, os, sys
import numpy as np
from PIL import Image
src, out = sys.argv[1:3]; total = 0
def grid(cols, tiles):
    h, w = tiles[0].shape[:2]; o = np.zeros((h * -(-len(tiles) // cols), w * cols, 3), np.uint8)
    for i, t in enumerate(tiles): y, x = i // cols * h, i % cols * w; o[y:y + h, x:x + w] = t if t.ndim == 3 else t[..., None]
    return Image.fromarray(o)
def write(im, name, q):
    global total
    p = os.path.join(out, name); im.save(p, 'WEBP', quality=q, method=5); total += os.path.getsize(p)
load = lambda n: np.asarray(Image.open(os.path.join(src, n)))
for f in sorted(glob.glob(os.path.join(src, 'face-*.png'))):
    n = os.path.basename(f)[5:-4]; c, r, g = load(f'face-{n}.png'), load(f'relief-{n}.png'), load(f'rough-{n}.png'); write(grid(3, [c[..., :3], r[..., 0], r[..., 1], r[..., 2], g, np.full_like(g, 128)]), f'face-{n}.webp', 84)
i = 0
while os.path.exists(os.path.join(src, f'hair-{i}.png')): a = load(f'hair-{i}.png'); write(grid(2, [a[..., k] for k in range(4)]), f'hair{i}.webp', 78); i += 1
print('pictures of faces and hair', total // 1024, 'KB')
