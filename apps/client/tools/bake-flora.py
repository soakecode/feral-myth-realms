"""Paints the leaves of the trees and the plants of the ground into public/realm/flora.webp.

Four by four pictures of 512 px. Everything is drawn leaf by leaf at twice that size: what lies behind first
and darker, what catches the light last. Light and shade of the day are left to the game.

    python tools/bake-flora.py            from apps/client; needs Pillow and numpy
"""
import colorsys
import os
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public', 'realm', 'flora.webp')
T, S = 512, 1024  # side of a picture, and side it is drawn at
rnd = np.random.default_rng(11)
TAU = np.pi * 2


def hsl(h, s, l):
    r, g, b = colorsys.hls_to_rgb((h % 360) / 360, min(1, max(0, l)), min(1, max(0, s)))
    return int(r * 255), int(g * 255), int(b * 255), 255


def turn(p, a):
    c, s = np.cos(a), np.sin(a)
    return p @ np.array([[c, s], [-s, c]])


class Sheet:
    def __init__(self):
        self.im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)

    def leaf(self, x, y, long, wide, ang, h, s, l, kind='oval', rib=True):
        """A leaf that starts at x, y and grows towards `ang` (0 is up). Its halves fold, so one is lighter."""
        t = np.linspace(0, 1, 27 if kind in ('oak', 'saw') else 13)
        if kind == 'oval':
            w = np.sin(np.pi * t ** 0.85) ** 0.9
        elif kind == 'drop':  # birch: wide near the stalk and pointed
            w = np.sin(np.pi * t ** 0.62) ** 1.1
        elif kind == 'oak':  # lobes
            w = np.sin(np.pi * t ** 1.2) ** 0.75 * (0.76 + 0.3 * np.cos(t * 21 + 0.9))
        elif kind == 'lance':
            w = np.sin(np.pi * t ** 0.7) ** 0.75 * 0.75
        else:  # saw: nettle, bramble
            w = np.sin(np.pi * t ** 0.7) * (0.86 + 0.16 * np.cos(t * 44))
        bend = rnd.normal(0, 0.09) * long * t ** 2
        fold = 1 if rnd.random() < 0.5 else -1
        mid = np.stack([bend, -t * long], 1)
        for side in (-1, 1):
            edge = np.stack([bend + side * w * wide, -t * long], 1)
            p = turn(np.concatenate([mid, edge[::-1]]), ang) + (x, y)
            self.d.polygon([tuple(q) for q in p], fill=hsl(h + rnd.normal(0, 3), s, l * (1.13 if side == fold else 0.86)))
        if rib and wide > 4:
            self.d.line([tuple(q) for q in turn(mid, ang) + (x, y)], fill=hsl(h - 8, s * 0.8, l * 1.32), width=max(1, int(wide * 0.12)))

    def stem(self, pts, w0, w1, h, s, l):
        """A stalk through points, thinner towards its end."""
        pts = np.asarray(pts, float)
        n = len(pts)
        for i in range(n - 1):
            w = w0 + (w1 - w0) * i / max(1, n - 2)
            self.d.line([tuple(pts[i]), tuple(pts[i + 1])], fill=hsl(h, s, l * (1 + 0.1 * np.sin(i))), width=max(1, int(round(w))))
            if w > 3:
                self.d.ellipse([pts[i + 1][0] - w / 2, pts[i + 1][1] - w / 2, pts[i + 1][0] + w / 2, pts[i + 1][1] + w / 2], fill=hsl(h, s, l))

    def blade(self, x, y, long, wide, lean, h, s, l, tip=None):
        """A blade of grass from the ground: it leans, and its light side turns with it."""
        t = np.linspace(0, 1, 12)
        cx = x + lean * long * t ** 1.9
        cy = y - long * (t - 0.18 * abs(lean) * t ** 2)
        w = wide * (1 - t ** 1.7) * (0.75 + 0.5 * np.sin(np.pi * np.minimum(1, t * 1.6)))
        L, R, M = np.stack([cx - w, cy], 1), np.stack([cx + w, cy], 1), np.stack([cx, cy], 1)
        for i in range(11):  # darker at the foot
            k = 0.5 + 0.62 * t[i] ** 0.7
            hh, ss, ll = (h, s, l) if tip is None or t[i] < 0.55 else (h + (tip[0] - h) * (t[i] - 0.55) / 0.45, s + (tip[1] - s) * (t[i] - 0.55) / 0.45, l + (tip[2] - l) * (t[i] - 0.55) / 0.45)
            self.d.polygon([tuple(L[i]), tuple(M[i]), tuple(M[i + 1]), tuple(L[i + 1])], fill=hsl(hh, ss, ll * k * 0.88))
            self.d.polygon([tuple(M[i]), tuple(R[i]), tuple(R[i + 1]), tuple(M[i + 1])], fill=hsl(hh, ss, ll * k * 1.1))
        return cx[-1], cy[-1]

    def dot(self, x, y, r, h, s, l, sy=1.0):
        self.d.ellipse([x - r, y - r * sy, x + r, y + r * sy], fill=hsl(h, s, l))

    def flower(self, x, y, r, petals, h, s, l, heart, flat=0.62, wide=0.42):
        a0 = rnd.random() * TAU
        for i in range(petals):
            a = a0 + i / petals * TAU
            t = np.linspace(0, TAU, 12)
            p = np.stack([np.cos(t) * r * wide, np.sin(t) * r * 0.55 - r * 0.55], 1)
            p = turn(p, a) * (1, flat) + (x, y)
            self.d.polygon([tuple(q) for q in p], fill=hsl(h + rnd.normal(0, 2), s, l * (0.86 + 0.16 * np.cos(a - 0.6) + rnd.normal(0, 0.02))))
        self.dot(x, y, r * 0.3, *heart, sy=flat)

    def done(self, edge=0):
        """Down to its final size, and clear of its neighbours."""
        a = np.asarray(self.im, float)
        a[..., :3] *= a[..., 3:] / 255
        im = Image.fromarray(a.round().astype('uint8'), 'RGBA').resize((T, T), Image.BOX)
        a = np.asarray(im, float).copy()
        if edge:
            a[:edge] = a[-edge:] = 0
        a[:, :3] = a[:, -3:] = a[:3] = 0
        return a


def spray(n, long, wide, hue, sat, kind, twigs=14, reach=0.44, lo=0.13, hi=0.33):
    """The end of a bough: twigs open from the middle and leaves gather round their tips."""
    q, c, spots = Sheet(), S / 2, []
    for i in range(twigs):
        a, L = i / twigs * TAU + rnd.random() * 0.45, S * reach * (0.55 + rnd.random() * 0.5)
        x, y, d, pts = c, c, a, [(c, c)]
        for k in range(8):
            x += np.cos(d) * L / 8
            y += np.sin(d) * L / 8
            d += rnd.normal(0, 0.24)
            pts.append((x, y))
            spots.append((x, y, d))
        q.stem(pts, 7, 1.6, 28, 0.2, 0.15)
    order = rnd.permutation(np.repeat(np.arange(len(spots)), int(np.ceil(n / len(spots)))))[:n]
    for i, j in enumerate(order):
        x, y, d = spots[j]
        far = np.hypot(x - c, y - c) / S
        x, y, k = x + rnd.normal(0, 46 - 50 * far), y + rnd.normal(0, 46 - 50 * far), i / n
        if np.hypot(x - c, y - c) > S * 0.455:
            continue
        up = 1 - y / S
        q.leaf(x, y, long * rnd.uniform(0.65, 1.25), wide * rnd.uniform(0.75, 1.25), d + np.pi / 2 + rnd.normal(0, 0.75), hue + rnd.normal(0, 5) - 8 * (rnd.random() < 0.07), sat * rnd.uniform(0.85, 1.15), lo + (hi - lo) * (0.72 * k ** 1.3 + 0.28 * up) + rnd.normal(0, 0.015), kind)
        if i == int(n * 0.45):  # what is behind goes soft and dark: the spray has a depth
            q.im = Image.composite(q.im.filter(ImageFilter.GaussianBlur(1.6)), q.im, Image.new('L', (S, S), 255))
            q.d = ImageDraw.Draw(q.im)
    return q.done(4)


def bough():
    """A bough of spruce seen from above: side twigs, and needles all round them."""
    q, m = Sheet(), S / 2
    def twig(x0, y0, a, L, w, dark):
        x1, y1 = x0 + np.sin(a) * L, y0 - np.cos(a) * L
        n = int(L / 4.2)
        for u in np.linspace(0.02, 1, n):
            for s in (-1, 1):
                b, l = a + s * rnd.uniform(0.55, 1.05), rnd.uniform(24, 40) * (1 - 0.25 * u)
                px, py = x0 + (x1 - x0) * u, y0 + (y1 - y0) * u
                q.d.line([(px, py), (px + np.sin(b) * l, py - np.cos(b) * l)], fill=hsl(rnd.normal(112, 9), rnd.uniform(0.2, 0.36), dark * rnd.uniform(0.75, 1.25) * (0.85 + 0.45 * u)), width=3 if rnd.random() < 0.6 else 4)
        q.stem([(x0, y0), (x1, y1)], w, 2, 26, 0.28, 0.17)
    for layer, dark in ((0, 0.1), (1, 0.165)):
        for i in range(15):
            t = i / 15
            y = S - 26 - t * (S - 110)
            for s in (-1, 1):
                L = (1 - t) ** 0.8 * S * 0.4 + 50
                a = s * (1.02 - t * 0.42 + rnd.normal(0, 0.06))
                twig(m + rnd.normal(0, 3), y - layer * 22, a, L * (0.94 if layer else 1), 5, dark)
                if L > 130:
                    for u in (0.4, 0.65):
                        twig(m + np.sin(a) * L * u, y - layer * 22 - np.cos(a) * L * u, a - s * 0.62, L * 0.32, 3, dark)
        twig(m, S - 10, 0, S * 0.9, 11, dark)
    return q.done()


def sward(n, long, wide, hue=(84, 9), sat=0.42, lit=0.34, dry=0.12, lean=0.36, spread=0.47, dome=0.45, fan=0.22, deep=0.0):
    """Blades from one side of the picture to the other, tallest in the middle and leaning out at the sides.

    `deep` roots them at different depths, those at the back first: seen from above, the foot of a tuft is no straight line."""
    q = Sheet()
    for i in range(n):
        k, u = i / n, rnd.uniform(-1, 1)
        x, tall = S / 2 + u * S * spread, long * rnd.uniform(0.45, 1.0) * (1 - dome * u * u)
        if rnd.random() < dry:
            h, s, l = rnd.normal(56, 5), 0.34, lit * rnd.uniform(1.0, 1.3)
        else:
            h, s, l = rnd.normal(*hue), sat * rnd.uniform(0.75, 1.2), lit * (0.55 + 0.6 * k) * rnd.uniform(0.85, 1.15)
        root = S * deep * (1 - k) * rnd.uniform(0.6, 1.0) * (0.55 + 0.45 * u * u) if deep else -6
        q.blade(x, S - root, S * tall, wide * rnd.uniform(0.6, 1.25), rnd.normal(0, lean) + u * fan, h, s, l, (62, 0.36, l * 1.2) if rnd.random() < 0.25 else None)
    return q


def seeded():
    q = sward(46, 0.62, 8, dry=0.3)
    for i in range(24):  # stalks that have run to seed
        x, L, lean = S * rnd.uniform(0.1, 0.9), S * rnd.uniform(0.66, 0.97), rnd.normal(0, 0.2)
        l = rnd.uniform(0.36, 0.55)
        tx, ty = q.blade(x, S + 4, L, 3.4, lean, 56, 0.4, l)
        for k in range(26):
            u = k / 26
            sx, sy = tx - lean * L * 0.3 * u, ty + L * 0.2 * u
            q.leaf(sx, sy, rnd.uniform(13, 22), 3.2, lean + (1 if k % 2 else -1) * rnd.uniform(0.25, 0.7), rnd.normal(43, 4), 0.42, l * rnd.uniform(0.95, 1.35), 'lance', False)
    return q.done()


def meadow(kinds, n, short):
    q = sward(64, short, 8, dry=0.08)
    for i in range(n):
        x, L, lean = S * rnd.uniform(0.08, 0.92), S * short * rnd.uniform(0.75, 1.42), rnd.normal(0, 0.2)
        tx, ty = q.blade(x, S + 4, min(L, S * 0.93), 4, lean, 88, 0.36, 0.3)
        k = kinds[int(rnd.integers(len(kinds)))]
        k(q, tx, max(ty, 30))
    return q.done()


daisy = lambda q, x, y: q.flower(x, y, rnd.uniform(22, 29), 13, 50, 0.12, 0.86, (47, 0.85, 0.5), 0.7, 0.2)
buttercup = lambda q, x, y: q.flower(x, y, rnd.uniform(15, 20), 5, 50, 0.92, 0.5, (44, 0.8, 0.4), 0.7, 0.55)
poppy = lambda q, x, y: q.flower(x, y, rnd.uniform(29, 40), 4, 6, 0.85, 0.42, (280, 0.2, 0.08), 0.72, 0.85)
cornflower = lambda q, x, y: q.flower(x, y, rnd.uniform(21, 28), 9, 226, 0.68, 0.52, (268, 0.45, 0.28), 0.72, 0.28)
bell = lambda q, x, y: [q.leaf(x + rnd.normal(0, 9), y + k * 19, 26, 9, np.pi + rnd.normal(0, 0.5), 262, 0.42, rnd.uniform(0.45, 0.6), 'drop', False) for k in range(7)]


def fern():
    q = Sheet()
    for f in rnd.permutation(13):
        a, L, k = (f - 6) * 0.2 + rnd.normal(0, 0.05), S * rnd.uniform(0.72, 0.97) * (1 - 0.02 * abs(f - 6)), rnd.random()
        pts = []
        for i in range(60):
            t = i / 59
            b = a * (1 + 0.95 * t * t)
            pts.append((S / 2 + np.sin(b) * L * t, S - 8 - np.cos(b) * L * t * (1 - 0.12 * t), b))
        for i, (x, y, b) in enumerate(pts):
            t = i / 59
            l = np.sin(np.pi * min(1, t * 1.02 + 0.14)) ** 0.8 * 92 + 5
            for s in (-1, 1):
                q.leaf(x, y, l * rnd.uniform(0.9, 1.08), 7.5, b + s * 1.22, 93 + rnd.normal(0, 3), 0.42, (0.13 + 0.13 * k) * (0.75 + 0.6 * t), 'saw', False)
        q.stem([p[:2] for p in pts[::4]], 6, 2, 70, 0.3, 0.2)
    return q.done()


def bush(n, long, wide, hue, sat, kind, dome=0.92, lo=0.1, hi=0.3, dots=None):
    """Round and thick to the ground; the crown catches the light."""
    q, twigs = Sheet(), []
    for i in range(26):
        a, L = rnd.uniform(-1.25, 1.25), S * rnd.uniform(0.5, 0.9)
        x, y, d, pts = S / 2 + rnd.normal(0, 60), S, a * 0.6, []
        for k in range(9):
            pts.append((x, y))
            x += np.sin(d) * L / 9
            y -= np.cos(d) * L / 9
            d += rnd.normal(0, 0.14) + a * 0.07
        q.stem(pts, 8, 2, 25, 0.22, 0.14)
        twigs += pts[2:]
    for i in range(n):
        k = i / n
        a, r = rnd.uniform(-np.pi / 2, np.pi / 2), np.sqrt(rnd.uniform(0.02, 1)) * (0.86 + 0.14 * np.sin(rnd.random() * 9))
        x, y = S / 2 + np.sin(a) * r * S * 0.455, S - 14 - np.cos(a) * r * S * dome * (0.9 + 0.1 * np.sin(a * 5))
        up = 1 - y / S
        q.leaf(x, y, long * rnd.uniform(0.7, 1.25), wide * rnd.uniform(0.8, 1.2), rnd.normal(0, 1.1) + a * 0.5, hue + rnd.normal(0, 6), sat * rnd.uniform(0.85, 1.15), lo + (hi - lo) * (0.55 * k + 0.45 * up) + rnd.normal(0, 0.012), kind)
        if dots and k > 0.5 and rnd.random() < dots[0]:
            dots[1](q, x, y)
    return q.done()


def berry(q, x, y):
    for _ in range(4):
        q.dot(x + rnd.normal(0, 9), y + rnd.normal(0, 9), 7, rnd.choice([350, 285]), 0.55, rnd.uniform(0.16, 0.34))


def heather():
    """Low and thick: wiry stems that flower only near their ends, some of them spent and some still green."""
    q = Sheet()
    for i in range(230):
        k, u = i / 230, rnd.uniform(-1, 1) * rnd.uniform(0.5, 1)
        x, lean = S / 2 + u * S * 0.31, u * 0.2 + rnd.normal(0, 0.08)
        L = S * (0.93 - 0.36 * u * u) * rnd.uniform(0.66, 1) * (0.88 + 0.12 * np.sin(u * 8 + 1)) * (1 - 0.3 * k)
        mood, n, wave = rnd.random(), int(L / 15), rnd.uniform(0, TAU)
        bloom = 2 if mood < 0.2 else rnd.uniform(0.48, 0.74)
        hue, sat, lit = (22, 0.3, 0.27) if mood > 0.86 else (rnd.normal(317, 8), rnd.uniform(0.2, 0.34), rnd.uniform(0.33, 0.47))
        path = [(x + lean * L * t ** 1.5 + np.sin(t * 5 + wave) * 7 * t, S + 4 - L * t) for t in np.linspace(0, 1, n)]
        q.stem(path, 3.4, 1.4, 24, 0.24, 0.1 + 0.07 * k)
        for j, (px, py) in enumerate(path):
            t = j / n
            for s in (-1, 1):
                if t < bloom or rnd.random() < 0.14:
                    q.leaf(px, py, 17 - 6 * t, 3, s * rnd.uniform(0.45, 1), rnd.normal(86, 6), 0.27, 0.075 + 0.14 * k + 0.07 * t, 'lance', False)
                else:
                    w = 1.15 - 0.75 * (t - bloom) / (1 - bloom)
                    q.dot(px + s * rnd.uniform(3, 9) * w, py + rnd.uniform(-5, 5), rnd.uniform(4.5, 7) * w, hue + rnd.normal(0, 5), sat, lit * (0.62 + 0.52 * k) * rnd.uniform(0.76, 1.22), 1.2)
    return q.done()


def broom():
    q = Sheet()
    for i in range(150):
        k, a = i / 150, rnd.normal(0, 0.42)
        L, x, y, d = S * rnd.uniform(0.6, 0.97), S / 2 + rnd.normal(0, 70), S, a
        pts = []
        for j in range(16):
            pts.append((x, y))
            x += np.sin(d) * L / 16
            y -= np.cos(d) * L / 16
            d += a * 0.055 + rnd.normal(0, 0.03)
        q.stem(pts, 4.5, 1.6, 88, 0.34, 0.14 + 0.13 * k)
        for j in range(6, 16):
            if rnd.random() < 0.42:
                q.leaf(*pts[j], 15, 5.5, rnd.normal(0, 1.4), 50, 0.88, 0.42 + 0.14 * k, 'drop', False)
            elif rnd.random() < 0.6:
                q.leaf(*pts[j], 15, 3.4, rnd.normal(0, 1), 90, 0.34, 0.2 + 0.08 * k, 'oval', False)
    return q.done()


def parsley():
    q = sward(40, 0.42, 8, dry=0.1)
    for i in range(9):
        x, L, lean = S * rnd.uniform(0.18, 0.82), S * rnd.uniform(0.6, 0.94), rnd.normal(0, 0.14)
        for k in range(5):  # leaves like feathers
            u, s = rnd.uniform(0.08, 0.55), rnd.choice([-1, 1])
            px, py = x + lean * L * u ** 1.9, S - L * u
            for j in range(9):
                t = j / 9
                q.leaf(px + s * 95 * t, py - 60 * t, 34 * (1 - t * 0.6), 6, s * (0.9 + rnd.normal(0, 0.8)), 98, 0.38, 0.2 + 0.05 * rnd.random(), 'saw', False)
        tx, ty = q.blade(x, S + 4, L, 6, lean, 82, 0.32, 0.3)
        for k in range(15):
            a = (k / 14 - 0.5) * 2.5
            hx, hy = tx + np.sin(a) * 74, ty + 34 - np.cos(a) * 46
            q.stem([(tx, ty + 36), (hx, hy)], 2, 1.5, 84, 0.3, 0.3)
            for _ in range(11):
                q.dot(hx + rnd.normal(0, 9), hy + rnd.normal(0, 4.5), rnd.uniform(3, 5), 60, 0.14, rnd.uniform(0.72, 0.92))
    return q.done()


def nettle():
    q = Sheet()
    for i in range(13):
        k, x, L, lean = i / 13, S * rnd.uniform(0.16, 0.84), S * rnd.uniform(0.52, 0.95), rnd.normal(0, 0.13)
        q.blade(x, S + 4, L, 6, lean, 82, 0.28, 0.24)
        for j in range(11):
            t = 0.1 + 0.9 * j / 11
            px, py = x + lean * L * t ** 1.9, S - L * t * (1 - 0.18 * abs(lean) * t)
            z = 104 * (1 - 0.72 * t)
            for s in (-1, 1):
                q.leaf(px, py, z * rnd.uniform(0.85, 1.15), z * 0.27, s * (1.35 - 0.5 * t) + rnd.normal(0, 0.14), 103 + rnd.normal(0, 4), 0.36, (0.13 + 0.1 * k) * (0.8 + 0.5 * t), 'saw')
    return q.done()


def sapling():
    """A young tree: a thin stem, boughs that reach up and leaves only towards their ends."""
    q, tips = Sheet(), []
    x, y, d, trunk = S / 2, S, 0.0, []
    for i in range(19):
        trunk.append((x, y))
        x += np.sin(d) * S * 0.041
        y -= np.cos(d) * S * 0.041
        d += rnd.normal(0, 0.07) - d * 0.2
    q.stem(trunk, 12, 3, 30, 0.18, 0.2)
    for i in range(5, 19):
        t = (i - 5) / 13
        for s in (-1, 1):
            if rnd.random() < 0.16:
                continue
            a, L = s * rnd.uniform(0.75, 1.2), S * (0.1 + 0.3 * np.sin(np.pi * (0.26 + 0.7 * t))) * rnd.uniform(0.6, 1.1)
            px, py, pts = *trunk[i], []
            for k in range(8):
                pts.append((px, py))
                px += np.sin(a) * L / 8
                py -= np.cos(a) * L / 8
                a += -0.07 * s + rnd.normal(0, 0.13)
                if k > 0:
                    tips.append((px, py, a))
            q.stem(pts, 4.5, 1.6, 30, 0.18, 0.18)
    n = 520
    for i in range(n):
        px, py, a = tips[int(rnd.integers(len(tips)))]
        k = i / n
        if abs(px - S / 2) > S * 0.46:
            continue
        q.leaf(px + rnd.normal(0, 15), py + rnd.normal(0, 13), rnd.uniform(32, 50), rnd.uniform(10, 15), a + rnd.normal(0, 0.8), 82 + rnd.normal(0, 6), 0.38, 0.13 + 0.19 * k + rnd.normal(0, 0.012), 'oval')
    return q.done()


def reeds():
    q = sward(58, 0.99, 9, hue=(74, 8), sat=0.34, lit=0.33, dry=0.32, lean=0.12, spread=0.43)
    for i in range(8):
        x, L, lean = S * rnd.uniform(0.18, 0.82), S * rnd.uniform(0.74, 0.92), rnd.normal(0, 0.06)
        tx, ty = q.blade(x, S + 4, L, 5, lean, 66, 0.3, 0.32)
        q.stem([(tx, ty - 38), (tx, ty)], 3, 3, 40, 0.3, 0.34)
        q.d.rounded_rectangle([tx - 9, ty, tx + 9, ty + 96], 9, fill=hsl(24, 0.45, 0.19))
        q.d.rounded_rectangle([tx - 6, ty + 5, tx - 1, ty + 90], 3, fill=hsl(26, 0.42, 0.27))
    return q.done()


PLATES = [
    lambda: spray(1150, 58, 19, 86, 0.4, 'oak'), lambda: spray(820, 62, 20, 82, 0.42, 'oak', twigs=9, reach=0.47), lambda: spray(1350, 36, 14, 76, 0.44, 'drop', twigs=12, reach=0.47, lo=0.16, hi=0.38), bough,
    lambda: sward(190, 0.62, 12, sat=0.38, dry=0.03, lean=0.34, spread=0.42, dome=0.35, fan=0.3, deep=0.42).done(), seeded, lambda: meadow([daisy, daisy, buttercup], 17, 0.6), lambda: meadow([poppy, poppy, cornflower, cornflower, bell], 17, 0.62),
    fern, lambda: bush(1900, 47, 15, 96, 0.36, 'saw', dots=(0.018, berry)), heather, broom,
    parsley, nettle, sapling, reeds,
]

def plate(i):
    """Each picture has dice of its own, so that touching up one leaves the rest as they were."""
    global rnd
    rnd = np.random.default_rng(1100 + i)
    return PLATES[i]()


if __name__ == '__main__':
    out = np.zeros((T * 4, T * 4, 4))
    with ProcessPoolExecutor(4) as pool:
        for i, a in enumerate(pool.map(plate, range(16))):
            print(i, 'cover %.2f' % (a[..., 3].mean() / 255), 'mean', (a[..., :3].sum((0, 1)) / max(1, a[..., 3].sum())).round(3))
            out[(i // 4) * T:(i // 4 + 1) * T, (i % 4) * T:(i % 4 + 1) * T] = a
    # the game multiplies colour by cover as it loads, so what is hidden under none of it can be anything
    straight = np.where(out[..., 3:] > 0, np.minimum(255, out[..., :3] * 255 / np.maximum(out[..., 3:], 1)), 0)
    Image.fromarray(np.concatenate([straight, out[..., 3:]], 2).round().astype('uint8'), 'RGBA').save(OUT, quality=74, alpha_quality=80, method=4)
    print('flora.webp', os.path.getsize(OUT) // 1024, 'KB')
