"""The left arm of each hero as its owner sees it, a palm away from the eyes: the same clothes as the body, over a hand with twice the
points and a bone in every joint of its fingers. The right one is its mirror image. viewarm.py OUT [names]"""
import base64, json, os, sys
from types import SimpleNamespace
import numpy as np
from scipy.sparse import coo_matrix, diags
import mh, sheet, outfit
from bind import I, smooth, three, unit
from outfit import KIND, NAMES, W53, Piece, bake, enc
from people import BRASS, IRON, LEATHER, OUTFITS, OWN, SIZE, SKIN, carved, flesh, hide, mix, noise, steel

ARM = ['t0', 't1', 't2', '', 'upperarm', 'lowerarm', 'hand', 'slot', '', '', '', '', 'l0', 'l1', 'l2', 'r0', 'r1', 'r2', 'm0', 'm1', 'm2', 'i0', 'i1', 'i2']
FINGER = dict(l='pinky', r='ring', m='middle', i='index', t='thumb'); NUM = dict(l=5, r=4, m=3, i=2, t=1); N_ = {n: i for i, n in enumerate(NAMES)}

def refine(F, T, n, nt):
    """One step finer, rounding as it goes: from the old points to the new ones, and the same for the picture."""
    m = len(F); E = np.stack([F, np.roll(F, -1, 1)], 2).reshape(-1, 2); u, inv, cnt = np.unique(np.sort(E, 1), axis=0, return_inverse=True, return_counts=True); inv = inv.reshape(-1); e = len(u); fa = np.repeat(np.arange(m), 4)
    Q = coo_matrix((np.full(m * 4, .25), (fa, F.ravel())), (m, n)).tocsr(); M = coo_matrix((np.full(e * 2, .5), (np.repeat(np.arange(e), 2), u.ravel())), (e, n)).tocsr(); near = coo_matrix((1 / cnt[inv], (inv, fa)), (e, m)).tocsr() @ Q; inner = (cnt == 2) * 1.; Ed = diags(1 - inner * .5) @ M + diags(inner * .5) @ near
    k = np.bincount(F.ravel(), minlength=n).astype(float); val = np.maximum(k, 1); rim = np.zeros(n, bool); rim[u[cnt == 1].ravel()] = True; at = coo_matrix((np.ones(m * 4), (F.ravel(), fa)), (n, m)).tocsr(); Eu = u.ravel(), np.repeat(np.arange(e), 2); ev = np.bincount(Eu[0], minlength=n).astype(float); R = diags(1 / np.maximum(ev, 1)) @ coo_matrix((np.ones(e * 2), Eu), (n, e)).tocsr() @ M; same = diags(np.ones(n)).tocsr()
    V = diags((~rim) / val) @ (diags(1 / val) @ at @ Q + 2 * R + diags(val - 3) @ same); b = cnt == 1; bu = u[b]; nb = coo_matrix((np.full(len(bu) * 2, .125), (bu.ravel(), bu[:, ::-1].ravel())), (n, n)).tocsr(); V = V + diags(rim * 1.) @ (.75 * same + nb); from scipy.sparse import vstack
    S = vstack([V, Q, Ed]).tocsr(); f = n + np.arange(m); ed = n + m + inv.reshape(m, 4); prev = np.roll(ed, 1, 1); F2 = np.stack([np.stack([F[:, i], ed[:, i], f, prev[:, i]], 1) for i in range(4)], 1).reshape(-1, 4)
    Et = np.stack([T, np.roll(T, -1, 1)], 2).reshape(-1, 2); ut, it = np.unique(np.sort(Et, 1), axis=0, return_inverse=True); it = it.reshape(m, 4); U = vstack([diags(np.ones(nt)), coo_matrix((np.full(m * 4, .25), (fa, T.ravel())), (m, nt)), coo_matrix((np.full(len(ut) * 2, .5), (np.repeat(np.arange(len(ut)), 2), ut.ravel())), (len(ut), nt))]).tocsr(); ft = nt + np.arange(m); et = nt + m + it; pt = np.roll(et, 1, 1); T2 = np.stack([np.stack([T[:, i], et[:, i], ft, pt[:, i]], 1) for i in range(4)], 1).reshape(-1, 4); return S, F2, U, T2

def arm_shares(w):
    """The bones of an arm seen up close, out of those of a whole body."""
    A = np.zeros((len(w), 24)); up = [i for n, i in N_.items() if n.endswith('_l') and n.startswith(('upperarm', 'clavicle'))]; A[:, 4] = w[:, up].sum(1); A[:, 5] = w[:, [i for n, i in N_.items() if n.endswith('_l') and n.startswith('lowerarm')]].sum(1); A[:, 6] = w[:, N_['hand_l']]
    for k, n in FINGER.items():
        for j in range(3): A[:, ARM.index(f'{k}{j}')] = w[:, N_[f'{n}_0{j + 1}_l']]
    A[:, 4] += np.maximum(0, 1 - A.sum(1)) * (A.sum(1) < .999); return three(A)

class Limb:
    """The left arm of a body, finer than the body itself."""
    def __init__(s, b):
        B = mh.base(); s.b = b; left = W53[:, [i for n, i in N_.items() if n.endswith('_l') and n.startswith(('hand', 'lowerarm', *FINGER.values()))]].sum(1) > .3; ids = [i for i, f in enumerate(B.f) if B.g[i] == 'body' and len(f) == 4 and all(left[x] for x in f)]; F, T = np.array([B.f[i] for i in ids]), np.array([B.ft[i] for i in ids]); u, r = np.unique(F, return_inverse=True); ut, rt = np.unique(T, return_inverse=True)
        S, F2, U, T2 = refine(r.reshape(-1, 4), rt.reshape(-1, 4), len(u), len(ut)); s.uv = U @ B.uv[ut]; s.w = np.clip(S @ W53[u], 0, None); s.w /= s.w.sum(1, keepdims=True); s.V = S @ b.stand.v[u]; tri = lambda q: np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); s.F, s.T = tri(F2), tri(T2); s.P, s.W = outfit._place(b, s.V, s.w); s.N = sheet.normals(s.P, s.F, sheet.welded(s.P)); s.A = arm_shares(s.w)
        one = np.zeros((1, 20)); one[0, I['handL']] = 1; J = b.stand.J; s.J = {(k, j): b.stand.pose(J[f'l-finger-{q}-{j + 1}'][None], one)[0] for k, q in NUM.items() for j in range(4)}; s.joints = [[np.round(s.back(s.J[k, j][None], one)[0], 5).tolist() for j in range(4)] for k in 'lrmit']
    def back(s, P, W): return s.b.stand.back(P, W)[0]
    def piece(s, name, kind, tone, off=0., keep=None, worth=1.):
        p = Piece(name, s.P + s.N * (off if np.isscalar(off) else np.asarray(off)[:, None]), s.F, s.T, s.uv, s.W, KIND[kind], tone, worth); p.arm = s.A
        if keep is not None: p.keep(np.asarray(keep)[s.F].all(1))
        return p

def slab(name, limb, base, grid, kind, tone, bone, off=.0025, thick=.0016, worth=1.):
    """A shaped plate that lies on something: `grid` gives a point and a direction to look for the surface from."""
    from scipy.spatial import cKDTree
    S = sheet.points(base.P, base.F, .0009); t = cKDTree(S); C, D = grid; h, w = C.shape[:2]; C, D = C.reshape(-1, 3), unit(D.reshape(-1, 3)); r = np.zeros(len(C))
    for i in range(len(C)): q = S[t.query_ball_point(C[i] + D[i] * .014, .03)] - C[i]; a = q @ D[i]; near = (np.linalg.norm(q - a[:, None] * D[i], axis=1) < .003) & (a > 0); r[i] = a[near].max() if near.any() else np.nan
    r = np.where(np.isnan(r), np.nanmedian(r), r).reshape(h, w); from scipy.ndimage import gaussian_filter, maximum_filter; r = gaussian_filter(maximum_filter(r, 3), .8).ravel(); top = C + D * (r + off + thick)[:, None]; low = C + D * (r + off * .3)[:, None]; n = h * w; i = np.arange(n).reshape(h, w); a, b, c, d = (q.ravel() for q in (i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1])); F = [np.stack([a, b, c], 1), np.stack([a, c, d], 1)]; ring = np.concatenate([i[0], i[1:, -1], i[-1, -2::-1], i[-2:0:-1, 0]]); nx = np.roll(ring, -1); F += [np.stack([ring, ring + n, nx], 1), np.stack([nx, ring + n, nx + n], 1)]; F = np.concatenate(F); P = np.concatenate([top, low]); N = sheet.normals(P, F, sheet.welded(P))
    if ((P - np.concatenate([C, C])) * N).sum(1)[:n].mean() < 0: F = F[:, ::-1]
    uv = np.stack(np.meshgrid(np.linspace(0, 1, w), np.linspace(0, 1, h)), -1).reshape(-1, 2); uv = np.concatenate([uv, .5 + (uv - .5) * 1.12]); W = np.zeros((len(P), 20)); W[:, I['handL']] = 1; p = Piece(name, P, F, F, uv, W, KIND[kind], tone, worth); p.arm = np.zeros((len(P), 24)); p.arm[:, ARM.index(bone)] = 1; p.edge = np.concatenate([np.minimum.reduce([np.repeat(np.arange(h), w) / (h - 1), 1 - np.repeat(np.arange(h), w) / (h - 1), np.tile(np.arange(w), h) / (w - 1), 1 - np.tile(np.arange(w), h) / (w - 1)]), np.zeros(n)]); return p

def frame(limb):
    """Wrist, elbow and the ways across, along and out of the back of the hand."""
    J, st = limb.J, limb.b.stand; at = lambda n, bone: (lambda w: st.pose(st.J[n][None], w)[0])(np.eye(20)[I[bone]][None]); wr, el = at('l-hand', 'handL'), at('l-elbow', 'lowerarmL'); side = unit(J['i', 0] - J['l', 0]); up = unit(np.cross(J['m', 0] - wr, side)); near = np.linalg.norm(limb.P - (J['m', 0] + wr) / 2, axis=1) < .05
    if ((limb.P[near] - (J['m', 0] + wr) / 2) @ up * np.maximum(0, limb.N[near] @ up)).sum() < 0: up = -up
    return wr, el, side, up
def bare(limb, file, tan=(1., 1., 1.), hair=0., dirt=.3, worn=1.):
    """Skin as its owner sees it: creases over the joints, tendons and veins under the back of the hand, nails, hairs, and what work leaves on it."""
    lift = flesh(SKIN(file), .35); J = limb.J; wr, el, side, up = frame(limb); fore = unit(wr - el); tri = limb.P[limb.F]; C = tri.mean(1); M = unit(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])); nails = {}; ways = {}
    if (M * limb.N[limb.F[:, 0]]).sum(1).mean() < 0: M = -M
    for k in 'lrmit':
        for j in range(4):
            d = unit(J[k, min(j + 1, 3)] - J[k, max(j - 1, 0)]); u = unit(.35 * up + .8 * side) if k == 't' else up; u = unit(u - d * (u @ d)); ways[k, j] = d, u, np.cross(d, u)
        a, b = J[k, 2], J[k, 3]; d = unit(b - a); L = np.linalg.norm(b - a); u = ways[k, 3][1]; v = C - a; s = v @ d / L; m = (np.linalg.norm(v - (v @ d)[:, None] * d, axis=1) < .017) & (s > .62) & (s < .88)
        for _ in range(3): q = m & (M @ u > .7); u = unit(M[q].mean(0)); u = unit(u - d * (u @ d))
        t = np.cross(d, u); nails[k] = a, d, u, t, L, (v[q] @ t).mean(), dict(l=.0047, t=.0076).get(k, .0059)
    dors = lambda P, h=.002: smooth(-h, h, (P - wr) @ up); Lh, Wh = np.linalg.norm(J['m', 0] - wr), np.linalg.norm(J['i', 0] - J['l', 0]); ahead = unit((J['m', 0] - wr) - side * ((J['m', 0] - wr) @ side))
    runs = [[(.93, .2), (.74, .17), (.52, .27), (.3, .3), (.05, .42), (-.4, .4), (-1, .3), (-1.9, .34), (-2.8, .2)], [(.95, -.09), (.78, -.03), (.63, .07), (.5, .26)], [(.88, -.36), (.7, -.26), (.47, -.3), (.24, -.21), (-.02, -.26), (-.5, -.2), (-1.2, -.28), (-2., -.12), (-2.8, -.2)], [(.74, -.04), (.66, -.16), (.6, -.28)], [(.3, .3), (.2, .12), (.08, -.04), (-.02, -.26)], [(-.5, -.2), (-.8, .02), (-1., .3)]]
    def vein(P):
        """How near one of the veins under the back of the hand and up the forearm."""
        v = P - wr; s, x = v @ ahead / Lh, v @ side / Wh + .035 * noise(P * 130); d = np.full(len(P), 9.); Q = np.stack([s * Lh, x * Wh], 1)
        for r in runs:
            r = np.array(r) * [Lh, Wh]
            for a, b in zip(r[:-1], r[1:]): e = b - a; t = np.clip((Q - a) @ e / (e @ e), 0, 1); d = np.minimum(d, np.linalg.norm(Q - a - t[:, None] * e, axis=1))
        return np.exp(-(d / .0015) ** 2) * dors(P, .004)
    def height(P):
        h = np.zeros(len(P)); n1, n2 = noise(P * 230), noise(P * 520)
        for k in 'lrmit':
            for j in (1, 2):
                d, u, t = ways[k, j]; v = P - J[k, j]; s, x, n = v @ d, v @ t, v @ u; near = smooth(.0165, .0125, np.sqrt(x * x + n * n)); top = smooth(-.0045, .0005, n); g = 1 + .35 * (k == 't')
                h -= (.0003 if j == 1 else .00017) * worn * np.exp(-(s / (.0056 * g)) ** 2) * top * near * (.5 + .5 * np.cos(2 * np.pi * s / .0021 + 2.6 * n1 + 1.4 * n2 + x * 240 * (k == 't'))) * smooth(-.55, .35, noise(P * 160 + 3)); low = smooth(-.004, -.0085, n)
                for q in ((-.0011, .0012) if j == 1 else (0,)): h -= .0005 * low * near * np.exp(-((s - q - .0006 * n1) / .0007) ** 2)
            if k != 't': d, u, t = ways[k, 0]; v = P - J[k, 0]; r = np.linalg.norm(v, axis=1); top = smooth(-.001, .003, v @ up); h -= .00022 * worn * np.exp(-(r / .0105) ** 2) * top * np.abs(n2 + n1 * .5); q = P - wr; ax = J[k, 0] - wr; L = np.linalg.norm(ax); ax = ax / L; s = q @ ax / L; x = q @ unit(np.cross(ax, up)); h += .0008 * worn * np.exp(-(x / .0024) ** 2) * smooth(.12, .4, s) * smooth(1.02, .86, s) * smooth(0, .004, q @ up)
        h += .0006 * worn * vein(P); return h - .00009 * np.abs(n2)
    def f(o):
        t = lift(o); X, N = o['X'], o['N']; c = t['c'] * np.array(tan); h = height(X); n = t['n'] + carved(o, height, 1.15, .00045); rough = np.clip(t['rough'] + 0, .4, .8); n1, n2, big = noise(X * 230), noise(X * 610), noise(X * 38 + 7); deep = smooth(.00012, .0004, -h); blue = vein(X)
        c = c * (1 - .06 * n2 - .07 * n1)[:, None]; c = c * (1 - .26 * deep)[:, None]; c = mix(c, c * np.array([.86, .95, 1.03]), blue * .5); red = np.zeros(len(X))
        for k in 'lrmit':
            for j, q in ((0, .8), (1, .75), (2, .5), (3, .9)): red = np.maximum(red, q * np.exp(-(np.linalg.norm(X - J[k, j], axis=1) / .0115) ** 2))
        c = c * (1 + red[:, None] * np.array([.06, -.17, -.2])); spots = smooth(.62, .8, noise(X * 170 + 5)) * smooth(0, .5, noise(X * 14)) * dors(X); c = mix(c, c * np.array([.72, .6, .5]), spots * .6)
        if hair:
            v = X - wr; s = v @ fore; a = np.arctan2(v @ side, v @ up); on = np.exp(-((a - .25) / 1.2) ** 2) * smooth(.05, -.03, s) + .45 * dors(X, .004) * smooth(.075, .05, s) * smooth(-.02, .02, s); w = sum(smooth(.52, .8, noise(np.stack([s * 150 + a * q, a * 88 + s * r, s * 0 + z], 1))) for q, r, z in ((2.2, 150, 2), (-1.4, 95, 7), (.6, 210, 13), (1.1, 40, 19))); c = mix(c, c * np.array([.42, .34, .3]), np.clip(w, 0, 1) * on * hair * .55)
        grime = np.clip(smooth(.05, .75, big + .5 * noise(X * 95)) * .55 + deep * .6, 0, 1) * dirt; c = mix(c, c * np.array([.45, .36, .28]) + .004, grime); rough = np.clip(rough + .08 * grime - .06 * red, .35, .9)
        for k, (a, d, u, q, L, t0, w) in nails.items():
            v = X - a; s, x, r = v @ d / L, v @ q - t0, np.linalg.norm(v - (v @ d)[:, None] * d, axis=1); e = np.maximum(np.abs(x) / w, 0) ** 3.2 + np.maximum(0, (.70 - s) / .185) ** 2.6; on = smooth(1.06, .92, e) * smooth(1.035, 1.0, s) * smooth(.1, .4, N @ u) * (r < .02); edge = np.exp(-((e - 1.02) / .16) ** 2) * smooth(1.0, .95, s) * smooth(.1, .4, N @ u) * (r < .02) * (e < 1.6); moon = smooth(.17, .0, np.hypot((s - .52) * L, x) / .0125 - .27); tip = smooth(.935, .965, s + .02 * (x / w) ** 2)
            z = np.array([.47, .25, .175]) * (1 + .1 * noise(np.stack([x * 1500, s * 9, s * 0], 1)))[:, None] * np.array(tan) ** .5; z = mix(z, np.array([.55, .37, .28]), moon * .6); z = mix(z, np.array([.5, .42, .3]) * (1 - .55 * dirt), tip); c = mix(c, z, on); c = c * (1 - np.clip(edge * (.16 + .26 * dirt), 0, .8))[:, None]; rough = rough * (1 - on) + (.3 + .16 * dirt) * on; n = n * (1 - on[:, None] * .85)
        return dict(c=np.clip(c, .004, 1), a=t['a'], rough=rough, n=n, soft=.45)
    return f

def forged(trim=(.42, .27, .1), rust=.35):
    """Plate worked by hand: hammer marks, a brighter lip, scratches and a little rust."""
    def f(o):
        X = o['X']; e = o['on'](o['q'].edge); lip = smooth(.13, .1, e); d = noise(X * 90) * .5 + noise(X * 230) * .5; sc = np.abs(noise(X * np.array([60, 700, 60]))) ** 6; r = smooth(.35, .75, noise(X * 55 + 3) + .3 * lip) * rust; c = np.array([.36, .355, .35]) * (1 + .16 * d - .35 * sc)[:, None]; c = mix(c, np.array(trim), lip); c = mix(c, np.array([.12, .055, .03]), r); return dict(c=c, a=np.where(r > .5, OWN, 0.), rough=np.clip(.3 + .1 * d + .25 * sc + .45 * r, .16, .95), n=carved(o, lambda P: noise(P * 70) * .0006) * .8)
    return f
def glove(limb, base):
    """Leather that has taken the shape of the hand: creased at the joints, sewn along the fingers."""
    lift = hide(base, rough=.56, mud=.1, grain=.8)
    def f(o):
        t = lift(o); X = o['X']; k = np.zeros(len(X)); seam = np.full(len(X), 9.)
        for (q, j), p in limb.J.items():
            if j in (1, 2): d = np.linalg.norm(X - p, axis=1); k += smooth(.02, .009, d) * np.cos(((X - p) @ unit(limb.J[q, j + 1] - p)) * 2 * np.pi / .0034)
        up = unit(np.cross(limb.J['m', 0] - limb.J['i', 0], limb.J['m', 1] - limb.J['m', 0]))
        for q in 'lrmi':
            for j in range(3): a, b = limb.J[q, j], limb.J[q, j + 1]; v = b - a; s = np.clip((X - a) @ v / (v @ v), 0, 1); e = X - a - s[:, None] * v; r = np.linalg.norm(e, axis=1); seam = np.minimum(seam, np.where(r < .017, np.abs(e @ up), 9))
        s = smooth(.0011, .0004, seam); t['c'] = t['c'] * (1 - .3 * np.clip(k, 0, 1) - .45 * s)[:, None]; t['n'] = t['n'] + 0; t['rough'] = np.clip(t['rough'] + .1 * s, 0, 1); t['soft'] = .5; return t
    return f
def bound(limb):
    """Linen strips wound round wrist and palm, over and over."""
    wr, kn = limb.J['m', 0] * 0, None; one = np.zeros((1, 20)); one[0, I['handL']] = 1; c = limb.b.stand.pose(limb.b.stand.J['l-hand'][None], one)[0]; ax = unit(limb.J['m', 0] - c); side = unit(limb.J['i', 0] - limb.J['l', 0]); up = np.cross(side, ax)
    def f(o):
        X = o['X']; q = X - c; a = np.arctan2(q @ side, q @ up); h = q @ ax; b = (h + .0032 * np.sin(a * 2 + 1)) / .019 + a / 6.2832 + .22 * noise(X * 30) + .05 * noise(X * 210); e = np.abs((b % 1) - .5) * 2; lap = smooth(.86, 1, e); yarn = noise(np.stack([h * 1500, a * 60, b * 0], 1)) * .5 + noise(np.stack([h * 60, a * 900, b * 0], 1)) * .5; dirt = smooth(-.2, .7, noise(X * 45 + 5)); col = np.array([.235, .18, .12]) * (1 + .22 * yarn)[:, None] * (1 - .42 * lap)[:, None] * (1 - .45 * dirt)[:, None]
        n = carved(o, lambda P: (lambda q: (lambda bb: .0009 * ((bb % 1)) + .0 * bb)((q @ ax + .0032 * np.sin(np.arctan2(q @ side, q @ up) * 2 + 1)) / .019 + np.arctan2(q @ side, q @ up) / 6.2832))(P - c), .5); return dict(c=col, a=np.full(len(X), OWN), rough=np.full(len(X), .93), n=np.clip(n, -.8, .8))
    return f

def cutlet(p, limb, x0=.345):
    """What there is of a garment on the left arm, ready to be seen from up close."""
    q = limb.back(p.P, p.W); arm = p.W[:, 4:8].sum(1); keep = (q[:, 0] > x0) & (arm > .35); p.keep(keep[p.F].all(1)); A = np.zeros((len(p.P), 24)); A[:, 4:8] = p.W[:, 4:8]; A[:, 4] += np.maximum(0, 1 - A.sum(1)); p.arm = A; p.under[:] = 0; p.alts = {}; return p if len(p.F) else None

def build(name, out):
    b, pieces, _, _ = OUTFITS[name]('people'); limb = Limb(b); own = {'guardian': ('hands',), 'berserker': ('hands',), 'arcanist': ('hands',)}[name]; near = [q for q in (cutlet(p, limb) for p in pieces if p.name not in own) if q]; x = limb.back(limb.P, limb.W)[:, 0]
    for p in near: p.worth *= .8
    if name == 'guardian':
        g = limb.piece('glove', 'leather', glove(limb, (.085, .048, .028)), .0021, x > .675, 2.1); J = limb.J; up = unit(np.cross(J['i', 0] - J['l', 0], J['m', 0] - (J['m', 0] - unit(J['m', 1] - J['m', 0])))); hand = [g]
        side = unit(J['i', 0] - J['l', 0]); one = np.zeros((1, 20)); one[0, I['handL']] = 1; wr = b.stand.pose(b.stand.J['l-hand'][None], one)[0]; up = unit(np.cross(J['m', 0] - wr, side)); up = up if up @ limb.N[np.argmin(np.linalg.norm(limb.P - (J['m', 0] + up * .012), axis=1))] > 0 else -up
        def back_(u, v): a = J['l', 0] + (J['i', 0] - J['l', 0]) * (u * 1.24 - .12); c = wr + (J['m', 0] - wr) * .28 + side * (u - .5) * .062; m = c + (a - c) * (v * .96); return m - up * .004, up + side * (u - .5) * 1.1
        G = [[back_(u, v) for u in np.linspace(0, 1, 11)] for v in np.linspace(0, 1, 9)]; hand.append(slab('plate', limb, g, (np.array([[q[0] for q in r] for r in G]), np.array([[q[1] for q in r] for r in G])), 'metal', forged(), 'hand', .0016, .0016, 1.6))
        for k in 'lrmi':
            own_ = SimpleNamespace(P=g.P, F=g.F[(g.arm[:, [ARM.index(f'{k}{j}') for j in range(3)]].sum(1) > .5)[g.F].all(1)]) # a plate lies on its own finger, whatever the next one does
            for j, (s0, s1) in ((0, (.2, .93)), (1, (.08, .9))):
                a, c = J[k, j], J[k, j + 1]; d = unit(c - a); s = unit(np.cross(d, up)); n = np.cross(s, d); n = n if n @ up > 0 else -n; an = np.linspace(-1.15, 1.15, 7); G = [[(a + (c - a) * t, n * np.cos(w) + s * np.sin(w)) for w in an] for t in np.linspace(s0, s1, 4)]; hand.append(slab(f'lame{k}{j}', limb, own_, (np.array([[q[0] for q in r] for r in G]), np.array([[q[1] for q in r] for r in G])), 'metal', forged(rust=.25), f'{k}{j}', .001, .0012, 1.4))
    else:
        rough_ = name == 'berserker'; lift = bare(limb, 'mid_m.png', (.8, .74, .68) if rough_ else (.95, .91, .87), 1. if rough_ else .22, .75 if rough_ else .12, 1.15 if rough_ else .75); hand = [limb.piece('hands', 'skin', lift, 0., x > .69, 2.3)]
        if rough_: hand.append(limb.piece('forearm', 'skin', lift, 0., (x > .345) & (x < .701), .9))
        if name == 'berserker': pal = limb.A[:, 6] > .72; hand.append(limb.piece('bound', 'cloth', bound(limb), .0013, pal & (x > .715) & (limb.A[:, :3].sum(1) < .3), 1.5))
    parts = [*near, *hand]; r, c = bake(name + 'Arm', b, parts, SIZE, out); f = os.path.join(out, name + 'Arm.json'); o = json.load(open(f)); o['joints'] = limb.joints; m, k = (np.frombuffer(base64.b64decode(o[q]['b']), np.uint8) for q in ('m', 'mat')); g = np.ones(16); g[[0, 1, 2, 4]] = 2.2, 4., 2.5, 3.4; o['m'] = enc(np.clip(np.round(m * g[k & 15]), 1, 255).astype(np.uint8), 'Uint8Array'); json.dump(o, open(f, 'w')); sheet.Image.fromarray(c[..., :3]).save(f[:-5] + '-c.png'); sheet.Image.fromarray(r[..., :3]).save(f[:-5] + '-r.png'); print(name, 'arm done', [f'{p.name} {len(p.F)}' for p in parts], flush=True)

if __name__ == '__main__':
    for n in sys.argv[2].split(',') if len(sys.argv) > 2 else ('guardian', 'berserker', 'arcanist'): build(n, sys.argv[1])
