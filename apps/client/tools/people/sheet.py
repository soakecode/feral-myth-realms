"""One square picture for a whole outfit: every patch of every garment finds its place in it, and brings along its colour, its relief,
how much light reaches it and how matt it is."""
import os
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, maximum_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from bind import smooth, unit
Image.MAX_IMAGE_PIXELS = None

_pics = {}
def picture(file, shrink=1.):
    """A picture in light (not in screen values), as small as it will be seen."""
    if file is None: return None
    step = max(0, int(np.floor(np.log2(max(shrink, 1)) * 2))); key = file, step
    if key not in _pics:
        im = Image.open(file); im = im.convert('RGBA' if 'A' in im.mode or im.mode == 'P' else 'RGB'); f = 2 ** (step / 2)
        if step: im = im.resize((max(4, round(im.width / f)), max(4, round(im.height / f))), Image.BOX if f > 3 else Image.LANCZOS)
        _pics.clear() if len(_pics) > 5 else None; _pics[key] = np.asarray(im)
    return _pics[key]
def light(c): c = np.asarray(c, np.float32); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def sample(a, uv):
    """Reads an image between its dots; it repeats past its edges."""
    h, w = a.shape[:2]; x, y = uv[:, 0] * w - .5, (1 - uv[:, 1]) * h - .5; i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = (x - i)[:, None], (y - j)[:, None]; g = lambda p, q: a[q % h, p % w].astype(np.float32)
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v

def normals(P, F, weld=None):
    """Smooth normals; points in the same place count as one."""
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P); w = np.arange(len(P)) if weld is None else weld
    for k in range(3):
        a, b = P[F[:, (k + 1) % 3]] - P[F[:, k]], P[F[:, (k + 2) % 3]] - P[F[:, k]]; ang = np.arccos(np.clip((unit(a) * unit(b)).sum(1), -1, 1)); np.add.at(N, w[F[:, k]], unit(n) * ang[:, None])
    return unit(N[w])
def welded(P, eps=1e-5):
    _, i = np.unique(np.round(P / eps).astype(np.int64), axis=0, return_inverse=True); i = i.reshape(-1); first = np.full(i.max() + 1, len(P)); np.minimum.at(first, i, np.arange(len(P))); return first[i]

def patches(T, n):
    """Which patch of the picture each triangle belongs to."""
    a = np.concatenate([T[:, 0], T[:, 1]]); b = np.concatenate([T[:, 1], T[:, 2]]); _, l = connected_components(coo_matrix((np.ones(len(a)), (a, b)), shape=(n, n)), directed=False); u, r = np.unique(l[T[:, 0]], return_inverse=True); return r.reshape(-1), len(u)

GRID = 4
sides = lambda size: size if isinstance(size, tuple) else (size, size)
def _fits(masks, size):
    """Lays masks out from the biggest to the smallest, each as high up as it goes; None when they do not all fit."""
    nx, ny = (q // GRID for q in sides(size)); full = np.zeros((ny, nx), bool); out = {}
    for k, alts in masks:
        best = None; fa = np.fft.rfft2(full.astype(np.float32), (2 * ny, 2 * nx))
        for r, m in alts:
            h, w = m.shape
            if h > ny or w > nx: continue
            c = np.fft.irfft2(fa * np.fft.rfft2(m[::-1, ::-1].astype(np.float32), (2 * ny, 2 * nx)), (2 * ny, 2 * nx))[h - 1:ny, w - 1:nx]; ok = np.argwhere(c < .5)
            if len(ok):
                s = (ok[:, 0] + h) * 1.0 + (ok[:, 1] + w) * .35; i = int(s.argmin())
                if best is None or s[i] < best[0]: best = s[i], r, m, ok[i]
        if best is None: return None
        _, r, m, (y, x) = best; full[y:y + m.shape[0], x:x + m.shape[1]] |= m; out[k] = r, x * GRID, y * GRID
    return out

def evened(X, A, w):
    """A patch that its maker squeezed one way, back to the proportions it has on the body, with the same area."""
    u1, u2, e1, e2 = X[:, 1] - X[:, 0], X[:, 2] - X[:, 0], A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]; d = u1[:, 0] * u2[:, 1] - u2[:, 0] * u1[:, 1]; ok = np.abs(d) > np.abs(d).max() * 1e-5
    if ok.sum() < 1: return X
    u1, u2, e1, e2, w = u1[ok], u2[ok], e1[ok], e2[ok], w[ok] + 1e-12; d = d[ok][:, None]; U, V = (e1 * u2[:, 1:] - e2 * u1[:, 1:]) / d, (e2 * u1[:, :1] - e1 * u2[:, :1]) / d; a, b, c = (U * U).sum(1), (U * V).sum(1), (V * V).sum(1); k = 1 / (a + c); G = np.array([[np.average(a * k, weights=w), np.average(b * k, weights=w)], [np.average(b * k, weights=w), np.average(c * k, weights=w)]]); l, R = np.linalg.eigh(G); l = np.sqrt(np.maximum(l, l.max() / 64))
    return X @ (R * (l / np.sqrt(l.prod()))) @ R.T if l.max() / l.min() > 1.3 else X

def lay(pieces, size):
    """Finds the finest scale at which all patches fit. Gives each triangle of each piece its corners in the sheet, in dots."""
    todo = []
    for p, q in enumerate(pieces):
        l, n = patches(q.T, len(q.uv)); q.island = l; A = q.P[q.F]; a3 = np.linalg.norm(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]), axis=1) / 2; U = q.uv[q.T]; su = ((U[:, 1, 0] - U[:, 0, 0]) * (U[:, 2, 1] - U[:, 0, 1]) - (U[:, 2, 0] - U[:, 0, 0]) * (U[:, 1, 1] - U[:, 0, 1])) / 2; q.at = np.zeros((len(q.F), 3, 2)); q.scale = np.zeros(len(q.F))
        for i in range(n):
            f = l == i; au, area = abs(su[f]).sum(), a3[f].sum()
            if au < 1e-9 or area < 1e-9: continue
            X = U[f].copy()
            if su[f].sum() < 0: X[..., 0] *= -1
            X = evened(X, A[f], a3[f])
            s = np.sqrt(area / au) * (q.worth if not callable(q.worth) else q.worth(A[f].reshape(-1, 3).mean(0))); X = (X - X.reshape(-1, 2).min(0)) * s; todo.append((p, i, f, X, s, area))
    def masks(d):
        out = []
        for k, (p, i, f, X, s, a) in enumerate(todo):
            alts = []
            for r in (0, 1):
                Y = X * d if not r else np.stack([X[..., 1].max() - X[..., 1], X[..., 0]], -1) * d; w, h = np.ceil(Y.reshape(-1, 2).max(0) + 1).astype(int); im = Image.new('1', (int(w + 2), int(h + 2))); dr = ImageDraw.Draw(im)
                for t in Y: dr.polygon([tuple(c) for c in t], fill=1, outline=1)
                m = np.asarray(im); gh, gw = -(-m.shape[0] // GRID), -(-m.shape[1] // GRID); m = np.pad(m, ((0, gh * GRID - m.shape[0]), (0, gw * GRID - m.shape[1]))).reshape(gh, GRID, gw, GRID).any((1, 3)); m = maximum_filter(np.pad(m, ((0, 1), (0, 1))), footprint=[[1, 1, 0], [1, 1, 0], [0, 0, 0]]) if m.size else m; alts.append((r, m))
            out.append((k, alts))
        return sorted(out, key=lambda q: -q[1][0][1].sum())
    total = sum((np.abs(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0])).sum() / 2) for _, _, _, X, _, _ in todo); hi = np.sqrt(np.prod(sides(size)) / total); lo = hi * .4; got = None
    for _ in range(7):
        d = np.sqrt(lo * hi); r = _fits(masks(d), size)
        if r: lo, got = d, (d, r)
        else: hi = d
    d, r = got if got else (lo, _fits(masks(lo), size))
    for k, (p, i, f, X, s, a) in enumerate(todo):
        t, x, y = r[k]; Y = X * d if not t else np.stack([X[..., 1].max() - X[..., 1], X[..., 0]], -1) * d; pieces[p].at[f] = Y + [x + 1.5, y + 1.5]; pieces[p].scale[f] = d * (pieces[p].worth if not callable(pieces[p].worth) else pieces[p].worth(pieces[p].P[pieces[p].F[f]].reshape(-1, 3).mean(0)))
    return d

def points(P, F, step=.006):
    """Spots spread evenly over a surface."""
    A = P[F]; a = np.linalg.norm(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]), axis=1) / 2; n = np.maximum(1, np.ceil(a / step ** 2 * 1.3).astype(int)); i = np.repeat(np.arange(len(F)), n); g = np.random.default_rng(3); u, v = g.random(len(i)), g.random(len(i)); s = u + v > 1; u[s], v[s] = 1 - u[s], 1 - v[s]
    return A[i, 0] + (A[i, 1] - A[i, 0]) * u[:, None] + (A[i, 2] - A[i, 0]) * v[:, None]

def shade(X, N, solid, rays=80, px=.0075, bias=.012):
    """How much of the sky each spot sees past everything in `solid`; with no `N`, whichever way it looks."""
    k = np.arange(rays) + .5; ph = np.arccos(1 - 2 * k / rays); th = np.pi * (1 + 5 ** .5) * k; D = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1); seen, all_ = np.zeros(len(X)), np.zeros(len(X))
    for d in D:
        w = (np.maximum(0, N @ d) if N is not None else np.ones(len(X))) * (.55 + .45 * max(-.4, d[1])); a = unit(np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0])); b = np.cross(d, a); S = np.stack([solid @ a, solid @ b], 1) / px; lo = S.min(0) - 3; q = np.floor(S - lo).astype(int); w0, h0 = q.max(0) + 4; z = np.full(w0 * h0, -9., np.float32); dep = (solid @ d).astype(np.float32); o = np.argsort(dep); z[(q[:, 1] * w0 + q[:, 0])[o]] = dep[o]
        z = maximum_filter(z.reshape(h0, w0), 2); Y = np.floor(np.stack([X @ a, X @ b], 1) / px - lo).astype(int); ok = (Y[:, 0] >= 0) & (Y[:, 1] >= 0) & (Y[:, 0] < w0) & (Y[:, 1] < h0); hid = np.zeros(len(X)); t = z[Y[ok, 1], Y[ok, 0]] - (X[ok] @ d); hid[ok] = smooth(bias, bias * 2.2, t); seen += w * (1 - hid); all_ += w
    return seen / np.maximum(all_, 1e-6)

_rng = np.random.default_rng(11); _lat = _rng.random((64, 64, 64)).astype(np.float32)
def noise(p):
    """Smooth noise between -1 and 1 at places in space."""
    i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r = r + _lat[(i[:, 0] + a) & 63, (i[:, 1] + b) & 63, (i[:, 2] + c) & 63] * np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) * np.abs(1 - c - f[:, 2])
    return r * 2 - 1
fbm = lambda p, n=4: sum(noise(p * 2 ** k + 7.3 * k) * .5 ** k for k in range(n)) / 1.6

def beside(C, p):
    """A dot whose middle lies just outside its triangle takes the nearest place on the rim: its weights for the three corners."""
    best = np.full(len(p), np.inf); w = np.zeros((len(p), 3)); r = np.arange(len(p))
    for k in range(3):
        a, e = C[:, k], C[:, (k + 1) % 3] - C[:, k]; t = np.clip(((p - a) * e).sum(1) / np.maximum((e * e).sum(1), 1e-12), 0, 1); d = ((a + e * t[:, None] - p) ** 2).sum(1); m = d < best; best[m] = d[m]; w[m] = 0; w[r[m], k] = 1 - t[m]; w[r[m], (k + 1) % 3] = t[m]
    return w
def paint(pieces, size, solid, low=0.):
    """Fills the pictures of an outfit whose patches are already laid out. Every piece says in `tone` what it is made of."""
    wide, tall = sides(size); ids = Image.new('I', (wide, tall), 0); dr = ImageDraw.Draw(ids); base = 1; first = []
    for q in pieces:
        first.append(base)
        for i, t in enumerate(q.at):
            if q.scale[i]: dr.polygon([tuple(c - .5) for c in t], fill=base + i, outline=base + i)
        base += len(q.F)
    ids = np.asarray(ids).astype(np.int64); have = ids > 0
    # what lies just off a patch takes after its edge
    if have.any():
        t = cKDTree(np.argwhere(have)); miss = np.argwhere(~have); dist, near = t.query(miss, distance_upper_bound=7); ok = np.isfinite(dist); src = np.argwhere(have)[near[ok]]; ids = ids.copy(); ids[miss[ok, 0], miss[ok, 1]] = ids[src[:, 0], src[:, 1]]; lean = np.zeros((tall, wide, 2)); lean[miss[ok, 0], miss[ok, 1]] = src[:, ::-1] - miss[ok][:, ::-1]
    relief, color = np.zeros((tall, wide, 4), np.float32), np.zeros((tall, wide, 4), np.float32); relief[:] = [.5, .5, 1, .85]; color[:] = [.5, .5, .5, .65]
    for q, b in zip(pieces, first):
        y, x = np.nonzero((ids >= b) & (ids < b + len(q.F)))
        if not len(x): continue
        f = ids[y, x] - b; C = q.at[f]; p = np.stack([x + .5, y + .5], 1) + lean[y, x]; e1, e2, d = C[:, 1] - C[:, 0], C[:, 2] - C[:, 0], p - C[:, 0]; det = e1[:, 0] * e2[:, 1] - e2[:, 0] * e1[:, 1]; det = np.where(np.abs(det) < 1e-9, 1e-9, det); u = (d[:, 0] * e2[:, 1] - e2[:, 0] * d[:, 1]) / det; v = (e1[:, 0] * d[:, 1] - d[:, 0] * e1[:, 1]) / det
        w = np.stack([1 - u - v, u, v], 1); off = (w < 0).any(1); w[off] = beside(C[off], p[off]); mixw = lambda A: np.einsum('nk,nkj->nj', w, A); F, T = q.F[f], q.T[f]; X, N, uv = mixw(q.P[F]), unit(mixw(q.N[F])), mixw(q.uv[T])
        # the way the picture of the garment runs over it
        A, U = q.P[q.F], q.uv[q.T]; a1, a2, u1, u2 = A[:, 1] - A[:, 0], A[:, 2] - A[:, 0], U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; dt = u1[:, 0] * u2[:, 1] - u2[:, 0] * u1[:, 1]; dt = np.where(np.abs(dt) < 1e-12, 1e-12, dt)[:, None]; TT, BB = (a1 * u2[:, 1:] - a2 * u1[:, 1:]) / dt, (a2 * u1[:, :1] - a1 * u2[:, :1]) / dt
        gt = np.zeros_like(q.P); gb = np.zeros_like(q.P)
        for k in range(3): np.add.at(gt, q.weld[q.F[:, k]], unit(TT)); np.add.at(gb, q.weld[q.F[:, k]], unit(BB))
        Ts = unit(TT[f]) * .35 + unit(mixw(gt[q.weld[F]])) * .65; Ts = unit(Ts - N * (Ts * N).sum(1, keepdims=True)); Bs = unit(BB[f]) * .35 + unit(mixw(gb[q.weld[F]])) * .65; Bs = unit(Bs - N * (Bs * N).sum(1, keepdims=True)); ext = np.sqrt(np.abs(dt[f, 0])) / np.maximum(np.sqrt(np.abs(det)), 1e-6)
        t = q.tone(dict(X=X, N=N, uv=uv, Ts=Ts, Bs=Bs, f=f, px=float(np.median(ext)), q=q, low=low, on=lambda v: (w * v[F]).sum(1)))
        n = unit(N + t['n']) if 'n' in t else N; some = (x % 2 == 0) & (y % 2 == 0) if len(x) > 4000 else np.ones(len(x), bool); g, h = np.zeros((tall, wide)), np.zeros((tall, wide)); g[y[some], x[some]] = shade((X + N * .003)[some], (n * .35 + N * .65)[some], solid); h[y[some], x[some]] = 1; g, h = gaussian_filter(g, .9), gaussian_filter(h, .9); ao = np.clip((g[y, x] / np.maximum(h[y, x], 1e-6)) ** (1.15 * t.get('soft', 1)) * 1.06, t.get('least', .06), 1) * t.get('ao', 1); Tf, Nf = mixw(q.tan[f]), N; Tf = unit(Tf - Nf * (Tf * Nf).sum(1, keepdims=True)); Bf = np.cross(Nf, Tf)
        relief[y, x] = np.stack([(n * Tf).sum(1) * .5 + .5, (n * Bf).sum(1) * .5 + .5, ao, np.broadcast_to(t['rough'], ao.shape)], 1); color[y, x, :3] = np.sqrt(np.clip(t['c'] , 0, 1)); color[y, x, 3] = t['a']
    b8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8); return b8(relief), b8(color), float(have.mean())

def bumps(o, file, k=1., green=1.):
    """The relief of a normal map as a lean of the surface."""
    a = picture(file, o['px'] * Image.open(file).width); m = sample(a, o['uv'])[:, :3] / 127.5 - 1; return (o['Ts'] * m[:, :1] + o['Bs'] * m[:, 1:2] * green) * k
def ridges(o, h, a, k):
    """Relief guessed from how light a picture is: `h(uv)` read a dot to each side."""
    e = o['px'] * 1.5; du = h(o['uv'] + [e, 0]) - h(o['uv'] - [e, 0]); dv = h(o['uv'] + [0, e]) - h(o['uv'] - [0, e]); return -(o['Ts'] * du[:, None] + o['Bs'] * dv[:, None]) * k
