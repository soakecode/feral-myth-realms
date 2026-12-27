# Writes the pictures of bodies, clothes and weapons. Each sheet is one image of six squares: colour, the two slopes of the
# relief, shade, roughness and kind of surface, in greys so that the compressor does not smear one into another.
import hashlib, json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
raw, n, size, out, own = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5:]
a = np.fromfile(raw, np.uint8).reshape(2, n + len(own), size, size, 4)
def filled(c, r):
    """Nothing is left blank between one patch and the next: from afar it would show as a pale line."""
    blank = (c[..., 0] == 128) & (c[..., 1] == 128) & (c[..., 2] == 128) & (c[..., 3] == 166) & (r[..., 3] == 217) & (r[..., 2] == 255)
    if not .02 < blank.mean() < 1: return c, r
    y, x = distance_transform_edt(blank, return_distances=False, return_indices=True); c, r = c[y, x], r[y, x]; soft = np.stack([gaussian_filter(c[..., k].astype(np.float32), 5) for k in range(3)], -1); deep = np.clip(distance_transform_edt(blank) / 8 - .5, 0, 1)[..., None]
    c[..., :3] = np.round(c[..., :3] * (1 - deep) + soft * deep); return c, r
for i in range(n): a[0, i], a[1, i] = filled(a[0, i].copy(), a[1, i].copy())
# a sheet that has not changed is not written again
memo = os.path.join(os.path.dirname(raw), 'sheets.json'); seen = json.load(open(memo)) if os.path.exists(memo) else {}
def write(p, c, r, q):
    k = hashlib.sha1(c.tobytes() + r.tobytes() + bytes([q])).hexdigest(); b = os.path.basename(p)
    if seen.get(b) != k or not os.path.exists(p): sheet(c, r).save(p, 'WEBP', quality=q, method=5); seen[b] = k
    return os.path.getsize(p)
def sheet(c, r):
    s = c.shape[0]; w = np.zeros((s * 2, s * 3, 3), np.uint8); w[:s, :s] = c[..., :3]
    for x, y, ch in ((1, 0, r[..., 0]), (2, 0, r[..., 1]), (0, 1, r[..., 2]), (1, 1, r[..., 3]), (2, 1, c[..., 3])): w[y * s:y * s + s, x * s:x * s + s] = ch[..., None]
    return Image.fromarray(w)
total = 0; small = 96; tiles = []
for i in range(n):
    total += write(f'{out}skin{i}.webp', a[0, i], a[1, i], 82)
    f = size // small; q = a[:, i].reshape(2, small, f, small, f, 4).astype(np.float32).mean((2, 4)).round().astype(np.uint8); tiles.append(np.asarray(sheet(q[0], q[1])))
# the hero's own arms: loaded one at a time, whoever is being played
for i, name in enumerate(own): total += write(f'{out}{name}.webp', a[0, n + i], a[1, n + i], 84)
Image.fromarray(np.concatenate(tiles)).save(out + 'skins.webp', 'WEBP', quality=80, method=6)
print(n, 'sheets', total // 1024, 'KB, first look', os.path.getsize(out + 'skins.webp') // 1024, 'KB')
json.dump(seen, open(memo, 'w'))
