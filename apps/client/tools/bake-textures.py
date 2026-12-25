# Packs the photoscanned grounds (and a few synthesised building surfaces) into
# two small atlases: colour, and height as luma. Normals are derived on the GPU.
import numpy as np, os, sys
from PIL import Image, ImageFilter
here = os.path.dirname(os.path.abspath(__file__)); T = here + '/../public-clasico/textures/'; OUT = here + '/../public/realm/'
S = 512; rng = np.random.default_rng(7)
def load(n): return np.asarray(Image.open(T + n + '_diff.webp').convert('RGB').resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
def height(n):
    im = np.asarray(Image.open(T + n + '_nor.webp').convert('RGB').resize((S, S), Image.LANCZOS)).astype(np.float32) / 255 * 2 - 1
    nz = np.clip(im[..., 2], .25, 1); p = -im[..., 0] / nz; q = im[..., 1] / nz
    u = np.fft.fftfreq(S) * 2 * np.pi; U, V = np.meshgrid(u, u); d = U * U + V * V; d[0, 0] = 1
    h = np.real(np.fft.ifft2((-1j * U * np.fft.fft2(p) - 1j * V * np.fft.fft2(q)) / d))
    lo, hi = np.percentile(h, [1, 99]); return np.clip((h - lo) / (hi - lo), 0, 1).astype(np.float32)
def noise(freq, oct=4, ax=1, ay=1):
    out = np.zeros((S, S), np.float32); amp = 1; tot = 0
    for _ in range(oct):
        gx, gy = max(1, int(freq * ax)), max(1, int(freq * ay)); g = rng.random((gy, gx)).astype(np.float32)
        x = np.arange(S) / S * gx; y = np.arange(S) / S * gy; xi, yi = x.astype(int), y.astype(int); fx = x - xi; fy = (y - yi)[:, None]
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
        a = g[yi % gy][:, xi % gx]; b = g[yi % gy][:, (xi + 1) % gx]; c = g[(yi + 1) % gy][:, xi % gx]; d = g[(yi + 1) % gy][:, (xi + 1) % gx]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy); tot += amp; amp *= .5; freq *= 2
    return out / tot
lum = lambda c: c @ np.array([.3, .59, .11], np.float32)
def grade(c, mean, sat=1.0, con=1.0):
    l = lum(c)[..., None]; c = l + (c - l) * sat; m = c.mean((0, 1)); c = (c - m) * con + m
    return np.clip(c * (np.array(mean, np.float32) / np.maximum(m, 1e-3)), 0, 1)
def tint(h, a, b): return np.array(a, np.float32) * (1 - h[..., None]) + np.array(b, np.float32) * h[..., None]
L = []
g = load('leafy_grass'); L.append((grade(g, [.33, .36, .17], 1.15, 1.25), height('leafy_grass')))
L.append((grade(load('brown_mud_leaves_01'), [.30, .25, .15], .8, 1.0), height('brown_mud_leaves_01')))
L.append((grade(load('rock_boulder_dry'), [.47, .45, .42], .75, 1.25), height('rock_boulder_dry')))
L.append((grade(load('mud_forest'), [.37, .29, .20], .85, 1.5), height('mud_forest')))
L.append((grade(load('rock_wall_08'), [.45, .43, .395], .9, 1.35), height('rock_wall_08')))
L.append((grade(load('mossy_cobblestone'), [.42, .40, .34], .75, 1.0), height('mossy_cobblestone')))
L.append((grade(load('bark_brown_02'), [.37, .31, .25], .7, 1.1), height('bark_brown_02')))
# Walkable grounds lose their slow light/dark patches, so tiles do not line up into rows from afar.
def even(a, k=.88):
    u = np.fft.fftfreq(S) * S; U, V = np.meshgrid(u, u); G = np.exp(-(U * U + V * V) / (2 * 5.5 ** 2)); G[0, 0] = 0; c = a if a.ndim == 3 else a[..., None]
    out = c - k * np.stack([np.real(np.fft.ifft2(np.fft.fft2(c[..., i]) * G)) for i in range(c.shape[2])], -1); return np.clip(out if a.ndim == 3 else out[..., 0], 0, 1).astype(np.float32)
for i in (0, 1, 3): L[i] = (even(L[i][0]), even(L[i][1]))
x = np.arange(S) / S; X, Y = np.meshgrid(x, x)
# planks: 8 boards along V
n = 8; b = (X * n).astype(int); f = X * n - b; grain = noise(3, 5, 14, 1); tone = rng.random(n)[b]; joint = (np.abs(((Y + rng.random(n)[b]) % 1) - .5) < .004)
edge = np.clip(np.minimum(f, 1 - f) / .05, 0, 1); h = (.55 + .35 * grain + .1 * tone) * edge * (1 - .7 * joint)
nail = np.minimum(np.hypot((f - .25) / n, ((Y + rng.random(n)[b] + .02) % .5) - .02), np.hypot((f - .75) / n, ((Y + .02) % .5) - .02)) < .005
c = tint(np.clip(grain * 1.3 - .15, 0, 1), [.16, .115, .08], [.47, .38, .28]) * (.72 + .5 * tone[..., None]) * (.35 + .65 * edge[..., None]) * (1 - .6 * nail[..., None]); L.append((np.clip(c, 0, 1), h))
# split-wood shingles: 10 staggered courses
def shingles(rows, cols):
    r = (Y * rows).astype(int); fy = Y * rows - r; off = rng.random(rows)[r]; u = (X * cols + off * 3) ; k = u.astype(int) % cols; fx = u % 1
    rid = rng.random((rows, cols)); t = rid[r, k]; low = fy > .93 - .13 * rng.random((rows, cols))[r, k]
    e = np.clip(np.minimum(fx, 1 - fx) / .07, 0, 1); return t, np.clip(.25 + .75 * fy, 0, 1) * e * np.where(low, .12, 1), e, fy, low
t, h, e, fy, low = shingles(10, 9); gr = noise(4, 4, 12, 1); moss = np.clip(noise(5, 4) * 3 - 1.7, 0, 1)
c = tint(gr, [.17, .14, .12], [.40, .345, .29]) * (.6 + .7 * t[..., None]) * (.4 + .6 * e[..., None]) * np.where(low, .28, 1)[..., None]; c = c * (1 - .6 * moss[..., None]) + np.array([.17, .2, .08]) * .6 * moss[..., None]; L.append((np.clip(c, 0, 1).astype(np.float32), (h * (.85 + .15 * gr)).astype(np.float32)))
# lime plaster
a = noise(4, 6); k = noise(24, 3); crack = np.clip(1 - np.abs(noise(6, 4) - .5) * 60, 0, 1) * (noise(3, 2) > .55)
L.append((np.clip(tint(np.clip(a * 1.5 - .3, 0, 1), [.52, .45, .34], [.76, .70, .58]) * (1 - .35 * crack[..., None]) * (.9 + .15 * k[..., None]), 0, 1), np.clip(.5 + .4 * (a - .5) + .25 * (k - .5) - .4 * crack, 0, 1)))
# thatch
s = noise(5, 5, 26, 1); r = Y * 5 % 1; h = np.clip(s * (.55 + .45 * r), 0, 1); L.append((np.clip(tint(np.clip(s * 1.5 - .25, 0, 1), [.20, .155, .09], [.60, .49, .30]) * (.55 + .5 * r[..., None]), 0, 1), h))
# sand with ripples and grit
rp = np.sin((Y * 9 + noise(3, 3) * 1.6) * 2 * np.pi) * .5 + .5; gr = rng.random((S, S)).astype(np.float32); gr = np.asarray(Image.fromarray((gr * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8))) / 255.
L.append((np.clip(tint(np.clip(rp * .35 + noise(8, 4) * .5 + (gr - .5) * .9, 0, 1), [.52, .44, .32], [.74, .66, .51]), 0, 1), np.clip(rp * .5 + (gr - .5) * .8 + .25, 0, 1)))
# coarse homespun canvas
w = (np.sin(X * np.pi * 2 * 128) * .5 + .5) * .5 + (np.sin(Y * np.pi * 2 * 128) * .5 + .5) * .5; st = noise(4, 5)
L.append((np.clip(tint(np.clip(st * 1.4 - .2, 0, 1), [.42, .37, .29], [.66, .60, .49]) * (.86 + .14 * w[..., None]), 0, 1), np.clip(w * .1 + st * .7, 0, 1)))
assert len(L) == 13
while len(L) < 16: L.append((np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.float32)))
# ---- grounds drawn from scratch: trodden earth, dead leaves, a stony track, moss with clover --------------------
rng = np.random.default_rng(41)
def cells(n, jit=.9):
    """Nearest and second nearest of n×n scattered points, on a torus: distances, and a random number per point."""
    P = rng.random((n, n, 2)) * jit + (1 - jit) / 2; R = rng.random((n, n)).astype(np.float32); u, v = X * n, Y * n; iu, iv = u.astype(int), v.astype(int); a = np.full((S, S), 9., np.float32); b = a.copy(); w = np.zeros((S, S), np.float32)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            ci, cj = iu + di, iv + dj; q = P[cj % n, ci % n]; d = np.hypot(ci + q[..., 0] - u, cj + q[..., 1] - v).astype(np.float32); near = d < a; b = np.where(near, a, np.minimum(b, d)); w = np.where(near, R[cj % n, ci % n], w); a = np.where(near, d, a)
    return a, b, w
def stones(n, share, soft=.16):
    a, b, w = cells(n); on = w < share; k = w / max(share, 1e-6); dome = np.clip((b - a) / soft, 0, 1) ** .6 * np.clip(1.25 - a / (.42 + .3 * k), 0, 1); return np.where(on, dome, 0).astype(np.float32), k
def put(c, h, dome, tone, up): m = np.clip(dome * 3.2 - .35, 0, 1)[..., None]; return c * (1 - m) * (1 - .35 * np.clip(dome * 6, 0, 1)[..., None] * (1 - m)) + tone * (.62 + .5 * dome[..., None]) * m, np.maximum(h, up * dome)
def earth(dark, light):
    a = noise(5, 6); k = noise(34, 3); g = rng.random((S, S)).astype(np.float32); g = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.9))) / 255.
    h = .30 + .22 * (a - .5) + .20 * (k - .5) + .5 * (g - .5); return tint(np.clip(a * .8 + k * .45 + (g - .5) * 1.5 - .12, 0, 1), dark, light), np.clip(h, 0, 1).astype(np.float32)
grit = lambda k: tint(k, [.36, .325, .28], [.60, .555, .48])
# earth that feet have packed hard, with grit pressed into it and the odd pebble
c, h = earth([.255, .195, .135], [.46, .37, .265]); d, k = stones(46, .15); c, h = put(c, h, d, grit(k) * .86, .55); d, k = stones(17, .06); c, h = put(c, h, d, grit(k) * .84, .8); L[3] = (even(np.clip(c, 0, 1).astype(np.float32), .7), h.astype(np.float32))
# lime plaster: trowel marks and weather, nothing the eye can pick out twice on the same wall
a = noise(3, 6); k = noise(26, 3); t = noise(4, 5, 7, 1); pit, _ = stones(72, .018, .4); L[9] = (np.clip(tint(np.clip(a * 1.2 + t * .35 - .28, 0, 1), [.545, .475, .365], [.75, .69, .575]) * (.9 + .15 * k[..., None]) * (1 - .1 * pit[..., None]), 0, 1).astype(np.float32), np.clip(.5 + .3 * (a - .5) + .3 * (t - .5) + .22 * (k - .5) - .16 * pit, 0, 1).astype(np.float32))
Q = 4
def drawn(c, h, items):
    """Paints shapes on colour and height, each shaded along its own axis and wrapped around the edges."""
    from PIL import ImageDraw
    ci = Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).resize((S * Q, S * Q), Image.BICUBIC); hi = Image.fromarray((np.clip(h, 0, 1) * 255).astype(np.uint8)).resize((S * Q, S * Q), Image.BICUBIC); dc, dh = ImageDraw.Draw(ci), ImageDraw.Draw(hi)
    for poly, col, up in items:
        P = np.asarray(poly) * S * Q; lo, hi2 = P.min(0), P.max(0); fc = tuple(int(np.clip(v, 0, 1) * 255) for v in col); fh = int(np.clip(up, 0, 1) * 255)
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                o = np.array([ox, oy]) * S * Q
                if (hi2 + o < 0).any() or (lo + o > S * Q).any(): continue
                pts = [tuple(v) for v in P + o]; dc.polygon(pts, fill=fc); dh.polygon(pts, fill=fh)
    f = lambda im: np.asarray(im.resize((S, S), Image.BOX)).astype(np.float32) / 255; return f(ci), f(hi)
def leaf(x, y, l, a, col, up, lobes=0, wide=.34, curl=0):
    """Two halves and a rib: one side catches more light than the other."""
    n = 9; t = np.linspace(0, 1, n); w = np.sin(np.pi * t ** .8) ** .9 * wide * (1 + (.32 * np.sin(t * np.pi * 2 * lobes) if lobes else 0)); bend = curl * t * t; ca, sa = np.cos(a), np.sin(a)
    at = lambda u, v: np.stack([x + (u * ca - v * sa) * l, y + (u * sa + v * ca) * l], -1); mid = at(t - .5, bend); lit = .5 + .5 * np.cos(a + 2.2); out = []
    for s, k in ((1, .78 + .44 * lit), (-1, 1.2 - .44 * lit)): side = at(t - .5, bend + s * w); out.append((np.concatenate([mid, side[::-1]]), np.array(col) * k, up * (.86 if s > 0 else 1)))
    rib = at(t - .5, bend + .014); out.append((np.concatenate([mid, rib[::-1]]), np.array(col) * .55, up * .8)); return out
def twig(x, y, l, a, r, col, up): n = 6; t = np.linspace(0, 1, n); w = np.cumsum(rng.normal(0, .05, n)); ca, sa = np.cos(a), np.sin(a); at = lambda u, v: np.stack([x + (u * ca - v * sa) * l, y + (u * sa + v * ca) * l], -1); return [(np.concatenate([at(t, w + r / l), at(t, w - r / l * .2)[::-1]]), np.array(col) * 1.15, up), (np.concatenate([at(t, w), at(t, w - r / l)[::-1]]), np.array(col) * .6, up * .8)]
DEAD = np.array([[.33, .215, .115], [.40, .265, .135], [.26, .17, .10], [.47, .33, .16], [.36, .185, .095], [.22, .155, .10], [.43, .34, .20], [.30, .235, .13]])
c, h = earth([.10, .072, .045], [.22, .16, .10]); it = []
for i in range(2300):
    z = i / 2300; f = .5 + .62 * z; col = DEAD[rng.integers(len(DEAD))] * (f + rng.random() * .22)
    it += leaf(rng.random(), rng.random(), (.024 + .022 * rng.random()), rng.random() * 6.283, col, .22 + .72 * z, 3 if rng.random() < .5 else 0, .24 + .14 * rng.random(), rng.normal(0, .16))
    if i % 22 == 0: it += twig(rng.random(), rng.random(), .05 + .13 * rng.random(), rng.random() * 6.283, .0013 + .0016 * rng.random(), [.27, .205, .145], .35 + .6 * z)
    if i % 9 == 0: it += leaf(rng.random(), rng.random(), .016 + .012 * rng.random(), rng.random() * 6.283, np.array([.17, .215, .075]) * (f + .3), .3 + .66 * z, 0, .3)
c, h = drawn(c, h, it); L[13] = (even(c, .8), even(h, .6))
# a track of small stones, worn round and bedded in dust
c, h = earth([.27, .215, .155], [.44, .365, .27])
for n, s, u in ((40, .62, .55), (24, .42, .75), (13, .20, 1.)): d, k = stones(n, s); c, h = put(c, h, d, grit(k) * [1, .985, .95], u)
L[14] = (even(np.clip(c, 0, 1).astype(np.float32), .7), h.astype(np.float32))
# cushions of moss with clover growing through them
a, b, w = cells(20); cush = np.clip(1.05 - a * 1.05, 0, 1) ** .7; f = noise(60, 2); m = noise(5, 4); c = tint(np.clip(cush * .75 + f * .55 - .3, 0, 1), [.075, .105, .032], [.275, .325, .095]) * (.8 + .4 * m[..., None]); h = np.clip(cush * .55 + (f - .5) * .4, 0, 1); it = []
for i in range(2600):
    x, y, r, z = rng.random(), rng.random(), .0056 + .004 * rng.random(), i / 2600; o = rng.random() * 6.283
    if rng.random() > .2 + 1.1 * w[int(y * S), int(x * S)]: continue
    for k in range(3): an = o + k * 2.094; it += leaf(x + np.cos(an) * r, y + np.sin(an) * r, r * 2.1, an, np.array([.17, .29, .085]) * (.6 + .6 * z + .25 * rng.random()), .45 + .5 * z, 0, .44)
c, h = drawn(c, h, it); L[15] = (even(c, .7), even(h, .5))
def atlas(size, qc, qh, tag):
    C = np.zeros((4 * S, 4 * S, 3), np.float32); H = np.zeros((4 * S, 4 * S), np.float32)
    for i, (c, h) in enumerate(L): y, x = i // 4 * S, i % 4 * S; C[y:y + S, x:x + S] = c; H[y:y + S, x:x + S] = h
    im = Image.fromarray((np.clip(C, 0, 1) * 255).astype(np.uint8)); hm = Image.fromarray((np.clip(H, 0, 1) * 255).astype(np.uint8))
    if size != S: im = im.resize((size * 4,) * 2, Image.BOX); hm = hm.resize((size * 4,) * 2, Image.BOX)
    im.save(OUT + f'mat{tag}.webp', quality=qc, method=6); hm.save(OUT + f'hgt{tag}.webp', quality=qh, method=6)
    print(tag, os.path.getsize(OUT + f'mat{tag}.webp') // 1024, 'KB +', os.path.getsize(OUT + f'hgt{tag}.webp') // 1024, 'KB'); return im
atlas(64, 60, 40, 0); im = atlas(512, 58, 36, 1)
if len(sys.argv) > 1: im.resize((1024, 1024)).save(sys.argv[1])
