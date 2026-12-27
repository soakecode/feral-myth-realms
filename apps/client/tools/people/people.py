"""What the people of the island wear. `python people.py OUT [name,name…]`, with the folder of the packs in MH: see docs/RECURSOS.md."""
import base64, json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mh, sheet
from bind import I, smooth, three, unit
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from outfit import Body, FORE, HAND, HEAD, KIND, LAW, MOST, NECK, Piece, bake, covered, few, fingers, garment, grasp, part, skin, snip, tuck, _place
from sheet import bumps, fbm, light, noise, picture, ridges, sample

SIZE = 768
TINT, SECOND, OWN, BARE = 1., .35, .65, 0.
"""How the picture tells what is dyed with the colour of its wearer, what with a second dye, what keeps its own colour, and bare metal."""
MUD = np.array([.085, .06, .037])
WOOL, LINEN = (.31, .31, .31), (.2, .163, .113)

def lum(c): return c @ np.array([.3, .59, .11])
def pic(o, file, uv=None):
    a = picture(file, o['px'] * sheet.Image.open(file).width); return light(sample(a, o['uv'] if uv is None else uv)[:, :3] / 255)
def wear(o, c, a, rough, mud=.6, dust=.1):
    """What use does to a cloth: blotches, sun on what faces up, mud climbing from the ground."""
    X, N = o['X'], o['N']; big, fine = fbm(X * 9), noise(X * 75); c = c * (1 + .13 * big + .07 * fine)[:, None]; c = c * (1 + dust * np.clip(N[:, 1], -.3, 1))[:, None]; m = smooth(.42, .02, X[:, 1] + .15 * fbm(X * 17)) * mud; c = c * (1 - m[:, None]) + MUD * m[:, None]; a = np.where(np.asarray(a) > .8, a - m * .22, a); return c, a, np.clip(rough + .05 * noise(X * 31) + m * .1, .15, 1)
def cloth(file, dye=TINT, tone=WOOL, nrm=None, deep=.7, bump=.35, k=1., green=1., rough=.9, uv=None, mud=.6, gain=1., cap=1.9, folds=None, worn=.5, drape=None):
    """Cloth from a picture: its light and dark over a dye, or its own colours (`tone` None)."""
    def f(o):
        u = uv(o['uv']) if uv else o['uv']; o = {**o, 'uv': u, 'px': o['px'] * getattr(uv, 'scale', 1)}; c = pic(o, file); L = lum(c)
        if tone is not None: c = np.minimum(cap, (L / max(1e-4, np.median(L))) ** deep)[:, None] * np.array(tone)
        else: c = c * gain
        w = sheet.Image.open(file).width; h = lambda q: np.sqrt(lum(pic(o, file, q))); n = 0
        if nrm: n = bumps(o, nrm, k, green)
        if bump: n = n + ridges(o, h, 0, bump / (np.median(np.sqrt(L)) + .05) * .8)
        a = np.full(len(L), dye)
        if folds: v, m = folds(o); c = c * (1 + 1.5 * v)[:, None]; n = n + m; a = faded(c, a, v, o, worn)
        if drape: v = drape(o['X']) / drape.deep; c = c * (1 + .26 * np.clip(v, -1, 1))[:, None]; n = n + carved(o, drape, 1., .0025)
        c = uneven(o, c); c, a, r = wear(o, c, a, rough, mud); return dict(c=c, a=a, rough=r, n=n)
    return f
def even(file, px=18):
    """The same picture without the broad light and shade painted in it: the weave and the seams stay."""
    to = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.cache', 'even-' + os.path.basename(file)); to = os.path.splitext(to)[0] + '.png'
    if not os.path.exists(to): a = np.asarray(sheet.Image.open(file).convert('RGB'), np.float32) / 255; L = lum(a); on = (L < .93) * 1.; g = gaussian_filter(L * on, px) / np.maximum(gaussian_filter(on, px), 1e-3); sheet.Image.fromarray((np.clip(a * (np.median(g[on > 0]) / np.maximum(g, .01))[..., None], 0, 1) * 255).astype(np.uint8)).save(to)
    return to
def draped(waist=1.02, hem=.74, deep=.01):
    """Cloth held by a belt: gathered above and below it, and open in folds towards the hem."""
    def H(P): a = np.arctan2(P[:, 0], P[:, 2]); ring = lambda k, y: noise(np.stack([np.sin(a) * k, P[:, 1] * y, np.cos(a) * k], 1) + 11.3); return deep * (smooth(waist, hem + .08, P[:, 1]) * ring(4.1, 1.3) + .34 * np.exp(-((P[:, 1] - waist) / .06) ** 2) * ring(9., 3.2))
    H.deep = deep; return H
def uneven(o, c):
    """No dye takes evenly: here a little warmer, there a little paler."""
    X = o['X']; q = fbm(X * 6.5 + 2); w = fbm(X * 3.1 + 7); return c * (1 + q[:, None] * np.array([.1, .02, -.1]) + w[:, None] * .14)
def faded(c, a, v, o, k):
    """The dye goes first from whatever sticks out: the tops of the folds, the shoulders."""
    return np.where(a > .8, a - k * .2 * smooth(.04, .16, v + .05 * np.clip(o['N'][:, 1], 0, 1) + .05 * fbm(o['X'] * 14)), a)
def borrowed(src, file, depth=.0065, spread=44, deny=None, reach=.05):
    """The folds of another garment, photographed: where that one, worn on the same body, is lighter or darker than around it."""
    A, U = src.P[src.F], src.uv[src.T]; n = np.maximum(1, np.ceil(np.linalg.norm(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]), axis=1) / 2 / .0024 ** 2 * 1.3).astype(int)); i = np.repeat(np.arange(len(A)), n); g = np.random.default_rng(5); u, v = g.random(len(i)), g.random(len(i)); q = u + v > 1; u[q], v[q] = 1 - u[q], 1 - v[q]; at = lambda B: B[i, 0] + (B[i, 1] - B[i, 0]) * u[:, None] + (B[i, 2] - B[i, 0]) * v[:, None]; S, V = at(A), at(U); im = sheet.Image.open(file).convert('RGB'); im.thumbnail((1024, 1024)); L = np.sqrt(lum(light(np.asarray(im, np.float32) / 255))); on = np.zeros(L.shape); h, w = L.shape; on[np.clip(((1 - V[:, 1]) * h).astype(int), 0, h - 1), np.clip((V[:, 0] * w).astype(int), 0, w - 1)] = 1; on = gaussian_filter(on, 1.5) > .2; k = spread / 2; B = gaussian_filter(L * on, k) / np.maximum(gaussian_filter(on * 1., k), 1e-3); D = np.clip(L / np.maximum(B, 1e-3) - 1, -.42, .42) * on; D = gaussian_filter(D, .8); H = D[np.clip(((1 - V[:, 1]) * h).astype(int), 0, h - 1), np.clip((V[:, 0] * w).astype(int), 0, w - 1)]
    if deny is not None: H = H * (1 - deny(S))
    tree = cKDTree(S)
    def read(X): d, j = tree.query(X, k=3, workers=2); w = 1 / (d + 1e-4); return (H[j] * w).sum(1) / w.sum(1) * smooth(reach, reach * .5, d[:, 0])
    def f(o):
        e = .003; X, T, B = o['X'], o['Ts'], o['Bs']; d = lambda V: (read(X + V * e) - read(X - V * e))[:, None] / (2 * e) * depth; return read(X), -(T * d(T) + B * d(B))
    return f
# the light a face gives back in the pictures of the heads; hands see more weather
FACE = np.array([.49, .275, .195])
def flesh(file, k=.5):
    """Skin, told against the tone every person has of their own."""
    def f(o):
        c = pic(o, file); c = np.minimum(1, c * FACE / np.median(c, 0)); h = lambda q: np.sqrt(lum(pic(o, file, q))); n = ridges(o, h, 0, k); c = c * (1 + .05 * fbm(o['X'] * 60))[:, None]; return dict(c=c, a=np.full(len(c), OWN), rough=.56 + .05 * noise(o['X'] * 90), n=n)
    return f
def carved(o, H, k=1., e=.0011):
    """The relief of a height told in metres at every place in space."""
    X, T, B = o['X'], o['Ts'], o['Bs']; d = lambda V: ((H(X + V * e) - H(X - V * e)) / (2 * e))[:, None]; return -(T * d(T) + B * d(B)) * k
def mix(a, b, t): t = np.asarray(t); t = t[:, None] if t.ndim == 1 else t; return a * (1 - t) + b * t
def steel(file=None, base=(.4, .39, .375), trim=None, dent=.0005, rust=.5, rough=.36, edge=0.):
    """Plates that have seen use: hammer marks, scratches, rust where nobody rubs. Pale lines of the picture can be brass, and so can a border along every edge, `edge` wide."""
    def f(o):
        X = o['X']; q = pic(o, file) if file else np.full((len(X), 3), .2); L = lum(q); strap = (q[:, 0] > q[:, 2] * 1.7) & (L > .012) if file else np.zeros(len(X), bool); big, fine = fbm(X * 16), noise(X * 85); cut = smooth(.965, .995, 1 - np.abs(noise(X * np.array([420, 38, 60])))) * smooth(.1, .5, noise(X * 7)) + smooth(.965, .995, 1 - np.abs(noise(X * np.array([45, 330, 70])))) * smooth(.15, .5, noise(X * 6 + 5))
        c = np.array(base) * (1 + .17 * big + .09 * fine + .3 * cut)[:, None]; dirt = smooth(.12, .62, fbm(X * 24 + 3)) * rust; c = mix(c, np.array([.115, .062, .034]), dirt * .7); a = dirt * .2; r = rough + .12 * big + .2 * dirt - .06 * cut; line = smooth(.5, .72, L) if file and trim is not None else np.zeros(len(X)); d = o['on'](o['q'].rim) if edge else None; line = np.maximum(line * smooth(edge * 1.5, edge * 3, d), smooth(edge + .0012, edge - .0012, d)) if edge else line; c = c * (1 - .5 * np.exp(-((d - edge - .0022) / .0016) ** 2))[:, None] if edge else c; c = mix(c, np.array(trim if trim is not None else base) * (1 + .15 * fine)[:, None], line); r = r * (1 - line * .15)
        n = carved(o, lambda P: fbm(P * 19, 3) * dent * 1.7 + noise(P * 62) * dent * .35) + (ridges(o, lambda u: smooth(.45, .75, lum(pic(o, file, u))), 0, .5) if file else 0) + (carved(o, lambda P: .0014 * smooth(edge + .0016, edge - .0016, o['q'].edge.query(P, workers=2)[0]), 1., .0014) if edge else 0); c[strap] = np.array([.13, .062, .03]) * (1 + .3 * big[strap])[:, None]; a = np.where(strap, OWN, a); r = np.where(strap, .62, r); m = smooth(.3, .0, X[:, 1] + .1 * fbm(X * 17)) * .55; c = mix(c, MUD, m); a = np.maximum(a, m * .5); return dict(c=c, a=a, rough=np.clip(r + m * .3, .2, 1), n=n)
    return f
def hide(base=(.15, .076, .036), dye=OWN, grain=1., rough=.62, mud=.5, stitch=None, folds=None, drape=None, gain=1.):
    """Leather: creases, scuffs paler on what sticks out, a sewn line along the edge; when it is thin, the folds of a cloth."""
    def f(o):
        X = o['X']; big, fine = fbm(X * 11), noise(X * 130); lines = lambda P: np.exp(-(noise(P * 27 + fbm(P * 9)[:, None] * 1.6) / .2) ** 2) * smooth(-.12, .4, fbm(P * 6 + 3)); swell = lambda P: (fbm(P * 13, 2) * .0011 - lines(P) * .0008) * grain; c = np.array(base) * (1 + .2 * big + .06 * fine)[:, None] * (1 - .3 * min(1., grain) * lines(X))[:, None] * (1 + .16 * smooth(.1, .5, fbm(X * 15 + 5)))[:, None]; n = carved(o, swell, 1., .002)
        if folds: v, m = folds(o); c = c * np.maximum(.3, 1 + 1.3 * gain * v)[:, None]; n = n + m * gain
        if drape: v = drape(o['X']) / drape.deep; c = c * (1 + .22 * np.clip(v, -1, 1))[:, None]; n = n + carved(o, drape, 1., .0025)
        if stitch is not None: d = o['on'](o['q'].rim if stitch is True else stitch); s = np.exp(-((d - .009) / .0011) ** 2) * (np.sin((X[:, 0] + X[:, 1] * 1.3 + X[:, 2]) * 900) > -.35); c = mix(c, np.array([.4, .33, .22]), s * .8); c = c * (1 - .45 * np.exp(-(d / .0025) ** 2))[:, None]
        c, a, r = wear(o, c, np.full(len(X), dye), rough, mud); return dict(c=c, a=a, rough=np.clip(r - .1 * np.abs(big), .2, 1), n=n)
    return f
def weave(base, dye=TINT, rough=.93, mud=.6, folds=0., hem=None, trim=None, ply=1., sag=()):
    """Plain cloth with no picture: uneven yarn, soft creases, a turned-up hem or a border worked in thread."""
    def f(o):
        X = o['X']; soft = lambda P: (fbm(P * np.array([13, 5, 13]), 3) * .0042 + noise(P * np.array([42, 15, 42]) + 3) * .0011) * folds; c = np.array(base) * (1 + .1 * fbm(X * 26) + .07 * noise(X * np.array([210, 40, 210])) * ply)[:, None]; n = carved(o, soft, 1., .002) if folds else 0; a = np.full(len(X), dye); r = np.full(len(X), rough)
        for g in sag:
            if hasattr(g, 'deep'): v = g(X) / g.deep; c = c * (1 + .24 * np.clip(v, -1, 1))[:, None]; n = n + carved(o, g, 1., .0025)
            else: v, m = g(o); c = c * (1 + 1.4 * v)[:, None]; n = n + m; a = faded(c, a, v, o, .5)
        if hem is not None: d = o['on'](hem); c = c * (1 - .3 * np.exp(-((d - .017) / .002) ** 2) - .25 * np.exp(-(d / .003) ** 2))[:, None]
        if trim: t, tn = trim(o); c = mix(c, t['c'], t['k']); a = np.where(t['k'] > .5, t['a'], a); r = np.where(t['k'] > .5, .5, r); n = n + tn
        c = uneven(o, c); c, a, r = wear(o, c, a, r, mud); return dict(c=c, a=a, rough=r, n=n)
    return f
def badge(y=1.315, big=.088, tone=(.34, .285, .195)):
    """What a company wears over its coats: the wheel of its shields on the breast and a band along every edge, in a paint that has cracked and rubbed off."""
    def f(o):
        X, N, d = o['X'], o['N'], o['on'](o['q'].rim); x, v = X[:, 0], X[:, 1] - y; r = np.hypot(x, v); s = .0022; blade = smooth(-.16, .16, np.cos(6 * np.arctan2(x, v) + 24 * r) - (-.12 + .75 * smooth(.02, big, r))) * smooth(.021 - s, .021 + s, r) * smooth(big + s, big - s, r); wheel = np.maximum(np.maximum(blade, smooth(.013 + s, .013 - s, r)), smooth(.0035 + s, .0035 - s, np.abs(r - big - .013))) * (X[:, 2] > 0) * smooth(.1, .4, N[:, 2]); band = smooth(.0045 + s, .0045 - s, np.abs(d - .026)); k = np.maximum(wheel, band) * smooth(-.62, -.2, fbm(X * 34)) * (1 - .4 * smooth(.1, .6, noise(X * 78)))
        return dict(c=np.array(tone) * (1 + .12 * fbm(X * 22))[:, None], a=OWN, k=k), 0.
    return f
def pelt(base=(.105, .068, .042), tip=(.3, .22, .15), rough=.95):
    """Fur, combed down."""
    def f(o):
        X = o['X']; q = noise(X * np.array([420, 30, 420]) + fbm(X * 9)[:, None] * .8) * .7 + noise(X * np.array([130, 14, 130])) * .5; c = mix(np.broadcast_to(np.array(base), (len(X), 3)), np.array(tip), smooth(-.2, .9, q)); return dict(c=c, a=np.full(len(X), OWN), rough=np.full(len(X), rough), n=carved(o, lambda P: noise(P * np.array([420, 30, 420])) * .0007 + noise(P * np.array([130, 14, 130])) * .0014, .8))
    return f
def rim(p, thick=None):
    """How far each point of a garment is from its nearest edge. In the triangles that `thick` picks by their place in the picture, an edge is also where a strap turns over."""
    w = p.weld[p.F]; e = np.sort(np.concatenate([w[:, [0, 1]], w[:, [1, 2]], w[:, [2, 0]]]), 1); u, k, n = np.unique(e, axis=0, return_inverse=True, return_counts=True); on = n == 1
    if thick is not None:
        A = p.P[p.F]; N = unit(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0])); s = np.zeros((len(u), 3)); np.add.at(s, k.ravel(), np.tile(N, (3, 1))); m = np.zeros(len(u), bool); m[k.ravel()[np.tile(thick(p.uv[p.T].mean(1)), 3)]] = True; on = on | (m & (n == 2) & (np.linalg.norm(s, axis=1) < 1.66))
    if len(getattr(p, 'sewn', ())): t = cKDTree(p.sewn); on = on & ~((t.query(p.P[u[:, 0]])[0] < 1e-6) & (t.query(p.P[u[:, 1]])[0] < 1e-6))
    if not on.any(): return np.ones(len(p.P))
    A, B = p.P[u[on, 0]], p.P[u[on, 1]]; p.edge = cKDTree(np.concatenate([A + (B - A) * t for t in np.linspace(0, 1, 9)[:-1]])); return np.minimum(1., p.edge.query(p.P)[0])
def parted(*pairs):
    """Different stuffs in one garment: (where, tone) pairs, the last one for the rest."""
    def f(o):
        out = None; left = np.ones(len(o['X']), bool)
        for w, t in pairs:
            m = left & (w(o['uv']) if w else left)
            if not m.any(): continue
            q = {k: v[m] if isinstance(v, np.ndarray) and len(v) == len(m) else v for k, v in o.items()}; q['on'] = lambda v, m=m: o['on'](v)[m]; r = t(q)
            if out is None: out = {k: np.zeros((len(m),) + (np.shape(v)[1:] if np.ndim(v) else ())) for k, v in dict(c=0, a=0, rough=0, n=0).items()}; out['c'] = np.zeros((len(m), 3)); out['n'] = np.zeros((len(m), 3))
            for k in out: out[k][m] = r.get(k, 0)
            left &= ~m
        return out
    return f

MAN, WOMAN, CHILD = dict(gender=1, age=.6, muscle=.58), dict(gender=0, age=.55, muscle=.5), dict(gender=.6, age=.25, slim=.83)
_bodies = {}
def body(name):
    if name not in _bodies: _bodies[name] = Body(**dict(man=MAN, woman=WOMAN, child=CHILD, brawn=dict(gender=1, age=.6, muscle=.95, weight=.6), knight=dict(gender=1, age=.6, muscle=.75), lean=dict(gender=1, age=.75, muscle=.45, weight=.42), lean2=dict(gender=1, age=.6, muscle=.5, weight=.44), maid=dict(gender=0, age=.5, muscle=.45, weight=.4), strong=dict(gender=1, age=.65, muscle=.78, weight=.58), stout=dict(gender=0, age=.65, muscle=.72, weight=.6))[name])
    return _bodies[name]
SKIN = lambda n: mh.path('skins', n)

# how each finger bends in a hand that hangs at ease, and the thumb
REST_ = [(.3, .42, .22), (.36, .5, .26), (.42, .54, .28), (.46, .56, .3)], (.0, .16, .22)
def steady(d, p, most=.012):
    """Points that would go somewhere else than all their neighbours go with them."""
    e = np.concatenate([p.F[:, [0, 1]], p.F[:, [1, 2]], p.F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); n = np.zeros(len(d)); s = np.zeros_like(d); np.add.at(n, e[:, 0], 1); np.add.at(s, e[:, 0], d[e[:, 1]]); L = [d[e[e[:, 0] == i, 1]] for i in np.nonzero(np.linalg.norm(s / np.maximum(n, 1)[:, None] - d, axis=1) > most)[0]]; out = d.copy()
    for i, q in zip(np.nonzero(np.linalg.norm(s / np.maximum(n, 1)[:, None] - d, axis=1) > most)[0], L):
        m = np.median(q, 0)
        if np.linalg.norm(m - d[i]) > most: out[i] = m
    return out
def hands(b, file, alts=None, sel=None, worth=1.7, r=.0175):
    """Hands that hang at ease, and the same ones closed round a haft of radius `r`."""
    s = HAND > .35 if sel is None else sel; p = skin(b, s, flesh(file), worth, 'hands', alts)
    p.P = _place(b, fingers(b, REST_[0], thumb=REST_[1]), b.w53)[0][p.ids]; p.N = sheet.normals(p.P, p.F, p.weld); fist = _place(b, grasp(b, r), b.w53)[0][p.ids]
    fist = p.P + steady(fist - p.P, p)
    for n, q in (alts or {}).items(): p.alts[n] = _place(q, fingers(q, REST_[0], thumb=REST_[1]), q.w53)[0][p.ids]
    return p, {'hands': fist}

# ---- made here, over what is already worn ---------------------------------------------------------------
def _of(p, n): return p.P if n is None else p.alts[n]
def sheetlike(name, b, layers, build, weights, kind, tone, worth=1., thick=.004, alts=None):
    """A piece built over others, on every body they were cut for. `build(points)` gives a grid of places over them."""
    G = build(np.concatenate([sheet.points(p.P, p.F, .008) for p in layers])); h, w = G.shape[:2]; i = np.arange(h * w).reshape(h, w); a, b_, c, d = (q.ravel() for q in (i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1])); F = np.concatenate([np.stack([a, d, c], 1), np.stack([a, c, b_], 1)]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G[:, w // 2], axis=0), axis=1))]); M = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G[h // 2], axis=0), axis=1))]); uv = np.stack(np.meshgrid(M, 1 - L), -1).reshape(-1, 2)
    def two(G): P = G.reshape(-1, 3); N = sheet.normals(P, F, sheet.welded(P)); return np.concatenate([P, P - N * thick])
    P = two(G); n = h * w; edge = np.concatenate([i[0], i[1:, -1], i[-1, -2::-1], i[-2:0:-1, 0]]); e2 = np.roll(edge, -1); FF = np.concatenate([F, F[:, ::-1] + n, np.stack([edge, edge + n, e2 + n], 1), np.stack([edge, e2 + n, e2], 1)]); N = sheet.normals(P[:n], F, sheet.welded(P[:n]))
    # each face and the rim that joins them have their own place in the picture
    E = len(edge); s = np.concatenate([[0], np.cumsum(np.linalg.norm(P[e2] - P[edge], axis=1))]); a = 2 * n + 2 * np.arange(E); T = np.concatenate([F, F[:, ::-1] + n, np.stack([a, a + 1, a + 3], 1), np.stack([a, a + 3, a + 2], 1)]); uv = np.concatenate([uv, uv + [0, 2], np.stack([np.repeat(s, 2), 5 + np.tile([0, thick], E + 1)], 1)])
    if (N[n // 2] @ np.array([0, 0, 1])) * np.sign(P[n // 2, 2] + 1e-9) < 0 and name != 'ring': FF, T = FF[:, ::-1], T[:, ::-1]
    p = Piece(name, P, FF, T, uv, weights(P, layers), KIND[kind], tone, worth); p.law = getattr(weights, 'law', None); p.under[n:2 * n] = 3 * (name == 'apron'); p.rim = np.concatenate([np.minimum.reduce([np.linalg.norm(G - G[:1], axis=-1), np.linalg.norm(G - G[-1:], axis=-1), np.linalg.norm(G - G[:, :1], axis=-1), np.linalg.norm(G - G[:, -1:], axis=-1)]).ravel()] * 2)
    for k in alts or {}: p.alts[k] = two(build(np.concatenate([sheet.points(_of(q, k), q.F, .008) for q in layers])))
    return p
def nearby(P, layers):
    """Moved by whatever lies under it."""
    S = np.concatenate([q.P[np.unique(q.F)] for q in layers]); W = np.concatenate([q.W[np.unique(q.F)] for q in layers]); d, i = cKDTree(S).query(P, k=6); w = 1 / (d + .004); return three((W[i] * w[..., None]).sum(1) / w.sum(1, keepdims=True))
def taut(P, layers):
    """A strap is pulled tight: an arm that moves takes it along half as much as the cloth under it, and it never sinks into that cloth."""
    W = nearby(P, layers); a = W[:, 4:12] * .5; W[:, 4:12] -= a; W[:, 2] += a.sum(1); return W
def hung(law='gown'):
    def f(P, layers): W = nearby(P, layers); k = smooth(1.04, .9, P[:, 1])[:, None]; return few(W * (1 - k) + LAW[law](P) * k, MOST[law])
    f.law = law; return f
def front(top, low, half, off=.009, cols=27, rows=40):
    """A sheet that hangs before the body from one height to another, pulled tight over whatever sticks out."""
    def f(S):
        ys = np.linspace(top, low, rows); G = np.zeros((rows, cols, 3)); S = S[S[:, 2] > -.02]
        for r, y in enumerate(ys):
            xs = np.linspace(-1, 1, cols) * half((y - low) / (top - low)); n = S[np.abs(S[:, 1] - y) < .014]; z = np.array([n[np.abs(n[:, 0] - x) < .016][:, 2].max(initial=-.05) for x in xs]) if len(n) else np.full(cols, .05); hull = z.copy()
            for i in range(cols):
                for j in range(i + 2, cols): t = (np.arange(i + 1, j) - i) / (j - i); hull[i + 1:j] = np.maximum(hull[i + 1:j], z[i] * (1 - t) + z[j] * t)
            G[r] = np.stack([xs, np.full(cols, y), hull], 1)
        z = G[..., 2]; low_ = ys < 1.0; z[low_] = np.maximum.accumulate(z[low_] - .0, axis=0) * .35 + z[low_] * .65; G[..., 2] = np.maximum(gaussian_filter(z, (2.2, 1.6), mode='nearest'), z - .002) + off; return G
    return f
def girdle(y, wide, off=.004, steps=64, dip=0.):
    """A band round the waist."""
    def f(S):
        c = np.array([0., .025]); n = S[(np.abs(S[:, 1] - y) < wide) & (np.abs(S[:, 0]) < .215)]; a = np.arctan2(n[:, 0] - c[0], n[:, 2] - c[1]); r = np.hypot(n[:, 0] - c[0], n[:, 2] - c[1]); th = np.linspace(-np.pi, np.pi, steps + 1); R = np.array([r[np.abs(np.angle(np.exp(1j * (a - t)))) < .09].max(initial=.09) for t in th]); R[-1] = R[0]; R = gaussian_filter(np.maximum(R, gaussian_filter(R, 1.5, mode='wrap')), 1., mode='wrap'); R[-1] = R[0]
        return np.stack([np.stack([c[0] + np.sin(th) * (R + off), np.full(len(th), y + wide * (.5 - v)) - dip * np.cos(th), c[1] + np.cos(th) * (R + off)], 1) for v in (0, .5, 1)])
    return f
def tidy(p, least):
    """Throws away the scraps of a piece: whatever hangs together and is smaller than `least`, in square metres."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    w = p.weld[p.F]; n = p.weld.max() + 1; c = connected_components(coo_matrix((np.ones(len(w) * 2), (np.r_[w[:, 0], w[:, 1]], np.r_[w[:, 1], w[:, 2]])), (n, n)), False)[1][w[:, 0]]; A = p.P[p.F]; return p.keep(np.bincount(c, np.linalg.norm(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]), axis=1) / 2)[c] > least)
def lame(b, layers, top, low, off, flare, tone, steps=72, rows=6):
    """A band of steel round the body from one height to another, standing further off towards its foot."""
    def f(S):
        c = np.array([0., .025]); S = S[(np.abs(S[:, 0]) < .23) & (S[:, 1] > low - .02) & (S[:, 1] < top + .02)]; a, r = np.arctan2(S[:, 0] - c[0], S[:, 2] - c[1]), np.hypot(S[:, 0] - c[0], S[:, 2] - c[1]); th = np.linspace(-np.pi, np.pi, steps + 1); ys = np.linspace(top, low, rows); R = np.array([[r[(np.abs(S[:, 1] - y) < .016) & (np.abs(np.angle(np.exp(1j * (a - t)))) < .1)].max(initial=.09) for t in th[:-1]] for y in ys]); R = gaussian_filter(np.maximum(R, gaussian_filter(R, (1, 2.2), mode=('nearest', 'wrap'))), (.8, 1.6), mode=('nearest', 'wrap')); R = np.concatenate([R, R[:, :1]], 1) + (off + flare * np.linspace(0, 1, rows) ** 2)[:, None]
        return np.stack([c[0] + np.sin(th) * R, np.broadcast_to(ys[:, None], R.shape), c[1] + np.cos(th) * R], 2)
    p = sheetlike('ring', b, layers, f, nearby, 'metal', tone, .9, .003); p.rim = np.maximum(0, np.minimum(top - p.P[:, 1], p.P[:, 1] - low)); m = p.rim < 1e-6; q = p.P[m]; o = np.argsort(np.arctan2(q[:, 0], q[:, 2] - .025)); p.edge = cKDTree(np.concatenate([q[o]] + [e[:-1] * (1 - t) + e[1:] * t for e in (q[o][q[o][:, 1] > (top + low) / 2], q[o][q[o][:, 1] < (top + low) / 2]) for t in (.2, .4, .6, .8)])); return p
def strap(path, wide, off=.004, steps=54):
    """A ribbon laid over what is worn, through a few places."""
    def f(S):
        t = np.linspace(0, len(path) - 1, steps); i = np.minimum(t.astype(int), len(path) - 2); k = (t - i)[:, None]; A = np.array(path); L = A[i] * (1 - k) + A[i + 1] * k; tree = cKDTree(S)
        for _ in range(8):  # pulled tight over the body, with its places evenly spread
            d, j = tree.query(L, k=12); L = L * .2 + S[j].mean(1) * .8; L[1:-1] = (L[:-2] + L[1:-1] * 2 + L[2:]) / 4; s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]); L = np.stack([np.interp(np.linspace(0, s[-1], steps), s, L[:, q]) for q in range(3)], 1)
        away = unit(L - np.stack([np.zeros(steps), np.minimum(L[:, 1], 1.36), np.zeros(steps)], 1)); out = []
        for p, w in zip(L, away): q = S[tree.query_ball_point(p, .045)]; n = np.linalg.svd(q - q.mean(0), full_matrices=False)[2][2] if len(q) > 5 else w; out.append(n * np.sign(n @ w))
        out = unit(gaussian_filter(np.array(out), (1.5, 0), mode='nearest')); T = unit(np.gradient(L, axis=0)); X = unit(np.cross(T, out)); N = np.cross(X, T); return np.stack([L + N * off + X * wide * (v - .5) for v in (0, 1)])
    return f

def along(b, side='l'):
    """How far down the arm a point is: nothing at the shoulder, one at the elbow, two at the wrist; the same on both sides."""
    A, B, C = (b.stand.J[side + k] for k in ('-shoulder', '-elbow', '-hand')); d, e = B - A, C - B; far = lambda v, t, d: np.linalg.norm(v - t[:, None] * d, axis=1)
    def f(P): v = np.abs(P) * [1, 0, 0] + P * [0, 1, 1] - A; w = v - d; t, s = v @ d / (d @ d), w @ e / (e @ e); return np.where(np.abs(P[:, 0]) < .15, 0., np.where((s > 0) & (far(w, np.clip(s, 0, 1), e) < .12), 1 + s, np.where(far(v, t, d) < .13, t, 0.)))
    return f
def rolled(s, wide=.036, off=.003, steps=28):
    """The end of a sleeve, turned up over itself, round the arm it is on: left with `s` 1, right with -1."""
    def f(S):
        S = S[S[:, 0] * s > .2]; c = S.mean(0); d = np.linalg.svd(S - c, full_matrices=False)[2][0]; d = d * np.sign(d[0] * s); t = (S - c) @ d; end = np.percentile(t, 99.3); e1 = unit(np.cross(d, [0, 0, 1.])); e2 = np.cross(d, e1); q = S[t > end - wide * 1.5] - c; x, y = q @ e1, q @ e2; m = np.array([(x.max() + x.min()) / 2, (y.max() + y.min()) / 2]); a, r = np.arctan2(x - m[0], y - m[1]), np.hypot(x - m[0], y - m[1]); th = np.linspace(-np.pi, np.pi, steps + 1)
        R = np.array([np.percentile(r[np.abs(np.angle(np.exp(1j * (a - w)))) < .32], 92) for w in th[:-1]]); R = gaussian_filter(np.maximum(R, gaussian_filter(R, 2, mode='wrap')), 1.2, mode='wrap'); R = np.append(R, R[0]); k = np.sin(np.linspace(-1, 1, 5) * np.pi / 2)
        return np.stack([c + d * (end + .002 + wide * (v - 1) / 2) + ((R + off + .0045 * np.sqrt(max(0., 1 - v * v)) + .0012 * np.sin(5 * th + 2 * v))[:, None] * (np.sin(th)[:, None] * e1 + np.cos(th)[:, None] * e2)) + m[0] * e1 + m[1] * e2 for v in k])
    return f

# ---- the clothes ----------------------------------------------------------------------------------------
VIKING = 'suits02:rehmanpolanski_viking_'
def plain(uv):
    """The breast of the tunic without its mail: the cloth of the skirt goes on upwards."""
    x, y = uv[:, 0] * 398, (1 - uv[:, 1]) * 398; m = ((x > 36) & (x < 142) | (x > 210) & (x < 337)) & (y > 74) & (y < 184); y = np.where(m, 186 + np.abs((184 - y) % 132 - 66), y); return np.stack([x / 398, 1 - y / 398], 1)
mail = lambda uv: ((uv[:, 0] > .08) & (uv[:, 0] < .37) | (uv[:, 0] > .525) & (uv[:, 0] < .855)) & (uv[:, 1] > .537) & (uv[:, 1] < .84)
belt = lambda uv: (uv[:, 0] > .855) & (uv[:, 0] < .985) & (uv[:, 1] < .84) & (uv[:, 1] > .3) | (uv[:, 0] > .555) & (uv[:, 1] < .23)
buckle = lambda uv: (uv[:, 0] > .92) & (uv[:, 1] > .9)
under = lambda uv: (uv[:, 0] < .54) & (uv[:, 1] < .28)
f = lambda p, n, *k: mh.clothes(p, n).picture(*k)
TUNIC, PANTS, BOOTS = 'rehmanpolanski_viking_tunic', 'rehmanpolanski_viking_pants', 'rehmanpolanski_viking_boots'
BRASS = lambda o: dict(c=np.broadcast_to(np.array([.42, .28, .1]), (len(o['X']), 3)) * (1 + .2 * fbm(o['X'] * 40))[:, None], a=np.zeros(len(o['X'])), rough=.4, n=0)
IRON = lambda o: dict(c=np.full((len(o['X']), 3), .3) * (1 + .2 * fbm(o['X'] * 40))[:, None], a=np.zeros(len(o['X'])), rough=.44, n=0)
def rings(o): X = o['X']; big = fbm(X * 9); d = smooth(.2, .7, fbm(X * 21 + 4)); return dict(c=mix(np.array([.235, .23, .222]) * (1 + .22 * big)[:, None], np.array([.1, .06, .038]), d * .55), a=d * .16, rough=.46 + .1 * big + .15 * d, n=carved(o, lambda P: fbm(P * np.array([15, 7, 15]), 3) * .003))
LEATHER = (.13, .066, .032)
def over(p, layers, gap=.005, m=None, axis=lambda P: P * [0, 1, 0] + [0, 0, .02], most=.03):
    """Keeps a belt, or a plate, outside what it holds: wherever something would show through, that part goes out and takes along whatever is beside it. `m`: which of its triangles; `layers`: pieces, each with the triangles of it that count."""
    F = p.F if m is None else p.F[m]; v = np.unique(F); n = p.weld.max() + 1; e = p.weld[np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])]; e = np.concatenate([e, e[:, ::-1]]); deg = np.maximum(1, np.bincount(e[:, 0], minlength=n)); B = np.array([(i, j, 4 - i - j) for i in range(5) for j in range(5 - i)]) / 4; out = lambda P: unit(P - axis(P))
    for k in (None, *p.alts):
        P = _of(p, k); A = P[F]; r = out(A.mean(1)); f = (unit(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0])) * r).sum(1) > .5; S = np.concatenate([sheet.points(_of(q, k), q.F if w is None else q.F[w], .004) for q, w in layers]); Q = np.einsum('kb,nbc->nkc', B, A[f]).reshape(-1, 3); R = np.repeat(r[f], len(B), 0); d, j = cKDTree(S).query(Q, k=48, distance_upper_bound=most + .005, workers=2); X = np.concatenate([S, [[9.] * 3]])[j] - Q[:, None]; h = (X * R[:, None]).sum(-1); h = np.where((X ** 2).sum(-1) - h * h < .0065 ** 2, h, -1).max(1)
        low = np.zeros(n); np.maximum.at(low, p.weld[np.repeat(F[f], len(B), 0)].ravel(), np.repeat(np.clip(h + gap, 0, most), 3)); x = low
        for _ in range(14): x = np.maximum(low, (x + np.bincount(e[:, 0], x[e[:, 1]], n) / deg) / 2)
        o = np.unique(F[f]); near = o[cKDTree(P[o]).query(P[v])[1]]; P[v] = P[v] + out(P[v]) * x[p.weld[near]][:, None]
    p.N[v] = sheet.normals(p.P, p.F, p.weld)[v]; return p
def loose(p, *inner): """A long skirt, clear of what is worn on the legs under it."""; return over(p, [(q, None) for q in inner], .006, p.P[p.F].mean(1)[:, 1] < .8, most=.04)
def shut(p, v):
    """Closes a slit: every point of its edge goes to the line between its two ends."""
    a, b = max(((i, j) for i in v for j in v), key=lambda k: np.linalg.norm(p.P[k[0]] - p.P[k[1]]))
    for P in (p.P, *p.alts.values()):
        A, D = P[a].copy(), P[b] - P[a]
        for i in v: same = p.weld == p.weld[i]; P[same] = A + D * np.clip((P[i] - A) @ D / (D @ D), 0, 1)
def darn(p, where):
    """Sews up the small holes whose edge lies where `where` says. Where one side laps over the other there is nothing to fill: both are drawn to the line between the ends of the slit."""
    w = p.weld[p.F]; e = np.concatenate([w[:, [0, 1]], w[:, [1, 2]], w[:, [2, 0]]]); f, c = np.tile(np.arange(len(w)), 3), np.repeat([0, 1, 2], len(w)); _, r, n = np.unique(np.sort(e, 1), axis=0, return_inverse=True, return_counts=True); after = {int(e[i, 0]): i for i in np.nonzero(n[r.ravel()] == 1)[0]}; new, sewn = [], []
    while after:
        a = next(iter(after)); L = [after.pop(a)]
        while int(e[L[-1], 1]) in after: L.append(after.pop(int(e[L[-1], 1])))
        v = [int(p.F[f[i], c[i]]) for i in L][::-1]; t = [int(p.T[f[i], c[i]]) for i in L][::-1]
        if e[L[-1], 1] != a or not 2 < len(L) < 13 or not where(p.P[v]).all(): continue
        sewn += v; z = unit(p.N[v].mean(0)); x = unit(np.cross([0, 1, 0], z)); X = np.stack([p.P[v] @ x, p.P[v] @ np.cross(z, x)], 1); cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); ring = list(range(len(v)))
        while len(ring) > 2:  # one ear after another, the smallest first
            ears = [(np.linalg.norm(X[ring[i - 1]] - X[ring[(i + 1) % len(ring)]]) + (0 if cr(X[ring[i - 1]], X[ring[i]], X[ring[(i + 1) % len(ring)]]) > 0 else 9), i) for i in range(len(ring))]; s, i = min(ears); q = [ring[i - 1], ring[i], ring[(i + 1) % len(ring)]]; ring.pop(i)
            if s < 9: new.append(([v[k] for k in q], [t[k] for k in q], p.kind[f[L[0]]]))
            elif s >= 9: shut(p, v); break
    p.sewn = p.P[sewn]
    if new: p.F = np.concatenate([p.F, [q[0] for q in new]]); p.T = np.concatenate([p.T, [q[1] for q in new]]); p.kind = np.concatenate([p.kind, [q[2] for q in new]])
    return p
def sark(b, **k): return mend(garment(b, VIKING + 'tunic', **k))
def edged(p): p.rim = rim(p, belt); return p
def mend(p):
    """That tunic closes with a wrap that leaves a gutter down the middle of its skirt, before and behind: the cloth goes across it as it lies on both sides, and so does its hem."""
    u = p.uv[p.T].mean(1); stuff = ~(belt(u) | buckle(u)); mine = np.zeros(len(p.P), bool); mine[p.F[stuff]] = True; X = np.arange(48) * .005 - .1175; out = np.abs(X) > .05; A = np.stack([np.ones(48), X, X * X], 1); lean = np.zeros_like(p.P); how = np.zeros(len(p.P)); first = p.N.copy()
    for P in (p.P, *p.alts.values()):
        S = sheet.points(P, p.F[stuff], .004); S = S[(np.abs(S[:, 0]) < .12) & (S[:, 1] < 1.03) & (S[:, 1] > .66)]
        for side in (1, -1):
            q = S[S[:, 2] * side > .03]; row, col = ((q[:, 1] - .66) / .01).astype(int), ((q[:, 0] + .12) / .005).astype(int); z = np.full((37, 48), -1.); np.maximum.at(z, (row, col), q[:, 2] * side); low = np.full(48, 9.); np.minimum.at(low, col, q[:, 1]); c = np.full((37, 3), np.nan)
            for r in range(37):
                m = out & (z[r] > -1)
                if m.sum() > 9 and X[m].min() < -.05 and X[m].max() > .05: c[r] = np.linalg.lstsq(A[m], z[r, m], rcond=None)[0]
            good = np.nonzero(~np.isnan(c[:, 0]))[0]
            if len(good) < 6: continue
            c = gaussian_filter(np.stack([np.interp(np.arange(37), good, c[good, k]) for k in range(3)], 1), (1.6, 0)); m = out & (low < 9); hem = A @ np.linalg.lstsq(A[m], low[m], rcond=None)[0]; has = low < 9; low = gaussian_filter(np.interp(X, X[has], low[has]), .8)
            v = np.nonzero(mine & (P[:, 2] * side > .03) & (np.abs(P[:, 0]) < .062) & (P[:, 1] < 1.03))[0]; x, y = P[v, 0], P[v, 1]; k = smooth(.062, .046, np.abs(x)) * smooth(.995, .945, y); y = y + (np.interp(x, X, hem) - np.interp(x, X, low)) * smooth(.07, .0, y - np.interp(x, X, low)) * k; t = np.clip((y - .66) / .01 - .5, 0, 35.99); a = t.astype(int); g = c[a] * (1 - (t - a))[:, None] + c[a + 1] * (t - a)[:, None]; fit = g[:, 0] + g[:, 1] * x + g[:, 2] * x * x; deep = fit - P[v, 2] * side; inner = first[v, 2] * side < -.2
            P[v, 1] = y; P[v, 2] += side * k * (deep - np.where(inner, np.clip(deep, .008, .014), np.clip(deep, 0, .002)))
            if P is p.P: d = (c[a + 1] - c[a]) / .01; lean[v] = unit(np.stack([-(g[:, 1] + 2 * g[:, 2] * x), -(d[:, 0] + d[:, 1] * x + d[:, 2] * x * x), np.full(len(v), side * 1.)], 1)); how[v] = np.where(inner, 0, k)
    B = p.P[p.F]; back = (np.cross(B[:, 1] - B[:, 0], B[:, 2] - B[:, 0]) * lean[p.F].sum(1)).sum(1) < 0; p.keep(~(stuff & back & (how[p.F].min(1) > .5))); n = sheet.normals(p.P, p.F, p.weld); p.N = unit(n * (1 - how[:, None]) + lean * how[:, None]); darn(p, lambda P: (np.abs(P[:, 0]) < .045) & (P[:, 1] < .95)); u = p.uv[p.T].mean(1); on = belt(u) | buckle(u); return over(p, [(p, ~on)], m=on) if on.any() and not on.all() else p
def strapping(base=LEATHER, rough=.5, mud=.2):
    """Bridle leather: smooth, darker where it has been handled, with a line pressed along each edge."""
    skin_ = hide(base, grain=.32, rough=rough, mud=mud)
    def f(o):
        t = skin_(o)
        if hasattr(o['q'], 'rim'): d = o['on'](o['q'].rim); e = lambda a, w: np.exp(-((d - a) / w) ** 2); t['c'] = t['c'] * (1 - .55 * e(0, .0028) - .5 * e(.0062, .0011) + .16 * e(.0085, .0014))[:, None]
        return t
    return f
def girt(b, alts, swell=.004, metal=BRASS): return edged(sark(b, alts=alts, skirt='legs', worth=1.05, swell=swell, keep=lambda P, uv: belt(uv) | buckle(uv), kinds=lambda uv, P: np.where(buckle(uv), 'metal', 'leather'), tone=parted((buckle, metal), (None, strapping()))))
def booted(b, alts, base=None, worth=.85): return garment(b, VIKING + 'boots', 'leather', alts=alts, worth=worth, tone=cloth(f('suits02', BOOTS), OWN, None, rough=.68, bump=.4, gain=.55))
SUIT = 'male_casualsuit01'
def creased(b, legs=False):
    """Folds of a real shirt, or of real trousers, on this body."""
    if legs: return borrowed(garment(b, 'sys:' + SUIT, keep=lambda P, uv: (P[:, 1] < 1.0) & (np.abs(P[:, 0]) < .3) & (uv[:, 0] > .3)), f('sys', SUIT), .0075, 60, lambda P: smooth(.8, .88, P[:, 1]))
    return borrowed(garment(b, 'sys:' + SUIT, keep=lambda P, uv: ((uv[:, 0] < .35) & (uv[:, 1] < .68)) | ((uv[:, 0] > .705) & (uv[:, 1] < .81))), f('sys', SUIT), .0085, 50, lambda P: smooth(.04, .022, np.abs(P[:, 0])) * (P[:, 2] > 0), .07)
def trousers(b, alts, base=(.27, .27, .27), dye=SECOND, worth=.8): return garment(b, VIKING + 'pants', alts=alts, worth=worth, tone=cloth(f('suits02', PANTS), dye, base, bump=.4, deep=1., folds=creased(b, True)))
def shirt(b, alts, tone=LINEN, dye=OWN, keep=None, worth=1., swell=0.): c = SUIT; return garment(b, 'sys:' + c, alts=alts, worth=worth, swell=swell, keep=lambda P, uv: (((uv[:, 0] < .35) & (uv[:, 1] < .68)) | ((uv[:, 0] > .705) & (uv[:, 1] < .81))) & (P[:, 1] > .8) & (keep(P) if keep else True), tone=cloth(f('sys', c), dye, tone, nrm=f('sys', c, 'normalmapTexture'), deep=.75, k=1.25, bump=.25, mud=.2))
def gloves(b, alts=None, base=(.115, .06, .03), r=.0165):
    """Leather over the hands."""
    p, fist = hands(b, SKIN('young_m.png'), alts, HAND > .2, 1.25, r); fat = lambda P: P + sheet.normals(P, p.F, sheet.welded(P)) * .0016; p.P = fat(p.P); fist['hands'] = fat(fist['hands']); p.kind[:] = KIND['leather']; p.tone = hide(base, rough=.6, mud=.1); p.alts = {k: fat(v) for k, v in p.alts.items()}; return p, fist

def stockings(b, alts=None, base=(.135, .112, .08), worth=.4):
    """Knitted wool up to the knee, for whoever wears nothing else under a skirt: it shows when they run or sit down."""
    p = skin(b, part('lowerleg', 'foot') > .3, weave(base, OWN, folds=.35), worth, 'hose', alts); n = lambda P: P + sheet.normals(P, p.F, p.weld) * .0035; p.P = n(p.P); p.alts = {k: n(v) for k, v in p.alts.items()}; p.kind[:] = KIND['cloth']; return p
def tunic(out):
    b = body('man'); alts = {'~': body('woman'), '^': body('child')}
    top = sark(b, alts=alts, skirt='legs', worth=1.05, kinds=lambda uv, P: np.where(buckle(uv), 'metal', np.where(belt(uv), 'leather', 'cloth')), tone=parted((buckle, IRON), (belt, strapping()), (under, cloth(f('suits02', TUNIC), OWN, LINEN, bump=.7, deep=1., folds=creased(b))), (None, cloth(even(f('suits02', TUNIC)), TINT, WOOL, uv=plain, bump=.5, deep=.9, folds=creased(b), drape=draped()))))
    edged(top); legs, boots = trousers(b, alts), booted(b, alts); hd, fist = hands(b, SKIN('young_m.png'), alts); tuck(legs, [boots], margin=.03, sunk=.012); tuck(legs, [top], 'legs'); return b, [top, legs, boots, hd], alts, fist

cord = lambda uv: (uv[:, 0] > .1) & (uv[:, 0] < .485) & (uv[:, 1] > .835)
MANTLE = lambda uv: (uv[:, 0] > .522) & (uv[:, 1] > .165) & (uv[:, 1] < .358); CAPE = lambda p: MANTLE(p.uv[p.T].mean(1))
def _robe(b, alts, tone, cordtone, hem=1.):
    # where the front of the mantle ends and the part over the arm begins, the cloth folds in towards the armpit
    fold_ = lambda P: P * np.stack([np.ones(len(P)), np.ones(len(P)), 1 - .5 * np.isin(np.arange(len(P)), np.unique(p.F[CAPE(p)])) * np.exp(-((np.abs(P[:, 0]) - .237) / .036) ** 2) * smooth(1.43, 1.37, P[:, 1])], 1)
    p = garment(b, 'suits02:donitz_monk_robe', alts=alts, worth=.95, free=lambda uv: MANTLE(uv) * smooth(.2, .27, uv[:, 1])); lift = lambda P: np.stack([P[:, 0], np.where(P[:, 1] < 1., 1. - (1. - P[:, 1]) * hem, P[:, 1]), P[:, 2]], 1); p.P = fold_(lift(p.P)); p.alts = {k: fold_(lift(v)) for k, v in p.alts.items()}; k = smooth(1.04, .93, p.P[:, 1])[:, None] * (p.W[:, 4:12].sum(1, keepdims=True) < .3); p.W = few(p.W * (1 - k) + LAW['gown'](p.P) * k, 4); p.law = 'gown'; p.rim = rim(p); p.tone = parted((cord, cordtone), (None, tone(p.rim))); return p
open_ = lambda tone: lambda o: {**tone(o), 'soft': .38, 'least': .4}  # light finds its way into it: a hood thrown back is no hole
ROPE = cloth(f('suits02', 'donitz_monk_robe'), OWN, (.25, .19, .11), deep=.8, bump=.5, rough=.85, mud=0)
def thrown(S, full=1.):
    """A hood thrown back, over the points of the robe it lies on: a soft bag from the nape to between the shoulders, that sinks in folds under its own weight."""
    g = .01; S = S[(S[:, 2] < .03) & (np.abs(S[:, 0]) < .24) & (S[:, 1] > 1.1) & (S[:, 1] < 1.62)]; z = np.full((56, 48), 9.); np.minimum.at(z, (((S[:, 1] - 1.1) / g).astype(int), ((S[:, 0] + .24) / g).astype(int)), S[:, 2]); on = z < 9; back = gaussian_filter(np.where(on, z, 0), 1.4) / np.maximum(gaussian_filter(on * 1., 1.4), 1e-6); last = np.array([np.nonzero(on[:, c])[0].max(initial=0) for c in range(48)])
    for c in range(48): back[last[c]:, c] = back[max(0, last[c] - 1), c] + np.arange(56 - last[c]) * g * .45
    back = gaussian_filter(back, .8); nape = gaussian_filter(1.105 + last * g, 2.)[21:27].mean()
    def at(x, y): r, c = np.clip((y - 1.1) / g - .5, 0, 54.99), np.clip((x + .24) / g - .5, 0, 46.99); i, j = r.astype(int), c.astype(int); u, v = r - i, c - j; return (back[i, j] * (1 - v) + back[i, j + 1] * v) * (1 - u) + (back[i + 1, j] * (1 - v) + back[i + 1, j + 1] * v) * u
    v, u = np.linspace(0, 1, 26)[:, None], np.linspace(1, -1, 29)[None]; a = np.abs(u); along = lambda t, q: np.interp(v, t, q); wide = gaussian_filter(along([0, .12, .3, .5, .7, .85, .95, 1], [.09, .106, .117, .112, .094, .07, .046, .016]), (1., 0), mode='nearest')
    x = u * wide + .006 * np.sin(v * 3 + 1) * (v > 0); y = nape + .012 - v * .236 + along([0, .15, .5, .85, 1], [-.014, .004, .034, .03, .008]) * a ** 2.2; q = np.stack([np.broadcast_to(u * 1.3, x.shape), np.broadcast_to(v * 2.2, x.shape), np.zeros(x.shape)], -1); sway = noise(q.reshape(-1, 3) + 5.1).reshape(x.shape)
    fold = np.sin(2 * np.pi * (v * 3.6 + .42 * sway + .1 * u)) * along([0, .1, .25, .8, 1], [0, .35, 1, .9, 0]) * .0062 * (.55 + .45 * a ** .7) * np.minimum(1, (1 - a) / .18); high = np.where(a > .999, -.003, np.maximum(0, 1 - a ** 2.6) ** .62 * (along([0, .06, .2, .5, .78, .9, .96, 1], [.006, .017, .022, .033, .037, .031, .02, 0]) + fold + .004 * sway))
    G = np.stack([x, y, at(x, y) - .004 - high * full], -1); rim = G[:1].copy(); k = (1 - a ** 6); rim[..., 0] *= 1 - .1 * k; rim[..., 1] -= .006 + .01 * k; rim[..., 2] += .004 + .018 * k; return np.concatenate([rim, G])
def patch(uv):
    """Where the robe's picture shows nothing but cloth, at its own size."""
    return np.stack([.655 + uv[:, 0] / 3.1, .15 - (1 - uv[:, 1] % 2) / 2.6], 1)
patch.scale = 1 / 2.6
def cowl(b, top, tone, worth=.8, alts=None):
    """The hood of a robe: it lies over the cape and goes wherever the cape goes. A child's is flatter, and a braid falls over it."""
    p, low = (sheetlike('hood', b, [top], g, nearby, 'cloth', tone, worth, .003, alts) for g in (thrown, lambda S: thrown(S, .3)))
    if '^' in p.alts: p.alts['^'] = low.alts['^']
    return p
def caped(p): c = CAPE(p); return over(p, [(p, ~c)], .006, c, lambda P: P * [.6, 0, 0] + [0, 1.4, -.005], .02)
def robe(out):
    b = body('lean'); alts = {'~': body('woman'), '^': body('child')}; pic_, nr = f('suits02', 'donitz_monk_robe'), f('suits02', 'donitz_monk_robe', 'normalmapTexture'); wool = lambda r: cloth(pic_, TINT, WOOL, nrm=nr, deep=1.25, bump=.45, k=1.7)
    top = caped(_robe(b, alts, wool, ROPE)); hood = cowl(b, top, open_(cloth(pic_, TINT, WOOL, deep=1.25, bump=.45, uv=patch)), .8, alts); boots = booted(b, alts); hd, fist = hands(b, SKIN('old_m.png'), alts, r=.02); loose(top, boots); tuck(boots, [top], 'gown', margin=.06, sunk=.03); boots.under = np.maximum(boots.under, covered(boots, [top], .07, near=.05, sunk=.04, some=True) * 8.); return b, [top, hood, boots, hd], alts, fist

def borders(b, p):
    """How far each spot of a monk's robe is from the hem, the cuffs or the edge of its cape, and how far round, in repeats of a pattern."""
    Q = b.stand.Q; a = unit(Q[I['handL']] - Q[I['lowerarmL']]); flip = lambda X: X * np.stack([np.sign(X[:, 0]) + (X[:, 0] == 0), np.ones(len(X)), np.ones(len(X))], 1); C = np.zeros((len(p.P), 2)); C[p.F.ravel()] = p.uv[p.T.ravel()]; sleeve = (C[:, 0] > .52) & (C[:, 1] > .366) & (C[:, 1] < .608); end = (flip(p.P[sleeve]) @ a).max(); low = p.P[:, 1] < .5; th = np.arctan2(p.P[low, 0], p.P[low, 2]); k = ((th + np.pi) / (2 * np.pi) * 48).astype(int) % 48; hem = np.full(48, 9.); np.minimum.at(hem, k, p.P[low, 1]); hem = gaussian_filter(np.where(hem > 8, hem[hem < 8].mean(), hem), .8, mode='wrap')
    def f(X, uv):
        u, v = uv[:, 0], uv[:, 1]; cape = (u > .522) & (v > .165) & (v < .358); arm = (u > .513) & (v > .36) & (v < .615); skirt = (u < .522) & (X[:, 1] < .5); t = (np.arctan2(X[:, 0], X[:, 2]) + np.pi) / (2 * np.pi) * 48 - .5
        d = np.where(cape, (.3535 - v) * 1.08, np.where(arm, end - flip(X) @ a, np.where(skirt, X[:, 1] - np.interp(t, np.arange(-1, 49), np.r_[hem[-1], hem, hem[0]]), 9.))); return d, np.where(cape, (u - .529) / .459 * 38, np.where(arm, (v - .363) / .247 * 9, (u - .006) / .514 * 40))
    return f
def knotwork(o, along, wide=.036):
    """A border worked in gold thread: a stem that winds between two lines with a berry in each bend, and a plain braid round the cuffs. Nothing in it is finer than the picture can hold."""
    d, turn = along()(o['X'], o['uv']); mm = d * 1e3; s = turn * 2 * np.pi; W = wide * 1e3; bend = np.abs(mm - 28 - 9 * np.sin(s)) / np.sqrt(1 + (9 * 2 * np.pi / W * np.cos(s)) ** 2); away = lambda at: ((turn - at + .5) % 1 - .5) * W; berry = np.minimum(np.hypot(away(.25), mm - 20.5), np.hypot(away(.75), mm - 35.5)); line = np.minimum(np.abs(mm - 9.5), np.abs(mm - 46.5)); on = lambda e, r: smooth(r + 1.5, r - 1.3, e); vine = np.maximum.reduce([on(line, 2.3), on(bend, 2.5), on(berry, 3.7)])
    cuff = np.abs(o['X'][:, 0]) > .42; q = (d - .006) / .021; k = np.where(cuff, smooth(-.06, .06, q) * smooth(1.06, .94, q), vine); braid = .58 + .42 * smooth(.08, .3, np.abs(q - .5)) * smooth(.52, .4, np.abs(q - .5)) + .24 * np.sin(s * 3 + q * 9); return k, np.array([.4, .27, .1]) * np.where(cuff, braid, .92 + .16 * np.sin(s * 5 + mm * .5) + .2 * noise(o['X'] * 500))[:, None]

def arcanist(out):
    b = body('lean2'); pic_, nr = f('suits02', 'donitz_monk_robe'), f('suits02', 'donitz_monk_robe', 'normalmapTexture')
    def rich(r):
        base = cloth(pic_, TINT, (.36, .36, .36), nrm=nr, deep=1.2, bump=.4, k=1.7, rough=.8, mud=.45)
        def g(o): t = base(o); k, gold = knotwork(o, r); t['c'] = mix(t['c'], gold, k); t['a'] = np.where(k > .5, OWN, t['a']); t['rough'] = np.where(k > .5, .42, t['rough']); return t
        return g
    once = lambda f: (lambda c: lambda: c.setdefault(0, f()) if 0 not in c else c[0])({}); top = _robe(b, {}, lambda r: rich(once(lambda: borders(b, b.robe))), strapping(mud=0), hem=.8); b.robe = caped(top); hood = cowl(b, top, open_(cloth(pic_, TINT, (.36, .36, .36), deep=1.2, bump=.4, rough=.8, mud=.45, uv=patch)), .85); boots = garment(b, 'shoes01:culturalibre_male_boots', 'leather', worth=.8, tone=hide((.085, .05, .032), rough=.55)); legs = trousers(b, {}, (.16, .15, .16), OWN); snip(legs, lambda P: .36 - P[:, 1])
    sash = over(girt(b, {}, .012), [(top, None)]); hd, fist = hands(b, SKIN('mid_m.png'), r=.0205); sleeve = shirt(b, {}, (.13, .125, .14), keep=lambda P: np.abs(P[:, 0]) > np.abs(top.P[:, 0]).max() - .045, worth=.6); tuck(legs, [boots], margin=.03, sunk=.012); tuck(legs, [top], 'gown'); tuck(boots, [top], 'gown', margin=.05, sunk=.024); tuck(sleeve, [top], margin=.05); return b, [top, hood, sash, legs, boots, sleeve, hd], {}, fist

def laced(o):
    """A woollen bodice: seams that shape it, and a cord that closes it over the shift."""
    X = o['X']; base = weave((.3, .3, .3), TINT, rough=.85, folds=.2, mud=.1, hem=o['q'].rim)(o); v, m = o['q'].folds(o); base['c'] = base['c'] * (1 + 1.3 * v)[:, None]; base['n'] = base['n'] + m; base['a'] = faded(base['c'], base['a'], v, o, .5); y = (X[:, 1] - 1.02) / .034; x = np.abs(X[:, 0]); on = (X[:, 2] > .05) & (X[:, 1] > 1.03) & (X[:, 1] < 1.335); tri = np.abs((y % 1) * 2 - 1); lace = on * (smooth(.0034, .0018, np.abs(x - .017 * tri)) + smooth(.0052, .003, np.hypot(x - .02, (np.round(y * 2) / 2 - y) * .034))); gap = on * smooth(.0165, .0145, x); base['c'] = mix(mix(base['c'], np.array(LINEN) * .8, gap), np.array([.08, .043, .023]), np.clip(lace, 0, 1)); base['a'] = np.where((gap > .5) | (lace > .5), OWN, base['a']); seam = np.minimum.reduce([np.abs(x - .068 - .02 * (X[:, 1] - 1.15)), np.abs(x - .125)]); base['c'] = base['c'] * (1 - .42 * smooth(.0022, .0008, seam))[:, None]; base['n'] = base['n'] - carved(o, lambda P: -.0016 * smooth(.006, .0, np.abs(np.abs(P[:, 0]) - .018)) * (P[:, 2] > .05)); return base
def bodice(P):
    """What a bodice covers: up to a square neck, round the arms, down to the waist."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; neck = np.maximum(x - .083 - .032 * smooth(1.45, 1.51, y), np.where(z > .0, 1.375, 1.46) - y); return np.minimum.reduce([y - 1.0, .158 + (1.5 - y) * .125 - x, neck])
def dress(out):
    b = body('woman'); alts = {'~': body('maid')}
    top = shirt(b, alts); bod = shirt(b, alts, TINT, keep=lambda P: np.abs(P[:, 0]) < .26, swell=.0065); snip(bod, bodice, .005); bod.rim = rim(bod); bod.folds = creased(b); bod.tone = laced; bod.name = 'bodice'
    skirt = garment(b, 'skirts01:toigo_long_full_skirt', alts=alts, skirt='full', worth=.8); skirt.rim = rim(skirt); skirt.tone = weave((.3, .3, .3), SECOND, folds=.7, hem=skirt.rim); ap = sheetlike('apron', b, [skirt], front(1.075, .34, lambda t: .135 + .06 * (1 - t), off=.007), hung('full'), 'cloth', None, .8, alts=alts); ap.tone = weave((.21, .172, .12), OWN, folds=.9, hem=ap.rim, mud=.9); tie = sheetlike('ring', b, [skirt, bod, ap], girdle(1.05, .03, .004), nearby, 'cloth', weave((.18, .148, .104), OWN, mud=.1), .8, alts=alts)
    shoes = garment(b, 'shoes01:toigo_ankle_boots_female', 'leather', alts=alts, worth=.7, tone=hide((.12, .066, .036), rough=.6)); hd, fist = hands(b, SKIN('mid_f.png'), alts); hose = stockings(b, alts); tuck(top, [bod, skirt], margin=.02); tuck(hose, [shoes], margin=.03, sunk=.012); hose.under = np.maximum(hose.under, 4.); skirt.under = np.maximum(skirt.under, covered(skirt, [ap], .06, near=.05, sunk=.03, some=True) * 8.); return b, [top, bod, skirt, ap, tie, hose, shoes, hd], alts, fist

def smith(out):
    b = body('strong'); alts = {'~': body('stout')}; down = along(b); flax = (.17, .142, .102)
    top = shirt(b, alts, flax, keep=lambda P: down(P) < 1.15); long_ = lambda P: P - np.stack([P[:, 0] * 0, .05 * smooth(1.17, 1.05, P[:, 1]) * (np.abs(P[:, 0]) < .26), P[:, 0] * 0], 1); top.P = long_(top.P); top.alts = {k: long_(v) for k, v in top.alts.items()}; snip(top, lambda P: (.86 - down(P)) * .258, .006); cuffs = [sheetlike('ring', b, [top], rolled(k), nearby, 'cloth', weave(flax, OWN, folds=.5, mud=.2), .9, .0055, alts=alts) for k in (1, -1)]; arm = np.maximum(HAND, FORE) > .03
    legs, boots = trousers(b, alts), booted(b, alts); A = top.P[top.F].mean(1); over(top, [(legs, None)], .004, (A[:, 1] < 1.1) & (np.abs(A[:, 0]) < .24)); ap = sheetlike('apron', b, [top, legs], front(1.335, .4, lambda t: .205 - .1 * smooth(.62, .86, t) + .015 * (1 - t) - .034 * np.exp(-((t - .67) / .06) ** 2), off=.012), hung('gown'), 'leather', None, 1., alts=alts); ap.tone = hide((.15, .08, .04), rough=.66, mud=.5, grain=1.3, stitch=ap.rim); tie = sheetlike('ring', b, [top, legs, ap], girdle(1.03, .036, .004), nearby, 'leather', strapping(), .8, alts=alts)
    str_ = [sheetlike('strap', b, [top], strap([(s * .092, 1.33, .15), (s * .105, 1.45, .1), (s * .1, 1.515, .0), (s * .06, 1.42, -.12), (-s * .06, 1.2, -.13), (-s * .11, .99, -.1)], .026), taut, 'leather', strapping(), .6, alts=alts) for s in (-1, 1)]; back = lambda P: np.stack([P[:, 0] * .8, np.minimum(P[:, 1], 1.4), np.zeros(len(P))], 1); over(str_[0], [(top, None)], .004, axis=back); over(str_[1], [(top, None), (str_[0], None)], .004, axis=back); hd, fist = hands(b, SKIN('mid_m.png'), alts, arm, 1.3); tuck(legs, [boots], margin=.03, sunk=.012); tuck(top, [legs, ap], margin=.045); top.under = np.maximum(top.under, covered(top, str_, .034, near=.02, sunk=.012, some=True) * 2.); tuck(legs, [ap], 'gown', margin=.05); tuck(hd, [top, *cuffs], margin=.03); return b, [top, *cuffs, legs, boots, ap, tie, *str_, hd], alts, fist

def coat(out):
    b = body('man'); alts = {'~': body('woman')}; K = 'mindfront_kimono'; collar = lambda uv: uv[:, 1] > .945; sash = lambda uv: (uv[:, 0] > .575) & (uv[:, 0] < .625) & ~collar(uv)
    lift = lambda P: np.stack([P[:, 0], np.where(P[:, 1] < 1., 1. - (1. - P[:, 1]) * .68, P[:, 1]), P[:, 2]], 1); c = garment(b, 'dress01:' + K, alts=alts, worth=1., swell=.004, kinds=lambda uv, P: np.where(collar(uv), 'fur', 'cloth'), keep=lambda P, uv: ~sash(uv)); near = np.zeros(len(c.P), bool); near[np.unique(c.F[collar(c.uv[c.T].mean(1))])] = True; puff = lambda P: lift(P + sheet.normals(P, c.F, sheet.welded(P)) * (near * .011)[:, None]); c.P = puff(c.P); c.alts = {k: puff(v) for k, v in c.alts.items()}; k = smooth(1.04, .93, c.P[:, 1])[:, None] * (c.W[:, 4:12].sum(1, keepdims=True) < .3); c.W = few(c.W * (1 - k) + LAW['gown'](c.P) * k, 4); c.law = 'gown'; c.rim = rim(c); c.tone = parted((collar, pelt((.1, .068, .044), (.19, .135, .09))), (None, cloth(f('dress01', K), TINT, WOOL, nrm=f('dress01', K, 'normalmapTexture'), deep=.6, k=2., bump=.2, folds=creased(b))))
    top = shirt(b, alts, keep=lambda P: (np.abs(P[:, 0]) < .2) & (P[:, 1] > 1.1) & ((P[:, 2] > 0) | (P[:, 1] > 1.5))); legs = trousers(b, alts); over(c, [(legs, None)], .004, c.P[c.F].mean(1)[:, 1] < .95); boots = garment(b, 'shoes01:culturalibre_male_boots', 'leather', alts=alts, worth=.8, tone=hide((.1, .055, .03), rough=.58)); g = sheetlike('ring', b, [c], girdle(1.035, .044, .003), nearby, 'leather', strapping(mud=.1), .9, alts=alts); clasp = sheetlike('clasp', b, [g], front(1.06, 1.01, lambda t: .03, off=.004, cols=5, rows=5), nearby, 'metal', BRASS, .8, alts=alts); hd, fist = hands(b, SKIN('mid_m.png'), alts); tuck(top, [c], margin=.05, sunk=.035); tuck(legs, [boots], margin=.03, sunk=.012); tuck(legs, [c], 'gown', margin=.05, sunk=.02); tuck(boots, [c], 'gown', margin=.06, sunk=.01); return b, [c, top, legs, boots, g, clasp, hd], alts, fist

GUARD, JUPITER = 'matcreator_mc-scifi-armor_guardian', 'matcreator_mc-scifi-armor_jupiter7'
def mailed(b, alts, quilt=(.12, .11, .1), below='cloth'):
    """The tunic as warriors wear it: rings on the breast and the sleeves, quilted arms under them, cloth below the belt."""
    ring = lambda uv: mail(uv) | (uv[:, 1] > .87) & (uv[:, 0] < .92) | (uv[:, 1] >= .537) & (uv[:, 0] < .855) & ~under(uv); return sark(b, alts=alts, skirt='legs', worth=1.05, kinds=lambda uv, P: np.where(buckle(uv), 'metal', np.where(belt(uv), 'leather', np.where(ring(uv) | (below == 'mail') & ~under(uv), 'mail', 'cloth'))), tone=parted((buckle, BRASS), (belt, strapping()), (ring, rings), (under, cloth(f('suits02', TUNIC), OWN, quilt, bump=.9, deep=.8)), (None, rings if below == 'mail' else cloth(even(f('suits02', TUNIC)), TINT, WOOL, bump=.6, deep=.9, drape=draped()))))
def flatten(p):
    """Hammers a breastplate into one plain curve."""
    P = p.P; m = (P[:, 2] > .02) & (P[:, 1] > 1.12) & (P[:, 1] < 1.52) & (np.abs(P[:, 0]) < .19); g = .01; key = np.round(P[m][:, :2] / g).astype(int); lo = key.min(0) - 3; h = np.full(key.max(0) - lo + 4, -1.); np.maximum.at(h, tuple((key - lo).T), P[m][:, 2]); on = h > -.5; H = gaussian_filter(np.where(on, h, 0), 1.6) / np.maximum(gaussian_filter(on * 1., 1.6), 1e-6); X = (np.indices(h.shape).transpose(1, 2, 0) + lo) * g; A = lambda x, y: np.stack([np.ones_like(x), x ** 2, y - 1.3, (y - 1.3) ** 2, x ** 2 * (y - 1.3), x ** 4], -1); q = np.linalg.lstsq(A(X[on][:, 0], X[on][:, 1]), H[on], rcond=None)[0]; k = key - lo; want = A(P[m][:, 0], P[m][:, 1]) @ q; w = smooth(1.14, 1.2, P[m][:, 1]) * smooth(1.51, 1.44, P[m][:, 1]) * smooth(.185, .14, np.abs(P[m][:, 0])) * smooth(.02, .05, P[m][:, 2]); P[m, 2] += (want - H[tuple(k.T)] + .004) * w; p.N = sheet.normals(P, p.F, p.weld)
def trunk(P):
    """What a sleeveless coat covers: round the neck, down to the armholes and as far as the thigh."""
    x, y = np.abs(P[:, 0]), P[:, 1]; return np.minimum(y - .8, np.where(y > 1.35, .172 + (1.5 - y) * .12 - x, 0.205 - x))
def soldier(out):
    b = body('man'); top = mailed(b, {}, below='mail'); u = top.uv[top.T].mean(1); top.keep(~belt(u) & ~buckle(u)); coat_ = sark(b, skirt='legs', worth=1.05, swell=.0085, keep=lambda P, uv: ~belt(uv) & ~buckle(uv) & ~under(uv)); snip(coat_, trunk, .005); coat_.name = 'coat'; coat_.rim = rim(coat_); coat_.tone = weave((.31, .31, .31), TINT, folds=.55, hem=coat_.rim, mud=.8, sag=(creased(b), draped(deep=.013)), trim=badge()); strap = over(girt(b, {}, .015), [(coat_, None)]); tuck(top, [coat_], 'legs', margin=.03); legs = trousers(b, {}, (.17, .15, .13), OWN); boots = booted(b, {}); arms = garment(b, 'suits02:' + GUARD, 'metal', worth=.95, swell=.006, keep=lambda P, uv: P[:, 1] > .9, tone=steel(f('suits02', GUARD), (.34, .33, .32), rust=.8)); hd, fist = gloves(b); tuck(legs, [boots], margin=.03, sunk=.012); tuck(legs, [top, coat_], 'legs'); tuck(top, [arms], margin=.05); return b, [top, coat_, strap, legs, boots, arms, hd], {}, fist
def guardian(out):
    b = body('knight'); top = mailed(b, {}); edged(top); legs = trousers(b, {}, (.11, .1, .1), OWN); s = lambda P: P + 0; gold = (.46, .3, .11)
    feet = garment(b, 'suits02:' + GUARD, 'metal', worth=.9, swell=.004, tone=steel(f('suits02', GUARD), trim=gold)); plate = garment(b, 'suits02:' + JUPITER, 'metal', worth=1., swell=.013, keep=lambda P, uv: (P[:, 1] > 1.04) & (np.abs(P[:, 0]) < .4) | (P[:, 1] > .38) & (P[:, 1] < .66), tone=steel(f('suits02', JUPITER), trim=gold, edge=.0075)); snip(plate, lambda P: np.maximum(np.minimum(P[:, 1] - 1.206, .36 - np.abs(P[:, 0])), np.minimum(P[:, 1] - .42, .62 - P[:, 1])), .009); tidy(plate, .012); flatten(plate); low = lame(b, [top], 1.168, 1.082, .006, .006, steel(None, trim=gold, edge=.0065)); mid = lame(b, [top, low], 1.236, 1.146, .004, .005, steel(None, trim=gold, edge=.0065)); y = plate.P[plate.F].mean(1)[:, 1]; over(plate, [(top, None), (mid, None)], .005, y > .9); over(plate, [(legs, None)], .004, y < .9, lambda P: np.stack([np.sign(P[:, 0]) * .1, P[:, 1], P[:, 2] * 0], 1)); plate.rim = rim(plate); hd, fist = gloves(b, None, (.085, .048, .028), .018); tuck(legs, [feet], margin=.03, sunk=.012); tuck(legs, [top], 'legs'); tuck(legs, [plate], margin=.03); tuck(top, [plate, mid, low], margin=.03); tuck(mid, [plate], margin=.03); tuck(low, [mid], margin=.03); tuck(top, [feet], margin=.05); return b, [top, plate, mid, low, legs, feet, hd], {}, fist
def berserker(out):
    b = body('brawn'); up = part('upperarm', 'clavicle')
    vest = sark(b, skirt='legs', worth=1.05, keep=lambda P, uv: ~under(uv) & ~((uv[:, 1] > .87) & (uv[:, 0] < .92)), kinds=lambda uv, P: np.where(buckle(uv), 'metal', 'leather'), tone=parted((buckle, IRON), (belt, strapping((.09, .046, .024))), (None, hide((.6, .53, .46), TINT, 1.1, .72, .9, stitch=True, folds=creased(b), drape=draped(deep=.017), gain=1.7))))
    edged(vest); legs = trousers(b, {}, (.24, .2, .16), OWN); boots = garment(b, 'shoes01:culturalibre_male_boots', 'leather', worth=.8, tone=hide((.11, .062, .036), rough=.62)); guards = garment(b, 'suits02:' + GUARD, 'leather', worth=.95, swell=.004, keep=lambda P, uv: P[:, 1] > .9, tone=hide((.12, .064, .032), rough=.55, grain=1.2)); wrap = garment(b, 'suits02:donitz_monk_robe', 'fur', worth=.7, swell=.016, keep=lambda P, uv: (uv[:, 0] > .515) & (uv[:, 1] < .355) & (P[:, 1] > 1.2), tone=pelt((.055, .036, .024), (.2, .13, .08)))
    hd, fist = hands(b, SKIN('mid_m.png'), None, np.maximum(np.maximum(HAND, FORE), up) > .25, 1.15, .0195); tuck(legs, [boots], margin=.03, sunk=.012); tuck(legs, [vest], 'legs'); tuck(vest, [wrap], margin=.05); tuck(hd, [guards], margin=.05); tuck(hd, [wrap], margin=.05); return b, [vest, wrap, legs, boots, guards, hd], {}, fist

OUTFITS = dict(tunic=tunic, robe=robe, arcanist=arcanist, dress=dress, smith=smith, coat=coat, soldier=soldier, guardian=guardian, berserker=berserker)
if __name__ == '__main__':
    # people.py OUT [outfits] [again]: with `again` the pictures of the last time stay, and only shapes and what moves them are told anew
    out, again = sys.argv[1], sys.argv[-1] == 'again'; un = lambda q: np.frombuffer(base64.b64decode(q['b']), np.uint8).reshape(SIZE, SIZE, 4)
    for n in (sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] != 'again' else OUTFITS):
        b, pieces, alts, fist = OUTFITS[n](out); old = json.load(open(os.path.join(out, n + '.json'))) if again else None; r, c = bake(n, b, pieces, SIZE, out, alts, fist=fist, painted=(un(old['relief']), un(old['color']), np.frombuffer(base64.b64decode(old['uv']['b']), np.float32)) if again else None)
        if not again: sheet.Image.fromarray(c[..., :3]).save(os.path.join(out, n + '-c.png')); sheet.Image.fromarray(r[..., :3]).save(os.path.join(out, n + '-r.png'))
        print(n, 'done', flush=True)
