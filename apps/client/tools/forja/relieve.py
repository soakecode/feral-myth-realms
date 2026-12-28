# Ironwork of the menus: each piece is drawn as a height map and lit in Blender (forja.py) as real metal.
#   python tools/forja/relieve.py [piece ...]   -> public/realm/ui/*.webp    Set BLENDER if it is not in the usual place.
import math, os, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / 'public/realm/ui'; FONT = OUT / 'vorna.ttf'
BLENDER = os.environ.get('BLENDER', 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'); Q = 2
rng = np.random.default_rng(7)
IRON, WORN, STONE, GILT, BLOOD = (.052, .054, .060), (.42, .41, .39), (.040, .042, .047), (.50, .33, .13), (.20, .012, .008)


def noise(h, w, s, wrap=False): n = nd.gaussian_filter(rng.standard_normal((h, w)), s, mode='wrap' if wrap else 'reflect'); return n / n.std()
def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Plate:
    """A height map with its colours. Shapes are masks at twice the size; distances to their edge make the bevels."""
    def __init__(o, w, h): o.w, o.h = w, h; o.z = np.zeros((h, w)); o.a = np.zeros((h, w)); o.c = np.tile(np.array(IRON), (h, w, 1)); o.m = np.ones((h, w)); o.r = np.full((h, w), .42); o.e = np.zeros((h, w, 3)); o.yy, o.xx = np.mgrid[0:h, 0:w]
    def mask(o, fn): im = Image.new('L', (o.w * Q, o.h * Q)); fn(Draw(im)); return np.asarray(im) > 127
    def sd(o, fn):
        m = o.mask(fn) if callable(fn) else fn; d = (nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)) / Q; return d.reshape(o.h, Q, o.w, Q).mean((1, 3))
    def raise_(o, d, w, h, base=0., kind='chisel', col=IRON, metal=1., rough=.42, over=True):
        """Puts a body with bevels `w` wide and `h` high on what there is."""
        t = np.clip(d / w, 0, 1); p = {'chisel': t, 'round': np.sqrt(1 - (1 - t) ** 2), 'cove': t * t * (3 - 2 * t)}[kind]; k = np.clip(d + .5, 0, 1); z = base + p * h; on = k * ((z >= o.z) if over else 1); o.z = np.where(d > 0, np.maximum(o.z, z) if over else z, o.z); o.paint(on, col, metal, rough); o.a = np.maximum(o.a, k); return o
    def cut(o, d, w, h): o.z -= np.clip(d / w, 0, 1) * h; return o
    def paint(o, k, col, metal=1., rough=.42): k = np.clip(k, 0, 1); K = k[..., None]; o.c = o.c * (1 - K) + np.array(col) * K; o.m = o.m * (1 - k) + metal * k; o.r = o.r * (1 - k) + rough * k; return o
    def glow(o, k, col=(1., .16, .03)): o.e = np.maximum(o.e, np.clip(k, 0, None)[..., None] * np.array(col)); return o
    def age(o, dents=1., wear=1., size=1.):
        """Hammer marks, scratches, bright edges and soot in the corners."""
        h, w = o.h, o.w; n = max(8, int(h * w / (620 * size * size))); pts = np.stack([rng.uniform(0, h, n), rng.uniform(0, w, n)], 1); from scipy.spatial import cKDTree; d, _ = cKDTree(pts).query(np.stack([o.yy.ravel(), o.xx.ravel()], 1)); d = d.reshape(h, w)
        o.z = o.z + (np.clip(d / (15 * size), 0, 1) ** 2 * 1.1 + noise(h, w, 1.1) * .10 + noise(h, w, 5) * .3) * dents * size * np.clip(o.a, 0, 1)
        s = Image.new('L', (w, h)); g = ImageDraw.Draw(s)
        for _ in range(int(h * w / 2600)): x, y, a, l = rng.uniform(0, w), rng.uniform(0, h), rng.normal(.5, .5), rng.exponential(18); g.line([x, y, x + math.cos(a) * l, y + math.sin(a) * l], fill=int(rng.uniform(40, 200)))
        o.z -= np.asarray(s) / 255 * .55 * dents
        curv = o.z - nd.gaussian_filter(o.z, 2.6 * size); edge = smooth(curv, .25 * size, 1.5 * size) * smooth(noise(h, w, 9), -1.3, .5) * wear * o.m; o.paint(edge * .9, WORN, 1, .26); soot = smooth(-curv, .3, 2.4) * .8; o.c *= (1 - soot)[..., None]; o.r = np.clip(o.r + noise(h, w, 4) * .05 + noise(h, w, 26) * .04 + soot * .25, .16, 1); rust = smooth(noise(h, w, 13) + noise(h, w, 2.5) * .4, 1.0, 2.2) * .5 * o.m * (o.c[..., 0] < .1); o.paint(rust, (.095, .036, .016), .3, .8); return o
    def save(o, name, **k): np.savez_compressed(TMP / f'{name}.npz', z=o.z.astype('f4'), a=o.a.astype('f4'), c=np.clip(o.c, 0, 1).astype('f4'), m=o.m.astype('f4'), r=o.r.astype('f4'), e=o.e.astype('f4')); JOBS[name] = {'quality': 86, 'shadow': 5, 'half': 1, **k}


class Draw:
    def __init__(o, im): o.d = ImageDraw.Draw(im)
    def poly(o, p, v=255): o.d.polygon([(x * Q, y * Q) for x, y in p], fill=v); return o
    def disc(o, x, y, r, v=255): o.d.ellipse([(x - r) * Q, (y - r) * Q, (x + r) * Q, (y + r) * Q], fill=v); return o
    def line(o, p, w, v=255): o.d.line([(x * Q, y * Q) for x, y in p], fill=v, width=round(w * Q), joint='curve'); return o
    def text(o, x, y, t, s, anchor='ms', v=255): o.d.text((x * Q, y * Q), t, font=ImageFont.truetype(str(FONT), s * Q), fill=v, anchor=anchor); return o
    def talon(o, x, y, a, l, w, bend=.9, v=255):
        """A claw from its root: direction, length, width at the root and how much it hooks."""
        L, R = [], []
        for i in range(25):
            t = i / 24; A = a + bend * t * t; q = w / 2 * (1 - t) ** .62 * (1 + .3 * math.sin(t * 3.1)); L.append((x + math.sin(A) * q, y - math.cos(A) * q)); R.append((x - math.sin(A) * q, y + math.cos(A) * q)); x += math.cos(A) * l / 24; y += math.sin(A) * l / 24
        return o.poly(L + R[::-1], v)


def slash(d, cx, cy, h, gap, w, lean=.32, n=3):
    """The three marks of a claw: the sign of the game."""
    for i in range(n):
        k = i - (n - 1) / 2; H = h * (1 - abs(k) * .16); x = cx + k * gap; y = cy + k * gap * .22; pts = [(-.5, 0), (-.2, .8), (.1, 1), (.34, .62), (.5, 0)]; L = [(x - t * H * lean - q * w / 2 + math.sin(t * 3) * w * .4, y + t * H) for t, q in pts]; R = [(x - t * H * lean + q * w / 2 + math.sin(t * 3) * w * .4, y + t * H) for t, q in pts]; d.poly(L + R[::-1])


def fire(p, d, w=3., deep=5., glow=5.):
    """Gashes with embers at the bottom."""
    p.cut(d + 1.5, w, deep); k = smooth(d, -.4, w * .9); p.paint(smooth(d, -3.5, 0) * .8, (.012, .010, .010), .2, .8); f = .75 + .25 * noise(p.h, p.w, 5); p.glow(k * f * glow); p.glow(np.exp(-np.clip(-d, 0, 99) / 5.) * .10 * p.a); return p


# ---- pieces ----------------------------------------------------------------------------------------------------
def titulo():
    W, H = 1640, 520; p = Plate(W, H); t = p.sd(lambda d: d.text(W / 2, 300, 'FERAL MYTH', 262)); p.raise_(t, 19, 26, 10, 'chisel', (.30, .30, .31), rough=.30); rim = p.sd(lambda d: d.text(W / 2, 300, 'FERAL MYTH', 262)) + 9; p.raise_(rim, 5, 9, 0, 'round', rough=.5)
    s = p.sd(lambda d: d.text(W / 2, 466, 'R E A L M S', 108)); p.raise_(s, 8, 11, 3, 'chisel', (.62, .43, .19), 1, .3)
    for f in (-1, 1): b = p.sd(lambda d: d.poly([(W / 2 + f * 370, 432), (W / 2 + f * 392, 420), (W / 2 + f * 700, 428), (W / 2 + f * 742, 432), (W / 2 + f * 700, 436), (W / 2 + f * 392, 444)])); p.raise_(b, 6, 8, 0, 'chisel')
    p.age(1.0, 1.0, 1.1); g = p.sd(lambda d: slash(d, 660, 190, 330, 84, 24, .42)); fire(p, np.minimum(g, 60), 5, 16, 7); p.save('titulo', half=2, shadow=12, quality=88)

def marco():
    """Border of a panel, cut in nine."""
    S = 420; p = Plate(S, S); b = lambda i: p.sd(lambda d: d.poly([(i, i), (S - i, i), (S - i, S - i), (i, S - i)])); o = b(16); p.raise_(np.minimum(o, 13 - o), 4.5, 7, 2, 'cove'); p.raise_(np.minimum(o - 17, 22 - o), 2.2, 3, 0, 'round', GILT, 1, .34)
    def claws(d):
        for sx, sy in ((0, 0), (1, 0), (1, 1), (0, 1)):
            for a, x, y, l, w, bend in ((.0, 34, 21, 104, 24, .34), (math.pi / 2, 21, 34, 104, 24, -.34)):
                q = Image.new('L', (S * Q, S * Q)); Draw(q).talon(x, y, a, l, w, bend); q = q.transpose(Image.FLIP_LEFT_RIGHT) if sx else q; q = q.transpose(Image.FLIP_TOP_BOTTOM) if sy else q; d.d.bitmap((0, 0), q, fill=255)
    p.raise_(p.sd(claws), 9, 14, 5, 'chisel', rough=.32)
    def knots(d):
        for x in (29, S - 29):
            for y in (29, S - 29): d.poly([(x - 24, y), (x, y - 24), (x + 24, y), (x, y + 24)])
    k = p.sd(knots); p.raise_(k, 8, 13, 9, 'chisel'); p.raise_(k - 10, 6, 5, 21, 'chisel', BLOOD, .1, .2); p.age(.8, 1, .8); p.save('marco', half=1, shadow=4)

def blade(i, W=520, H=128): return [(8 + i * 1.6, H / 2), (52 + i * .55, 14 + i), (W - 52 - i * .55, 14 + i), (W - 8 - i * 1.6, H / 2), (W - 52 - i * .55, H - 14 - i), (52 + i * .55, H - 14 - i)]
def _placa(name, body, rim, hot):
    W, H = 520, 128; p = Plate(W, H); o = p.sd(lambda d: d.poly(blade(0))); p.raise_(o, 7, 9, 0, 'cove', rim, 1, .34); i = p.sd(lambda d: d.poly(blade(13))); p.z -= np.clip((i + 2) / 5, 0, 1) * 7; p.paint(smooth(i, -1, 1.5), body, .75 if hot else .9, .36 if hot else .55); j = p.sd(lambda d: d.poly(blade(20))); p.raise_(np.minimum(j, 2.6 - j), 1.3, 1.5, 2, 'round', GILT if hot else WORN, 1, .4)
    for x in (32, W - 32): p.raise_(p.sd(lambda d: d.poly([(x - 9, 64), (x, 53), (x + 9, 64), (x, 75)])), 6, 7, 4, 'chisel', GILT if hot else WORN, 1, .3)
    p.age(.7, 1, .7)
    if hot: p.glow(smooth(i, 0, 40) * (.10 + .035 * noise(H, W, 7)) * smooth(p.yy, 30, 112), (1, .10, .02))
    p.save(name, half=1, shadow=5)
def placa(): _placa('placa', (.030, .032, .036), IRON, False)
def placa_go(): _placa('placa-go', BLOOD, (.16, .13, .10), True)

def oct_(c, r, k=.30): return [(c - r, c - r + r * k * 2), (c - r + r * k * 2, c - r), (c + r - r * k * 2, c - r), (c + r, c - r + r * k * 2), (c + r, c + r - r * k * 2), (c + r - r * k * 2, c + r), (c - r + r * k * 2, c + r), (c - r, c + r - r * k * 2)]
def zocalo():
    S = 220; c = S / 2; p = Plate(S, S); o = p.sd(lambda d: d.poly(oct_(c, 100, .13))); p.raise_(o, 6, 11, 0, 'cove'); i = p.sd(lambda d: d.poly(oct_(c, 80, .10))); p.z -= smooth(i, -3, 4) * 12; p.paint(smooth(i, -1, 2), (.014, .014, .016), .2, .7); p.raise_(np.minimum(i + 6, 1 - i), 2.4, 3, 10, 'round', GILT, 1, .32)
    for x in (24, S - 24):
        for y in (24, S - 24): p.raise_(p.sd(lambda d: d.disc(x, y, 7)), 7, 6, 9, 'round', WORN, 1, .3)
    p.age(.7, 1, .7); p.save('zocalo', shadow=5)

def _aro(S, r0, r1, name, claws, ticks, half):
    p = Plate(S, S); c = S / 2; R = np.hypot(p.xx - c + .5, p.yy - c + .5); t = np.arctan2(p.xx - c + .5, -(p.yy - c + .5)); d = np.minimum(R - r0, r1 - R); p.raise_(d, (r1 - r0) * .28, (r1 - r0) * .42, 0, 'cove'); m = (r0 + r1) / 2; w = (r1 - r0) * .16; p.raise_(np.minimum(R - r0 + 1, r0 + 4.5 - R), 2, 3, (r1 - r0) * .42, 'round', GILT, 1, .32)
    if ticks: u = np.abs((t / (2 * math.pi) * ticks + .5) % 1 - .5) * 2 * math.pi * m / ticks; p.cut(np.minimum(1.8 - u, w * 1.2 - np.abs(R - m)), 1.8, 4)
    else:   # a plait cut into the ring
        n = 30; f = np.abs(np.abs(R - m) - np.abs(np.sin(t * n / 2)) * w) ; p.cut(np.where(np.abs(R - m) < w + 3, 2.2 - f, -9), 2, 4.5)
    claws(p, c, d); p.age(.8, 1, S / 560); p.save(name, half=half, shadow=7)
def aro():
    def claws(p, c, _):
        def f(d):
            for k in range(4):
                a = k * math.pi / 2; s, q = math.sin(a), -math.cos(a); L = 44 if k == 0 else 26; r = 254; P = lambda u, v: (c + s * u - q * v, c + q * u + s * v); d.poly([P(r + 15, 0), P(r, -15), P(r - L, 0), P(r, 15)])
        p.raise_(p.sd(f), 10, 16, 10, 'chisel', WORN, 1, .3)
    _aro(560, 238, 270, 'aro', claws, 72, 1)
def orbe():
    def claws(p, c, _):
        def f(d):
            for k in (-1, 0, 1):
                a = k * 1.15; s, q = math.sin(a), -math.cos(a); P = lambda u, v: (c + s * u - q * v, c + q * u + s * v); d.poly([P(296 if k else 306, 0), P(262, -30), P(216, 0), P(262, 30)])
        p.raise_(p.sd(f), 15, 22, 10, 'chisel', rough=.3); p.raise_(p.sd(lambda d: d.poly([(c - 9, c - 262), (c, c - 278), (c + 9, c - 262), (c, c - 244)])), 8, 8, 28, 'chisel', BLOOD, .1, .2)
        g = p.sd(lambda d: d.poly([(c - 118, c + 226), (c - 60, c + 206), (c, c + 252), (c + 60, c + 206), (c + 118, c + 226), (c + 62, c + 290), (c, c + 308), (c - 62, c + 290)])); p.raise_(g, 13, 20, 10, 'chisel', rough=.32); fire(p, p.sd(lambda d: slash(d, c + 4, c + 264, 54, 22, 9, .36)), 3, 8, 6)
    _aro(640, 226, 272, 'orbe', claws, 0, 1)
def garra():
    """Socket of the great power, round, held by talons."""
    def claws(p, c, _):
        def f(d):
            for k in range(4):
                a = math.pi / 4 + k * math.pi / 2; s, q = math.sin(a), -math.cos(a); P = lambda u, v: (c + s * u - q * v, c + q * u + s * v); d.poly([P(144, 0), P(116, -20), P(82, 0), P(116, 20)])
        p.raise_(p.sd(f), 9, 14, 8, 'chisel', rough=.3)
    _aro(300, 92, 120, 'garra', claws, 0, 1)

def viga():
    """The beam that carries the skills."""
    W, H = 900, 120; p = Plate(W, H); f = lambda i: [(6 + i, 60), (120, 34 + i), (W - 120, 34 + i), (W - 6 - i, 60), (W - 120, 90 - i), (120, 90 - i)]; o = p.sd(lambda d: d.poly(f(0))); p.raise_(o, 7, 10, 0, 'cove'); j = p.sd(lambda d: d.poly(f(13))); p.raise_(np.minimum(j, 3 - j), 1.5, 2, 9, 'round', GILT, 1, .34)
    def cl(d):
        for s in (0, 1):
            q = Image.new('L', (W * Q, H * Q)); D = Draw(q); D.talon(150, 38, math.pi + .1, 122, 28, .5); D.talon(150, 86, math.pi - .1, 122, 28, -.5); d.d.bitmap((0, 0), q.transpose(Image.FLIP_LEFT_RIGHT) if s else q, fill=255)
    p.raise_(p.sd(cl), 9, 13, 6, 'chisel', rough=.32); p.age(.8, 1, .8); p.save('viga', shadow=5)

def filete():
    W, H = 1100, 64; p = Plate(W, H); c = W / 2; o = p.sd(lambda d: d.poly([(10, 32), (c - 70, 26), (c - 44, 32), (c - 70, 38)]).poly([(W - 10, 32), (c + 70, 26), (c + 44, 32), (c + 70, 38)])); p.raise_(o, 6, 7, 0, 'chisel', WORN, 1, .35); g = p.sd(lambda d: slash(d, c + 4, 31, 50, 17, 8, .4)); p.raise_(g + 3, 3, 4, 0, 'round'); p.age(.4, 1, .6); fire(p, g, 2.5, 5, 7); p.save('filete', shadow=3)

def zarpa():
    """Mark of what is chosen: a gash with embers, alone."""
    S = 150; p = Plate(S, S); g = p.sd(lambda d: slash(d, 78, 74, 118, 36, 17, .42)); p.raise_(g + 4, 4, 5, 0, 'round', (.03, .03, .032), 1, .5); p.age(.5, 1, .7); fire(p, g, 4, 7, 6); p.save('zarpa', shadow=4)

def cresta(name, fn):
    S = 420; p = Plate(S, S); c = S / 2; R = np.hypot(p.xx - c, p.yy - c); fn(p, c); p.age(.9, 1, 1); p.save('cresta-' + name, shadow=8)

PIECES = dict(titulo=titulo, marco=marco, placa=placa, placa_go=placa_go, zocalo=zocalo, aro=aro, orbe=orbe, garra=garra, viga=viga, filete=filete, zarpa=zarpa)

def losa():
    """Dressed basalt that repeats without a seam: lit here, for it has to match itself at the edges."""
    S = 640; n = lambda s: noise(S, S, s, True); pts = rng.uniform(0, S, (70, 2)); from scipy.spatial import cKDTree; tr = cKDTree(pts, boxsize=S); g = np.stack(np.mgrid[0:S, 0:S], -1).reshape(-1, 2).astype(float); g = (g + np.stack([n(24).ravel(), n(24).ravel()], 1) * 7) % S; d, _ = tr.query(g, k=2); f = (d[:, 1] - d[:, 0]).reshape(S, S)
    z = n(40) * 5 + n(14) * 1.6 + n(3) * .45 + n(1) * .22 - np.exp(-f / 1.6) * 2.4; gx = np.roll(z, -1, 1) - np.roll(z, 1, 1); gy = np.roll(z, -1, 0) - np.roll(z, 1, 0); l = 1 / np.sqrt(1 + (gx ** 2 + gy ** 2) * .5); lit = np.clip((-gx * .42 - gy * .62) * .7 * l + .74 * l, 0, 2); v = (lit ** 1.25 * .62 + .38) * (1 - np.exp(-f / 1.3) * .5) * (1 + n(60) * .07); rgb = np.stack([v * 25, v * 26, v * 28.5], -1) + n(9)[..., None] * np.array([1.1, .5, .1]); Image.fromarray(np.clip(rgb, 0, 255).astype('u1')).save(OUT / 'losa.webp', quality=72)

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True); names = sys.argv[1:] or [*PIECES, 'losa']; JOBS = {}
    with tempfile.TemporaryDirectory() as t:
        TMP = Path(t)
        for n in names: (PIECES.get(n) or losa)()
        if JOBS:
            r = subprocess.run([BLENDER, '-b', '--factory-startup', '-P', str(Path(__file__).with_name('forja.py')), '--', str(TMP), *JOBS], capture_output=True, text=True); bad = [l for l in (r.stdout + r.stderr).splitlines() if 'Error' in l or 'Traceback' in l or 'File "' in l]; print('\n'.join(bad))
        for n, k in JOBS.items():
            im = np.asarray(Image.open(TMP / f'{n}.png').convert('RGBA')).astype(float) / 255; a = np.load(TMP / f'{n}.npz')['a']; s = nd.gaussian_filter(np.roll(a, k['shadow'] // 2, 0), k['shadow']) * .75; A = a + s * (1 - a); rgb = im[..., :3] * (a / np.maximum(A, 1e-4))[..., None]
            o = Image.fromarray((np.dstack([rgb, A]) * 255).clip(0, 255).astype('u1'))
            if k['half'] > 1: o = o.resize((o.width // k['half'], o.height // k['half']), Image.LANCZOS)
            o.save(OUT / f'{n}.webp', quality=k['quality'], alpha_quality=90, method=6); print(n, o.size, (OUT / f'{n}.webp').stat().st_size // 1024, 'KB')
