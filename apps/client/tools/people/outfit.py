"""Dresses a body: garments fitted to it one over another, what they hide taken away, and the whole brought to the rest pose."""
import base64, json, os
import numpy as np
from scipy.spatial import cKDTree
import mh, sheet
from bind import BONES, I, REST, Stand, shares, smooth, three, trunk, unit

KIND = dict(cloth=0, leather=1, metal=2, fur=3, skin=4, wood=5, mail=6, glow=8, hair=9, tack=13)
NAMES, W53 = mh.weights()

class Body:
    """Somebody to try clothes on."""
    def __init__(s, slim=1., tall=1.8, **who): s.raw = mh.person(**who); s.stand = Stand(s.raw, tall, slim); s.w53 = W53

class Piece:
    """One layer of an outfit: where its points are with the body standing, what moves them, and what it is made of."""
    def __init__(s, name, P, F, T, uv, W, kind, tone, worth=1.): s.name, s.P, s.F, s.T, s.uv, s.W, s.tone, s.worth = name, P, F, T, uv, W, tone, worth; s.kind = np.broadcast_to(np.asarray(kind), (len(F),)).copy(); s.weld = sheet.welded(P); s.N = sheet.normals(P, F, s.weld); s.under = np.zeros(len(P)); s.fist = None; s.alts = {}
    def keep(s, mask):
        """Leaves only some triangles; the slopes stay as they were."""
        s.F, s.T, s.kind = s.F[mask], s.T[mask], s.kind[mask]; return s

def fold(P): """Points of the body told apart from left to right."""; return P

def _place(b, V, w53): W = three(shares(NAMES, w53, b.stand.core(V)[:, 1])); return b.stand.pose(V, W), W

def garment(b, spec, kind='cloth', tone=None, worth=1., swell=0., skirt=None, kinds=None, keep=None, shape=None, alts=None, free=None):
    """A garment of the packs, `pack:name`, on a body. `skirt`: the law by which it hangs below the belt; `alts`: other bodies it is cut for; `free`: how loose it lies over a limb, 0 to 1, told over its picture."""
    c = mh.clothes(*spec.split(':')); F, T = c.obj.tris(); w53 = c.carry(b.w53)
    if free: w53 = eased(w53, F, free(c.obj.uv[T].mean(1)))
    def on(q):
        V = q.stand.put(c.fit(q.raw)); V = shape(V, q) if shape else V; P, W = _place(q, V, w53)
        if swell: P = P + sheet.normals(P, F, sheet.welded(P)) * swell
        return P, W
    P, W = on(b); W = hang(P, W, skirt) if skirt else W; k = np.full(len(F), KIND[kind]); uvc = c.obj.uv[T].mean(1)
    if kinds: k = np.array([KIND[x] for x in kinds(uvc, P[F].mean(1))])
    p = Piece(c.name, P, F, T, c.obj.uv, W, k, tone, worth); p.cloth = c; p.law = skirt
    for n, q in (alts or {}).items(): p.alts[n] = on(q)[0]
    if keep is not None: p.keep(keep(P[F].mean(1), uvc))
    return p

def skin(b, sel, tone, worth=1., name='skin', alts=None, off=0.):
    """A stretch of the body itself."""
    B = mh.base(); F, T = B.tris(lambda i, f: B.g[i] == 'body' and all(sel[x] for x in f)); u, r = np.unique(F, return_inverse=True); P, W = _place(b, b.stand.v, b.w53); p = Piece(name, P[u], r.reshape(-1, 3), T, B.uv, W[u], KIND['skin'], tone, worth); p.ids = u
    for n, q in (alts or {}).items(): p.alts[n] = _place(q, q.stand.v, q.w53)[0][u]
    return p

def eased(W, F, free, rounds=160):
    """Cloth that lies loose turns little by little from what holds one side of it to what holds the other, with no crease in between."""
    from scipy.sparse import coo_matrix, diags
    i = F[:, [0, 1, 2]].ravel(); j = F[:, [1, 2, 0]].ravel(); n = len(W); A = coo_matrix((np.ones(2 * len(i)), (np.r_[i, j], np.r_[j, i])), (n, n)).tocsr(); A.data[:] = 1; A = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A; s = np.zeros(n); np.maximum.at(s, F.ravel(), np.repeat(np.asarray(free, float), 3)); m = np.nonzero(s)[0]; s = s[m, None] * .5; W = W.copy()
    for _ in range(rounds): W[m] += (A[m] @ W - W[m]) * s
    return W

part = lambda *n: W53[:, [i for i, x in enumerate(NAMES) if x.startswith(n)]].sum(1)
HAND, FORE, HEAD, NECK = part('hand', 'index', 'middle', 'ring', 'pinky', 'thumb'), part('lowerarm'), part('head'), part('neck')

# ---- how cloth hangs ------------------------------------------------------------------------------------
def _legs(P, part, drop, reach, shin, low, start=.62, one=0., most=3, l=None):
    x, y = P[:, 0], P[:, 1]; l = smooth(-part, part, x) if l is None else l; d = smooth(1.0, drop, y) * reach; w = smooth(1.06, .95, y); W = np.zeros((len(P), len(BONES))); W[:, 0], W[:, 1] = (1 - d) * w, (1 - d) * (1 - w)
    # what hangs at a side goes along with the shin of that side; before and behind, the cloth stays in one piece and only `one` of it follows
    for L, k in (('L', l), ('R', 1 - l)): s = smooth(low[0], low[1], y) * (one + (shin - one) * smooth(start, .97, k)); W[:, I['upperleg' + L]], W[:, I['lowerleg' + L]] = d * k * (1 - s), d * k * s
    return few(W, most)
def few(W, most=3):
    """No more than three bones to a point, with no jump between one point and the next. Only a skirt as long as the shins takes four: both thighs and both shins hold it at the knees."""
    W = np.maximum(0, W - np.sort(W, 1)[:, -most - 1:-most]); return W / np.maximum(W.sum(1, keepdims=True), 1e-9)
APART = dict(legs=.07, gown=.085, full=.17)
LAW = dict(legs=lambda P, l=None: _legs(P, .07, .72, 1., .5, (.52, .2), l=l), gown=lambda P, l=None: _legs(P, .1, .8, 1., 1., (.6, .42), one=1., most=4, l=l), full=lambda P, l=None: _legs(P, .17, .8, 1., 1., (.6, .42), one=1., most=4, l=l))
MOST = dict(legs=3, gown=4, full=4)
def hang(P, W, law):
    """Below the belt the cloth goes by its own law, not by that of the leg it happens to be near."""
    k = smooth(1.04, .93, P[:, 1])[:, None] * (W[:, 4:12].sum(1, keepdims=True) < .3); return few(W * (1 - k) + LAW[law](P) * k, MOST[law])

NEAR, HOLD = .03, 4
def flow(ps):
    """Shares a skirt, and what hangs over it, out between the legs along its own cloth and not straight across: with every stride its folds open instead of being dragged both ways at once."""
    from scipy.sparse import coo_matrix, diags
    from scipy.sparse.linalg import spsolve
    P, law = np.concatenate([p.P for p in ps]), ps[0].law; far = APART[law]; o = np.cumsum([0, *(len(p.P) for p in ps)]); weld = np.concatenate([p.weld + k for p, k in zip(ps, o)]); F = np.concatenate([p.weld[p.F] + k for p, k in zip(ps, o)]); F = F[(P[F][..., 1] < 1.06).all(1)]
    if not len(F): return
    u, r = np.unique(F, return_inverse=True); r = r.reshape(-1, 3); X, n = P[u], len(u); i, j, c = [], [], []
    for a in range(3):  # how much each edge holds on to the next, as in a sheet pulled tight
        x, y, z = r[:, a], r[:, (a + 1) % 3], r[:, (a + 2) % 3]; e, f = X[x] - X[z], X[y] - X[z]; w = np.clip((e * f).sum(1) / np.maximum(np.linalg.norm(np.cross(e, f), axis=1), 1e-9) / 2, .02, 5); i += [x, y]; j += [y, x]; c += [w, w]
    near = cKDTree(X).query_pairs(NEAR, output_type='ndarray'); x, y = near[(np.abs(X[near][..., 0]) < far).any(1)].T; d = np.linalg.norm(X[x] - X[y], axis=1); w = HOLD * ((1 - d / NEAR) ** 2 + 40 * np.exp(-(d / .005) ** 2)); i += [x, y]; j += [y, x]; c += [w, w]  # and the two sides of a fold go together, like an apron and the skirt behind it
    A = coo_matrix((np.concatenate(c), (np.concatenate(i), np.concatenate(j))), (n, n)).tocsr(); L = (diags(np.asarray(A.sum(1)).ravel() + 1e-4) - A).tocsr(); h0 = smooth(-far, far, X[:, 0]); held = np.abs(X[:, 0]) >= far; free = np.nonzero(~held)[0]; h = h0.copy()
    if len(free): h[free] = np.clip(spsolve(L[free][:, free].tocsc(), -(L[free][:, np.nonzero(held)[0]] @ h0[held]) + 1e-4 * h0[free]), 0, 1)
    at = np.full(len(P), -1); at[u] = np.arange(n); at = at[weld]; h = np.where(at >= 0, h[at], smooth(-far, far, P[:, 0]))
    for p, a in zip(ps, o): l = h[a:a + len(p.P)]; k = smooth(1.04, .93, p.P[:, 1])[:, None] * (p.W[:, 4:12].sum(1, keepdims=True) < .3); p.W = few(np.maximum(0, p.W + (LAW[law](p.P, l) - LAW[law](p.P)) * k), MOST[law]); p.most = MOST[law]

def covered(p, outers, reach=.07, near=.0085, sunk=0., some=False):
    """Which points of a layer have cloth over them, or stick out of it by less than `sunk`, on every body it is cut for, or on `some` of them."""
    every, any_ = np.ones(len(p.P), bool), np.zeros(len(p.P), bool)
    for k in (None, *p.alts):
        P, N = (p.alts[k], leaning(p, p.alts[k])) if k else (p.P, p.N); S = np.concatenate([sheet.points(q.alts.get(k, q.P), q.F, .007) for q in outers]); t = cKDTree(S); out = np.zeros(len(P), bool)
        for d in np.arange(.003 - sunk, reach, .006): i = np.nonzero((every | some) & ~out)[0]; out[i] = t.query(P[i] + N[i] * d, distance_upper_bound=near)[0] < near
        every &= out; any_ |= out
    return any_ if some else every
def leaning(p, A):
    """Which way the cloth faces on another body: as its own shape says, unless it was mended by hand on the first one or lies crumpled there."""
    n, raw = sheet.normals(A, p.F, p.weld), sheet.normals(p.P, p.F, p.weld); w = np.maximum(smooth(.995, .93, (raw * p.N).sum(1)), smooth(.75, .45, (n * p.N).sum(1)))[:, None]; m = n * (1 - w) + p.N * w; return m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
def tuck(p, outers, law=None, margin=.045, reach=.07, blend=.12, sunk=0.):
    """Takes away what nobody will see of a layer; what is left of it near a hem moves with the cloth over it and stays behind it."""
    c = covered(p, outers, reach, sunk=sunk); used = np.unique(p.F); open_ = used[~c[used]]
    if len(open_): d = cKDTree(p.P[open_]).query(p.P)[0]
    else: d = np.full(len(p.P), 9.)
    p.under = np.where(c, np.clip(d / .014, .3, 1), 0) * 9; deep = d > margin
    if law:
        k = (smooth(.0, blend, d) * c)[:, None] * (p.P[:, 1:2] < 1.02); p.W = few(p.W * (1 - k) + LAW[law](p.P) * k, MOST[law]); p.most = MOST[law]
    return p.keep(~deep[p.F].all(1))

def snip(p, f, turn=.006):
    """Cuts a garment along a line: what stays is where `f`, told over its points, is above zero. The edge is turned in, so that the cloth shows its thickness."""
    v = np.asarray(f(p.P), float); v = np.where(np.abs(v) < 1e-5, 1e-5, v); s = v[p.F] > 0; n = s.sum(1); out = [(p.F[n == 3], p.T[n == 3], p.kind[n == 3])]; m, mu = len(p.P), len(p.uv); E, U = {}, {}; rows = []
    def mid(i, j):
        k = (i, j) if i < j else (j, i)
        if k not in E: E[k] = m + len(E)
        return E[k]
    def midu(i, j, t):
        if (i, j) not in U: U[i, j] = (mu + len(U), t)
        return U[i, j][0]
    FF, TT, KK, edge = [], [], [], []
    for q in np.nonzero((n == 1) | (n == 2))[0]:
        w = s[q]; k = int(np.nonzero(w == (n[q] == 1))[0][0]); a, b, c = (int(p.F[q, (k + e) % 3]) for e in range(3)); ua, ub, uc = (int(p.T[q, (k + e) % 3]) for e in range(3)); tb, tc = v[a] / (v[a] - v[b]), v[a] / (v[a] - v[c]); ab, ac = mid(a, b), mid(a, c); qb, qc = midu(ua, ub, tb), midu(ua, uc, tc); kd = p.kind[q]
        if n[q] == 1: FF.append((a, ab, ac)); TT.append((ua, qb, qc)); KK.append(kd); edge.append((ab, ac, qb, qc, kd))
        else: FF += [(ab, b, c), (ab, c, ac)]; TT += [(qb, ub, uc), (qb, uc, qc)]; KK += [kd, kd]; edge.append((ac, ab, qc, qb, kd))
    if not FF: return p.keep(n == 3)
    ij = np.array(list(E)); t = (v[ij[:, 0]] / (v[ij[:, 0]] - v[ij[:, 1]]))[:, None]; cut = lambda A: A[ij[:, 0]] * (1 - t) + A[ij[:, 1]] * t; uij = np.array(list(U)); ut = np.array([x[1] for x in U.values()])[:, None]; N2 = unit(cut(p.N)); add = lambda A, N: np.concatenate([A, cut(A), cut(A) - N * turn]); k = len(ij)
    for (a, b, qa, qb, kd) in edge if turn else (): FF += [(a, a + k, b + k), (a, b + k, b)]; TT += [(qa, qa, qb), (qa, qb, qb)]; KK += [kd, kd]
    p.alts = {q: add(A, N2) for q, A in p.alts.items()}; p.P = add(p.P, N2); p.W = np.concatenate([p.W, three(cut(p.W)), three(cut(p.W))]); p.N = np.concatenate([p.N, N2, N2]); p.uv = np.concatenate([p.uv, p.uv[uij[:, 0]] * (1 - ut) + p.uv[uij[:, 1]] * ut]); p.under = np.zeros(len(p.P)); p.F = np.concatenate([p.F[n == 3], np.array(FF)]); p.T = np.concatenate([p.T[n == 3], np.array(TT)]); p.kind = np.concatenate([p.kind[n == 3], np.array(KK)]); p.weld = sheet.welded(p.P); return p

# ---- hands ----------------------------------------------------------------------------------------------
def fingers(b, curl, spread=0., thumb=(0, 0, 0)):
    """The hands of a body with every finger bent: `curl` in radians, knuckle to tip, for index, middle, ring and little one."""
    from bind import turn
    S = b.stand; J = S.J; V = S.v.copy(); P0 = V.copy(); names = {n: i for i, n in enumerate(NAMES)}
    for l, m in (('l', 1), ('r', -1)):
        wr = J[f'{l}-hand']; k = lambda f, j: J[f'{l}-finger-{f}-{j}']; ax = unit(k(2, 1) - k(5, 1)); fw = unit(k(3, 1) - wr); up = unit(np.cross(ax, fw)) * m; tot = np.zeros_like(V); ws = np.zeros(len(V))
        for f, n in ((2, 'index'), (3, 'middle'), (4, 'ring'), (5, 'pinky'), (1, 'thumb')):
            R, o = np.eye(3), np.zeros(3); a = curl[f - 2] if f > 1 else thumb
            for j in (1, 2, 3):
                p0 = k(f, j)
                if f > 1: d = unit(k(f, 2) - k(f, 1)); hinge = unit(np.cross(up, d)) * -1; Rj = turn(hinge, -a[j - 1])
                else: d = unit(k(1, 3) - k(1, 2)); hinge = unit(np.cross(unit(up * .35 + ax * .8), d)) * -1; Rj = turn(hinge, -a[j - 1]) if a[j - 1] else np.eye(3)
                o = o + R @ (p0 - Rj @ p0); R = R @ Rj; w = b.w53[:, names[f'{n}_0{j}_{l}']]; tot += w[:, None] * (P0 @ R.T + o); ws += w
        rest = b.w53[:, names[f'hand_{l}']]; h = (ws > 1e-4) & (np.abs(b.w53[:, [names[x] for x in names if x.endswith('_' + l)]].sum(1)) > .01); V[h] = tot[h] + P0[h] * (1 - ws[h])[:, None]
    return V

# where a haft runs through the closed hand: from the slot of the hand towards the fingers, and a little under it
GRIP = np.array([.04, -.0065, 0.])
# how far along the haft each finger lies once it is closed
SIDE = dict(index=.0235, middle=.0015, ring=-.0195, pinky=-.0385)
def grasp(b, r=.0175):
    """The hands of a body closed round a haft of radius `r`: each bone of each finger turns until it touches, and the thumb comes round from the other side."""
    from bind import turn
    from scipy.optimize import minimize
    S = b.stand; V = S.v.copy(); col = {n: i for i, n in enumerate(NAMES)}; T9 = np.linspace(0, 1, 9)[:, None]; off = lambda P, c: np.linalg.norm((P - c)[..., :2], axis=-1); rv = lambda v: turn(v, np.linalg.norm(v)) if np.linalg.norm(v) > 1e-9 else np.eye(3)
    for L, l, m in (('L', 'l', 1), ('R', 'r', -1)):
        D, src, rest, M = S.D[I['hand' + L]], S.J[f'{l}-hand'], S.rest[I['hand' + L]], np.array([m, 1., 1.]); to = lambda p: ((np.asarray(p) - src) @ D + rest) * M; back = lambda q: (q * M - rest) @ D.T + src
        c = (S.rest[I['slot' + L]]) * M + GRIP; P = to(S.v); sel = (HAND > .35) & (S.v[:, 0] * m > 0); K, W, rod = {}, {}, {}
        for f, n in enumerate(('thumb', 'index', 'middle', 'ring', 'pinky'), 1):
            K[n] = [to(S.J[f'{l}-finger-{f}-{j}']) for j in (1, 2, 3, 4)]; W[n] = np.stack([b.w53[:, col[f'{n}_0{j}_{l}']] for j in (1, 2, 3)], 1); rod[n] = []
            for j in range(3):  # each bone as a rounded rod: the middle of its flesh, and how thick it is
                q, a, e = P[(W[n][:, j] > .6) & sel], K[n][j], K[n][j + 1]; d, h = unit(e - a), np.linalg.norm(e - a); t = (q - a) @ d; x = (q - a - t[:, None] * d)[(t > .25 * h) & (t < .8 * h)]; mid = (x.max(0) + x.min(0)) / 2; mid = mid - d * (mid @ d); rod[n].append((a + mid, e + mid - (d * .004 if j == 2 else 0), float(np.median(np.linalg.norm(x - mid, axis=1)))))
        def chain(n, R3):
            R, o, out = np.eye(3), np.zeros(3), []
            for j in range(3): p0 = K[n][j]; o = o + R @ (p0 - R3[j] @ p0); R = R @ R3[j]; out.append((R, o))
            return out
        put = lambda n, R3: [(R @ a + o, R @ e + o, t) for (R, o), (a, e, t) in zip(chain(n, R3), rod[n])]
        def bent(n, a): d = K[n][1] - K[n][0]; q = np.hypot(d[0], d[1]); down = [0, 0, 1]; return [turn(down, -a[0]) @ turn([0, 1, 0], np.arctan2(d[2], q) - np.arctan2(SIDE[n] - K[n][0][2], q)), turn(down, -a[1]), turn(down, -a[2])]
        shut, held = {}, {}
        for n in SIDE:
            a = [0., 0., 0.]
            for j, top in enumerate((1.45, 1.6, 1.05)):
                for t in np.arange(0, top, .01):
                    a[j] = t; q = put(n, bent(n, a))[j]
                    if off(q[0] + (q[1] - q[0]) * np.linspace(.35, 1, 9)[:, None], c).min() < r + q[2] - .0006: break
            shut[n] = bent(n, a); held[n] = put(n, shut[n])
        rt = rod['thumb'][2][2]; goal = np.array([c[0] + .002, c[1] - r - rt - .0005, max(held['index'][2][0][2], held['index'][2][1][2]) + held['index'][2][2] + rt - .002]); d = unit(K['thumb'][3] - K['thumb'][1]); hinge = unit(np.cross(d, np.cross([0, 0, 1.], d))); pose = lambda x: [rv(x[:3]), turn(hinge, x[3]), turn(hinge, x[4])]; lim = lambda v, lo, hi: max(0, lo - v) ** 2 + max(0, v - hi) ** 2
        def cost(x):
            g = 0; Q = put('thumb', pose(x))
            for a, e, t in Q:
                p = a + (e - a) * T9; g += (np.minimum(0, off(p, c) - r - t + .0006) ** 2).sum() * 4e5
                for n in ('index', 'middle'):
                    for a2, e2, t2 in held[n]: g += min(0, np.linalg.norm(p[:, None] - (a2 + (e2 - a2) * T9)[None], axis=2).min() - t - t2 + .001) ** 2 * 6e5
            a, e, _ = Q[2]; return g + ((a + (e - a) * .55 - goal) ** 2).sum() * 4e4 + (1 - unit(e - a) @ unit(np.array([.9, -.02, -.42]))) * 1.2 + (x[:3] ** 2).sum() * .9 + (lim(x[3], -.15, .9) + lim(x[4], -.05, 1.1)) * 40 + (x[3] - .3) ** 2 * .15 + (x[4] - .45) ** 2 * .15
        best = min((minimize(cost, np.array(x0), method='Nelder-Mead', options=dict(maxiter=700, xatol=2e-3, fatol=2e-4)) for x0 in ([.48, -.07, .15, -.18, .31], [.1, .1, .1, .3, .4])), key=lambda q: q.fun); shut['thumb'] = pose(best.x); N = P.copy()
        for n in K: w = W[n]; s = w.sum(1); i = np.nonzero((s > .01) & sel)[0]; C = chain(n, shut[n]); N[i] = sum(w[i, j:j + 1] * (P[i] @ C[j][0].T + C[j][1]) for j in range(3)) + P[i] * np.maximum(0, 1 - s[i])[:, None]
        V[sel] = back(N)[sel]
    return V

# ---- out ------------------------------------------------------------------------------------------------
enc = lambda a, t: dict(t=t, b=base64.b64encode(np.ascontiguousarray(a).tobytes()).decode())
def quats(T, B, N):
    """A frame at each point as a quaternion."""
    m = np.stack([T, B, N], 2); w = np.sqrt(np.maximum(0, 1 + m[:, 0, 0] + m[:, 1, 1] + m[:, 2, 2])) / 2; x = np.sqrt(np.maximum(0, 1 + m[:, 0, 0] - m[:, 1, 1] - m[:, 2, 2])) / 2; y = np.sqrt(np.maximum(0, 1 - m[:, 0, 0] + m[:, 1, 1] - m[:, 2, 2])) / 2; z = np.sqrt(np.maximum(0, 1 - m[:, 0, 0] - m[:, 1, 1] + m[:, 2, 2])) / 2
    x, y, z = np.copysign(x, m[:, 2, 1] - m[:, 1, 2]), np.copysign(y, m[:, 0, 2] - m[:, 2, 0]), np.copysign(z, m[:, 1, 0] - m[:, 0, 1]); q = np.stack([x, y, z, w], 1); return q / np.linalg.norm(q, axis=1, keepdims=True)

def tangents(p, P=None, N=None):
    """Which way the sheet runs over each corner of each triangle, even within a patch."""
    P = p.P if P is None else P; N = p.N if N is None else N; A, U = P[p.F], p.at; a1, a2, u1, u2 = A[:, 1] - A[:, 0], A[:, 2] - A[:, 0], U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; d = u1[:, 0] * u2[:, 1] - u2[:, 0] * u1[:, 1]; d = np.where(np.abs(d) < 1e-9, 1e-9, d)[:, None]; T = (a1 * u2[:, 1:] - a2 * u1[:, 1:]) / d; key = p.weld[p.F] * (p.island.max() + 1) + p.island[:, None]; u, r = np.unique(key, return_inverse=True); r = r.reshape(-1, 3); G = np.zeros((len(u), 3)); ar = np.linalg.norm(np.cross(a1, a2), axis=1)[:, None]
    for k in range(3): np.add.at(G, r[:, k], unit(T) * ar)
    t = G[r]; n = N[p.F]; t = t - n * (t * n).sum(-1, keepdims=True); l = np.linalg.norm(t, axis=-1, keepdims=True); f = np.cross(n, [[[.3, .9, .2]]]); return np.where(l > 1e-9, t / np.maximum(l, 1e-9), unit(f))

def bake(name, b, pieces, size, out, alts=None, extra=(), fist=None, painted=None):
    """Lays out, paints and writes an outfit. `extra`: what else shades it; `alts`: the other bodies it was cut for; `painted`: its pictures, when only what moves it has changed."""
    pieces = [p for p in pieces if len(p.F)]; d = sheet.lay(pieces, size)
    for p in pieces:
        p.tan = tangents(p)
    for law in LAW:
        ps = [p for p in pieces if getattr(p, 'law', None) == law]
        if ps: flow(ps)
    solid = np.concatenate([sheet.points(q.P, q.F, .0065) for q in [*pieces, *extra]]); relief, color, used = (*painted[:2], 1) if painted else sheet.paint(pieces, size, solid); V = dict(pos=[], quat=[], uv=[], mat=[], under=[], bi=[], bw=[], m=[], fist=[], fq=[], piece=[]); idx = []; n0 = 0; sets = {k: dict(pos=[], quat=[]) for k in (alts or {})}
    for pi, p in enumerate(pieces):
        ok = p.scale > 0; F, T, at, tan, kind = p.F[ok], p.T[ok], p.at[ok], p.tan[ok], p.kind[ok]; key = (F.astype(np.int64) * (len(p.uv) + 1) + T) * 16 + kind[:, None]; u, first, r = np.unique(key.reshape(-1), return_index=True, return_inverse=True); r = r.reshape(-1); c, k = first // 3, first % 3; v = F[c, k]; P, N, W = p.P[v], p.N[v], p.W[v]; tg = tan[c, k]
        def rest(P, N, tg, st): q, n, t = st.back(P, W, (N, tg)); t = unit(t - n * (t * n).sum(1, keepdims=True)); return q, quats(t, np.cross(n, t), n)
        q, fr = rest(P, N, tg, b.stand); S = p.arm[v] if hasattr(p, 'arm') else W; o = np.argsort(-S, 1)[:, :4]; w = np.take_along_axis(S, o, 1); w[:, 3] *= getattr(p, 'most', 3) > 3; wb = np.round(w / w.sum(1, keepdims=True) * 255).astype(int); wb[:, 0] += 255 - wb.sum(1)
        V['pos'].append(q); V['quat'].append(fr); V['uv'].append(at[c, k] / size); V['mat'].append(kind[c]); lit = relief[tuple(np.clip((at[c, k] * .85 + at[c].mean(1) * .15).astype(int), 0, np.array(relief.shape[1::-1]) - 1).T[::-1])][:, 2] / 255; V['under'].append(np.round(np.maximum(p.under[v], np.where(kind[c] == KIND['cloth'], 3 * smooth(.2, .08, lit), 0))));  # the lining of a garment, where hardly any light comes, stays behind its cloth
        V['bi'].append(np.where(wb > 0, o, 0)); V['bw'].append(wb); V['m'].append(size / np.maximum(p.scale[ok][c], 1)); V['piece'].append(np.full(len(v), pi))
        if fist and p.name in fist: P2 = fist[p.name][v]; N2 = sheet.normals(fist[p.name], p.F, p.weld)[v]; tg2 = tangents(p, fist[p.name], sheet.normals(fist[p.name], p.F, p.weld))[ok][c, k]; q2, f2 = rest(P2, N2, tg2, b.stand); V['fist'].append(q2 - q); V['fq'].append(f2)
        else: V['fist'].append(np.zeros((len(v), 3))); V['fq'].append(fr)
        for kk, body in (alts or {}).items():
            A = p.alts.get(kk, p.P); Na = leaning(p, A); qa, fa = rest(A[v], Na[v], tangents(p, A, Na)[ok][c, k], body.stand); sets[kk]['pos'].append(qa); sets[kk]['quat'].append(fa)
        idx.append(r + n0); n0 += len(v)
    V = {k: np.concatenate(v) for k, v in V.items()}; idx = np.concatenate(idx)
    if painted and not np.array_equal(painted[2], V['uv'].astype(np.float32).ravel()): raise SystemExit(f'{name}: its pieces have another place in the picture now; paint it again')
    i8 = lambda q: np.round(np.clip(q, -1, 1) * 127).astype(np.int8)
    o = dict(n=n0, idx=enc(idx.astype(np.uint32), 'Uint32Array'), pos=enc(V['pos'].astype(np.float32), 'Float32Array'), quat=enc(i8(V['quat']), 'Int8Array'), uv=enc(V['uv'].astype(np.float32), 'Float32Array'), mat=enc((V['mat'] + V['under'].astype(int) * 16).astype(np.uint8), 'Uint8Array'), m=enc(np.round(np.clip(V['m'] * 32, 1, 255)).astype(np.uint8), 'Uint8Array'), bi=enc(V['bi'].astype(np.uint8), 'Uint8Array'), bw=enc(V['bw'].astype(np.uint8), 'Uint8Array'), piece=enc(V['piece'].astype(np.uint8), 'Uint8Array'), size=size, relief=enc(relief, 'Uint8Array'), color=enc(color, 'Uint8Array'))
    if fist: o['fist'] = enc(V['fist'].astype(np.float32), 'Float32Array'); o['fq'] = enc(i8(V['fq']), 'Int8Array')
    o['alts'] = {k: dict(pos=enc(np.concatenate(v['pos']).astype(np.float32), 'Float32Array'), quat=enc(i8(np.concatenate(v['quat'])), 'Int8Array')) for k, v in sets.items()}
    os.makedirs(out, exist_ok=True); json.dump(o, open(os.path.join(out, name + '.json'), 'w')); print(f'{name}: {n0} points, {len(idx) // 3} triangles, {d:.0f} dots to the metre, {used * 100:.0f}% used'); return relief, color
