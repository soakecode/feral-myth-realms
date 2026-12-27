"""Brings what real people did before a motion-capture camera (the CMU database, .bvh) to the game's own skeleton: the turn of every joint is taken from the
standing pose with the arms out, feet that tread stay where they tread, and a stretch of the take is closed on itself so that it can go on for ever.
moves.py TAKES_DIR OUT.json [names] ; moves.py find TAKES_DIR TAKE min max : the best stretches of a take to repeat"""
import json, os, sys
import numpy as np
# ---- turns, as x y z w, one per row
def mul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([ax * bw + aw * bx + ay * bz - az * by, ay * bw + aw * by + az * bx - ax * bz, az * bw + aw * bz + ax * by - ay * bx, aw * bw - ax * bx - ay * by - az * bz], -1)
def inv(q): return q * np.array([-1, -1, -1, 1.])
def turn(q, v): t = 2 * np.cross(q[..., :3], v); return v + q[..., 3:] * t + np.cross(q[..., :3], t)
def axis(k, a): q = np.zeros(np.shape(a) + (4,)); q[..., k] = np.sin(np.asarray(a) / 2); q[..., 3] = np.cos(np.asarray(a) / 2); return q
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def between(a, b):
    """The least turn that takes one way to another."""
    a, b = np.broadcast_arrays(unit(np.asarray(a, float)), unit(np.asarray(b, float))); return unit(np.concatenate([np.cross(a, b), 1 + (a * b).sum(-1, keepdims=True)], -1))
def smooth(q): q = q.copy(); s = np.where((q[1:] * q[:-1]).sum(-1) < 0, -1., 1.); q[1:] *= np.cumprod(s, 0)[..., None]; return q
def slerp(a, b, t):
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b); return unit(a + (b - a) * np.asarray(t)[..., None])
def frame(x, y, z):
    M = np.stack([x, y, z], -1); w = np.sqrt(np.maximum(0, 1 + M[..., 0, 0] + M[..., 1, 1] + M[..., 2, 2])) / 2; X = np.sqrt(np.maximum(0, 1 + M[..., 0, 0] - M[..., 1, 1] - M[..., 2, 2])) / 2; Y = np.sqrt(np.maximum(0, 1 - M[..., 0, 0] + M[..., 1, 1] - M[..., 2, 2])) / 2; Z = np.sqrt(np.maximum(0, 1 - M[..., 0, 0] - M[..., 1, 1] + M[..., 2, 2])) / 2
    b = np.argmax(np.stack([w, X, Y, Z], -1), -1); s = lambda a, c, k: np.where(b == k, 1, np.sign(a - c) + (a == c)); d = np.empty(M.shape[:-2] + (4,)); A, B, C = M[..., 2, 1] - M[..., 1, 2], M[..., 0, 2] - M[..., 2, 0], M[..., 1, 0] - M[..., 0, 1]; p, q, r = M[..., 1, 0] + M[..., 0, 1], M[..., 2, 0] + M[..., 0, 2], M[..., 2, 1] + M[..., 1, 2]
    for k, (e, f, g, h) in enumerate([(A, B, C, 4 * w * w), (4 * X * X, p, q, A), (p, 4 * Y * Y, r, B), (q, r, 4 * Z * Z, C)]): m = b == k; d[m] = np.stack([e, f, g, h], -1)[m]
    return unit(d)
# ---- the skeleton of the game at rest, arms out
BONES = ['hips', 'spine', 'chest', 'head', 'upperarmL', 'lowerarmL', 'handL', 'slotL', 'upperarmR', 'lowerarmR', 'handR', 'slotR', 'upperlegL', 'lowerlegL', 'footL', 'toesL', 'upperlegR', 'lowerlegR', 'footR', 'toesR']
UP = [-1, 0, 1, 2, 2, 4, 5, 6, 2, 8, 9, 10, 0, 12, 13, 14, 0, 16, 17, 18]
J = np.array([[0, .93, 0], [0, 1.05, 0], [0, 1.22, 0], [0, 1.56, 0], [.185, 1.47, -.01], [.465, 1.47, -.01], [.735, 1.47, 0], [.8, 1.434, 0], [-.185, 1.47, -.01], [-.465, 1.47, -.01], [-.735, 1.47, 0], [-.8, 1.434, 0], [.095, .94, 0], [.1, .5, .01], [.1, .095, -.02], [.105, .03, .115], [-.095, .94, 0], [-.1, .5, .01], [-.1, .095, -.02], [-.105, .03, .115]])
FROM = ['Hips', 'Spine', 'Spine1', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightFoot']
def take(f, fps=30):
    """A take: names of its joints, and for every moment where each one is and how it is turned; the first is the pose with the arms out."""
    names, up, off, ch = [], [], [], []; at = []; L = open(f, encoding='latin-1').read().split('MOTION'); end = False
    for l in L[0].splitlines():
        w = l.split()
        if not w: continue
        if w[0] in ('ROOT', 'JOINT'): names.append(w[1]); up.append(at[-1] if at else -1); off.append(None); ch.append([])
        elif w[0] == 'End': end = True
        elif w[0] == '{': at.append(-9 if end else len(names) - 1)
        elif w[0] == '}': end = False; at.pop()
        elif w[0] == 'OFFSET' and not end: off[-1] = [float(x) for x in w[1:4]]
        elif w[0] == 'CHANNELS': ch[-1] = w[2:]
    M = L[1].split('\n', 3); dt = float(M[2].split(':')[1]); D = np.array(M[3].split(), float); w = sum(map(len, ch)); D = D[:len(D) // w * w].reshape(-1, w); s = max(1, round(1 / dt / fps)); D = np.vstack([D[:1], D[1::s]]); k = 0; Q, P = {}, {}
    for n, u, o, c in zip(names, up, off, ch):
        q = np.tile([0, 0, 0, 1.], (len(D), 1)); p = np.tile(o, (len(D), 1))
        for x in c:
            v = D[:, k]; k += 1
            if 'pos' in x: p[:, 'XYZ'.index(x[0])] = v + (0 if u < 0 else o['XYZ'.index(x[0])])
            else: q = mul(q, axis('XYZ'.index(x[0]), np.radians(v)))
        if u >= 0: a = names[u]; P[n] = P[a] + turn(Q[a], p); Q[n] = mul(Q[a], q)
        else: P[n], Q[n] = p, q
    return P, Q, 1 / (dt * s)
def fit(P, Q, fps, spread=0., level=True, tread=True, upright=True):
    """The take on the game's body: where the hips are and how every bone is turned from the pose with its arms out."""
    n = len(P['Hips']) - 1; way = {4: 'LeftForeArm', 5: 'LeftHand', 8: 'RightForeArm', 9: 'RightHand', 12: 'LeftLeg', 13: 'LeftFoot', 16: 'RightLeg', 17: 'RightFoot'}; G = np.empty((20, n, 4))
    for b, s in enumerate(FROM):
        C = between(J[b + 1] - J[b], P[way[b]][0] - P[s][0]) if b in way else np.array([0, 0, 0, 1.]); G[b] = mul(mul(Q[s][1:], inv(Q[s][0])), C)
    # look ahead: the middle of the way the hips and the chest face
    f = turn(G[0], np.array([0, 0, 1.])).mean(0) + turn(G[2], np.array([0, 0, 1.])).mean(0); y = axis(1, -np.arctan2(f[0], f[2])); G = np.stack([mul(y, g) for g in G])
    legs = sum(np.linalg.norm(P[a][0] - P[b][0]) for a, b in (('LeftUpLeg', 'LeftLeg'), ('LeftLeg', 'LeftFoot'), ('RightUpLeg', 'RightLeg'), ('RightLeg', 'RightFoot'))) / 2; K = .8462 / legs; ground = min(P['LeftFoot'][1:, 1].min(), P['RightFoot'][1:, 1].min())
    W = {k: turn(y, v[1:] * [1, 0, 1]) * K + (v[1:] - [0, ground, 0]) * [0, K, 0] for k, v in P.items()}; mid = (W['LeftFoot'] + W['RightFoot']).mean(0) / 2 * [1, 0, 1]
    for v in W.values(): v -= mid
    hip = (W['LeftUpLeg'] + W['RightUpLeg']) / 2 + turn(G[0], J[0] - (J[12] + J[16]) / 2); hip[:, 1] += .095 - .01
    if upright: hip[:, 2] += .035 - hip[:, 2].mean() # the ankles of whoever stands are a little behind the hips; these skeletons put them too far back
    if level: # a face that looks ahead on the whole, neither up nor down nor to one side
        h = turn(G[3], np.array([0, 0, 1.])); a = mul(axis(1, -np.arctan2(h[:, 0].mean(), h[:, 2].mean()) * .7), axis(0, np.arcsin(np.clip(h[:, 1].mean(), -1, 1)) + np.radians(2))); r = turn(G[3], np.array([1., 0, 0])); G[3] = mul(mul(a, G[3]), axis(2, -np.arcsin(np.clip(r[:, 1].mean(), -1, 1))))
    if spread: G[4] = mul(axis(2, np.radians(spread)), G[4]); G[5] = mul(axis(2, np.radians(spread)), G[5]); G[8] = mul(axis(2, -np.radians(spread)), G[8]); G[9] = mul(axis(2, -np.radians(spread)), G[9])
    G[7], G[11] = G[6], G[10]; feet = {}
    for h, s in ((12, 'Left'), (16, 'Right')):
        A = W[s + 'Foot'].copy(); A[:, 1] += .095 - np.percentile(A[:, 1], 5); flat = None
        if tread: A, G[h + 2], flat = planted(A, G[h + 2], fps)
        feet[h] = A, flat
    # never further from the ground than the legs reach
    for h in (12, 16): H = hip + turn(G[0], J[h] - J[0]); d = feet[h][0] - H; r = np.linalg.norm(d, axis=1); side = np.linalg.norm(d[:, [0, 2]], axis=1); most = np.sqrt(np.maximum(.01, .838 ** 2 - side ** 2)); hip[:, 1] -= np.maximum(0, -d[:, 1] - most)
    hip = soft(hip, 2)
    for h in (12, 16): legs_to(G, hip, h, feet[h][0])
    return hip, G, feet
def soft(a, w):
    k = np.exp(-.5 * (np.arange(-3 * w, 3 * w + 1) / w) ** 2); k /= k.sum(); p = np.pad(a, [(3 * w, 3 * w)] + [(0, 0)] * (a.ndim - 1), 'edge'); return np.stack([np.convolve(p[:, i], k, 'valid') for i in range(a.shape[1])], 1)
def planted(A, F, fps):
    """A foot that hardly moves is a foot on the ground: it stays put, flat."""
    B = soft(A, max(1, round(fps / 15))); v = np.linalg.norm(np.gradient(B, axis=0), axis=1) * fps; on = (v < .11) & (B[:, 1] < .135); a = 0; runs = []
    while a < len(on):
        b = a
        while b < len(on) and on[b] == on[a]: b += 1
        if on[a] and b - a > fps * .2: runs.append((a, b))
        a = b
    out = B.copy(); yaw = np.unwrap(np.arctan2(*np.moveaxis(turn(F, np.array([0, 0, 1.])), 1, 0)[[0, 2]])); Y = yaw.copy(); g = np.zeros(len(on)); e = max(2, round(fps * .16))
    joined = []
    for r in runs: # a wobble is not a step
        if joined and np.linalg.norm(B[slice(*r)][:, [0, 2]].mean(0) - B[slice(*joined[-1])][:, [0, 2]].mean(0)) < .035 and B[joined[-1][1] - 1:r[0] + 1, 1].max() < .15: joined[-1] = (joined[-1][0], r[1])
        else: joined.append(r)
    for a, b in joined:
        c = np.median(B[a:b], 0); w = np.median(yaw[a:b]); t = np.arange(len(on)); k = np.clip(np.minimum(t - a + e, b - 1 + e - t) / e, 0, 1); k = k * k * (3 - 2 * k); m = k > g; out[m] = B[m] + (np.array([c[0], .095, c[2]]) - B[m]) * k[m, None]; Y[m] = yaw[m] + (w - yaw[m]) * k[m]; g = np.maximum(g, k)
    flat = axis(1, Y); return out, slerp(F, flat, g), joined
def legs_to(G, hip, h, A):
    """Thigh and shin that reach the ankle with the knee where it pointed."""
    a, b = .4401, .4061; H = hip + turn(G[0], J[h] - J[0]); d = A - H; r = np.clip(np.linalg.norm(d, axis=1), .1, a + b - .0015); e = unit(d); c = np.clip((a * a + r * r - b * b) / (2 * a * r), -1, 1); toe = turn(G[h + 2], np.array([0, 0, 1.])) * [1, 0, 1]; ahead = turn(G[0], np.array([0, 0, 1.])) * [1, 0, 1]; pole = unit(unit(toe) * .75 + unit(ahead) * .5) + [0, .25, 0]
    k = unit(pole - e * (pole * e).sum(1, keepdims=True)); t = e * c[:, None] + k * np.sqrt(1 - c * c)[:, None]; s = unit(H + e * r[:, None] - H - t * a); hinge = unit(np.cross(k, t))
    for i, w in ((h, t), (h + 1, s)):
        r0 = J[i + 1] - J[i]; y0 = unit(-r0); x0 = unit(np.array([1., 0, 0]) - y0 * y0[0]); z0 = np.cross(x0, y0); y1 = -w; x1 = unit(hinge - y1 * (hinge * y1).sum(1, keepdims=True)); x1 = np.where((x1 * turn(G[0], np.array([1., 0, 0]))).sum(1, keepdims=True) < 0, -x1, x1); G[i] = mul(frame(x1, y1, np.cross(x1, y1)), inv(frame(*(v[None] for v in (x0, y0, z0)))))
    G[h + 3] = G[h + 2]
def joints(hip, G):
    P = np.empty((20, len(hip), 3)); P[0] = hip
    for b in range(1, 20): P[b] = P[UP[b]] + turn(G[UP[b]], J[b] - J[UP[b]])
    return P
def close(hip, G, a, b, fps, ease=.7):
    """From `a` to `b`, the end led into what came before the beginning."""
    n = b - a; w = min(round(fps * ease), a, n // 3); h, g = hip[a:b + 1].copy(), np.stack([smooth(x) for x in G])[:, a:b + 1].copy()
    for i in range(w + 1):
        k = i / w; k = k * k * (3 - 2 * k); j = n - w + i; h[j] = h[j] * (1 - k) + hip[a - w + i] * k; g[:, j] = slerp(g[:, j], G[:, a - w + i], np.full(20, k))
    return h, g
def travel(hip): return np.linalg.norm((hip - (hip.max(0) + hip.min(0)) / 2)[:, [0, 2]], axis=1).max()
def best(hip, G, fps, lo, hi, many=6, roam=.16):
    P = joints(hip, G); P = P[[3, 5, 6, 9, 10, 0, 2, 14, 18]].transpose(1, 0, 2).reshape(P.shape[1], -1); V = np.gradient(P, axis=0) * fps * .12; X = np.hstack([P, V]); n = len(X); out = []; s = max(1, round(fps / 10)); w = round(fps * .7)
    for a in range(w, n - round(lo * fps), s):
        r = np.arange(a + round(lo * fps), min(n, a + round(hi * fps)), s)
        if len(r):
            far = np.array([travel(hip[a:b:s]) for b in r]); d = np.linalg.norm(X[r] - X[a], axis=1) + 40 * np.maximum(0, far - roam); i = d.argmin(); out.append((d[i], a, r[i]))
    out.sort(); pick = []
    for c, a, b in out:
        if all(abs(a - x) + abs(b - y) > fps * 2.5 for _, x, y in pick): pick.append((c, a, b))
        if len(pick) == many: break
    return pick
def mirror(hip, G):
    other = [0, 1, 2, 3, 8, 9, 10, 11, 4, 5, 6, 7, 16, 17, 18, 19, 12, 13, 14, 15]; return hip * [-1, 1, 1], np.stack([G[b] for b in other]) * [1, -1, -1, 1]
def ankles(hip, G): p = joints(hip, G); return {h: p[h + 2] for h in (12, 16)}
def arm_to(G, hip, side, at, out=None, p=0., w=0., d=0.):
    """An arm sent to a place measured from between the shoulders, as in gait.ts; everything may change with time."""
    n = len(hip); u = 4 if side > 0 else 8; P = joints(hip, G); full = lambda v, m=3: np.broadcast_to(np.asarray(v, float), (n, m)); num = lambda v: np.radians(np.broadcast_to(np.asarray(v, float), (n,)))
    T = P[2] + turn(G[2], full([0, .25, 0]) + full(at)); H = P[u]; e = T - H; r = np.clip(np.linalg.norm(e, axis=1), .03, .5485); e = unit(e); a, b = .28, .27; c = np.clip((a * a + r * r - b * b) / (2 * a * r), -1, 1); pole = turn(G[2], full(out if out is not None else [side * .6, -1, -.5])); k = unit(pole - e * (pole * e).sum(1, keepdims=True)); t = e * c[:, None] + k * np.sqrt(1 - c * c)[:, None]; s = unit(e * r[:, None] - t * a)
    a0, f0 = np.array([side, 0., 0]), np.array([0, 0, 1.]); B0 = inv(frame(*(v[None] for v in (a0, f0, np.cross(a0, f0))))); f = unit(s - t * (s * t).sum(1, keepdims=True)); m = np.cross(t, f)
    G[u] = mul(frame(t, f, m), B0); G[u + 1] = mul(mul(frame(s, np.cross(m, s), m), B0), axis(0, side * num(p) / 2)); G[u + 2] = mul(G[u + 1], mul(axis(0, side * num(p) / 2), mul(axis(2, -side * num(w)), axis(1, side * num(d))))); G[u + 3] = G[u + 2]
def clear(hip, G, room=.235):
    """Arms that hang keep out of the clothes: both opened by as much as the closest moments ask for."""
    P = joints(hip, G)
    for u, side in ((4, 1), (8, -1)):
        need = 0.
        for j, l in ((u + 1, .28), (u + 2, .55)):
            q = turn(inv(G[0]), P[j] - P[0]); by = (np.abs(q[:, 2]) < .13) & (q[:, 1] < .36); x = (q[:, 0] * side)[by]
            if len(x) > 4: need = max(need, np.degrees(np.arcsin(np.clip((room - np.percentile(x, 12)) / l, 0, .35))))
        for j in range(u, u + 4): G[j] = mul(axis(2, side * np.radians(need)), G[j])
def feet_at(hip, G, l, r, yaw=(11, -13)):
    """Both feet flat in one place, and the legs that go with it."""
    for h, at, y in ((12, l, yaw[0]), (16, r, yaw[1])): G[h + 2] = np.tile(axis(1, np.radians(y)), (len(hip), 1)); legs_to(G, hip, h, np.tile(np.array(at, float), (len(hip), 1)))
def low(a, fps, secs): return soft(a, max(1, round(fps * secs)))
def rooted(hip, G, fps):
    """The same gestures without going anywhere: what is slow in the way of the hips is taken out and the feet stay."""
    n = len(hip); f = turn(G[0], np.array([0, 0, 1.])); yaw = np.unwrap(np.arctan2(f[:, 0], f[:, 2])); base = low(yaw[:, None], fps, .8)[:, 0]; G = np.stack([mul(axis(1, -base), g) for g in G]); h = hip - low(hip, fps, .8); h = turn(axis(1, -base), h); h = np.stack([np.clip(h[:, 0], -.04, .04), .925 + np.clip(h[:, 1], -.02, .012), np.clip(h[:, 2], -.04, .04)], 1); feet_at(h, G, [.13, .095, .03], [-.125, .095, -.05]); return h, G
def calmer(hip, G, base, k):
    """Only `k` of the way from somebody standing at ease."""
    H, B = base; m = np.stack([unit((B[b] * np.sign((B[b] * B[b, :1]).sum(-1, keepdims=True))).mean(0)) for b in range(20)]); A = ankles(hip, G); F = [G[14].copy(), G[18].copy()]
    for b in range(12): G[b] = slerp(np.tile(m[b], (len(hip), 1)), G[b], np.full(len(hip), k))
    hip = np.stack([hip[:, 0], H[:, 1].mean() * (1 - k) + hip[:, 1] * k, H[:, 2].mean() * (1 - k) + hip[:, 2] * k], 1); G[14], G[18] = F
    for h in (12, 16): legs_to(G, hip, h, A[h])
    return hip, G
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def gathered(hip, G, base, k):
    """Arms thrown wide come in towards the body: whoever talks to somebody an arm away keeps the hands between the two."""
    P = joints(hip, G); m = [unit((q * np.sign((q * q[:1]).sum(-1, keepdims=True))).mean(0)) for q in base[1]]
    for u, side in ((4, 1), (8, -1)):
        x = turn(inv(G[0]), P[u + 2] - P[2])[:, 0] * side; w = soft(ss(.33, .58, x)[:, None], 2)[:, 0] * k
        for j in range(u, u + 4): G[j] = slerp(G[j], np.tile(m[j], (len(hip), 1)), w)
    return hip, G
def sitting(hip, G, lap=False, bow=4.):
    """What a trunk does, on a seat: hips over it and feet ahead; hands that hang go to the lap."""
    n = len(hip); f = turn(G[0], np.array([0, 0, 1.])); yaw = np.unwrap(np.arctan2(f[:, 0], f[:, 2])); h = np.tile([0, .532, 0.], (n, 1)) + np.clip(hip - hip.mean(0), -.012, .012) * [1, .3, .6]; G[0] = mul(axis(1, (yaw - yaw.mean()) * .3), axis(0, np.full(n, np.radians(-9.)))); up = turn(G[2], np.array([0, 1., 0])).mean(0); tip = axis(0, np.radians(bow) - np.arctan2(up[2], up[1]))
    for j in range(1, 12): G[j] = mul(tip, G[j])
    look = turn(G[3], np.array([0, 0, 1.])).mean(0); G[3] = mul(axis(0, np.arctan2(look[1], np.hypot(look[0], look[2])) + np.radians(5)), G[3])
    P = joints(h, G); drop = {u: P[u][:, 1] - P[u + 2][:, 1] for u in (4, 8)}
    L = G.copy(); t = np.arange(n) / n * 2 * np.pi; o = np.zeros(n); arm_to(L, h, 1, np.stack([o + .1, o - .35, o + .24], 1), [1, -.5, -.5], 28, 12); arm_to(L, h, -1, np.stack([o - .095, o - .355, .25 + .01 * np.sin(t)], 1), [-1, -.5, -.5], 28, 12)
    for u in (4, 8):
        k = np.ones(n) if lap else low(ss(.2, .36, drop[u])[:, None], 15, .12)[:, 0]
        for j in range(u, u + 4): G[j] = slerp(G[j], L[j], k)
    feet_at(h, G, [.13, .095, .43], [-.12, .095, .37], (10, -14)); return h, G
WAY = dict(
    folded=((1, [-.062, -.175, .188], [.9, -.75, .1], 8, 12), (-1, [.052, -.138, .236], [-.9, -.75, .1], 4, 18)), behind=((1, [-.02, -.36, -.165], [1, -.1, -.35], -20, 5), (-1, [.03, -.33, -.185], [-1, -.1, -.35], -20, 5)),
    clasped=((1, [.035, -.4, .155], [.8, -.6, -.4], 30, 14), (-1, [-.035, -.385, .175], [-.8, -.6, -.4], 30, 14)), hip=((1, [.205, -.385, .02], [1, .1, -.35], 30, 32),))
# name: take, from, to, frames a second, and what is done to it
MAKE = {
    'Stand': ('77_02', 24, 234, 10, {}), 'StandEasy': ('113_21', 21, 336, 10, dict(gaze=.5)), 'StandFidget': ('111_28', 150, 432, 12, dict(gaze=.7)), 'StandHip': ('113_21', 81, 291, 10, dict(mirror=1, arms='hip', gaze=.5)), 'StandFold': ('77_02', 24, 234, 10, dict(mirror=1, arms='folded')), 'StandBack': ('113_21', 21, 336, 8, dict(arms='behind', gaze=.5)), 'StandClasp': ('77_02', 24, 234, 10, dict(arms='clasped')), 'StandOld': ('113_21', 81, 291, 8, dict(arms='clasped', slow=1.45, gaze=.5)),
    'Talk1': ('18_08', 252, 486, 15, dict(face=1, calm=.74, near=.5)), 'Talk2': ('19_08', 99, 312, 15, dict(face=1, calm=.6, near=.5)), 'Talk3': ('19_08', 306, 495, 15, dict(face=1, calm=.62, near=.5)), 'Talk4': ('18_08', 180, 480, 15, dict(face=1, mirror=1, calm=.74, near=.5)), 'Listen': ('18_08', 129, 291, 12, dict(face=1)), 'Heat1': ('18_11', 192, 459, 15, dict(face=1, still=1)), 'Heat2': ('19_11', 210, 423, 15, dict(face=1, still=1, near=.4)),
    'Sit': ('114_05', 24, 318, 8, dict(seat=1, lap=1)), 'SitTalk': ('18_08', 252, 486, 15, dict(face=1, seat=1, calm=.8, near=.55)),
    'Laugh': ('80_44', 14, 226, 15, dict(face=1, once=1)), 'Shrug': ('141_21', 3, 66, 15, dict(face=1, once=1)), 'Stretch': ('111_32', 4, 184, 12, dict(face=1, once=1)),
}
def make(dir, name, T={}):
    t, a, b, fps, o = MAKE[name]
    if t not in T: T[t] = take(os.path.join(dir, t + '.bvh'))
    P, Q, f = T[t]; hip, G, _ = fit(P, Q, f, upright=not o.get('seat') or t[:2] == '18')
    if o.get('face'): h = turn(G[3, a:b], np.array([0, 0, 1.])).mean(0); y = axis(1, -np.arctan2(h[0], h[2])); G = np.stack([mul(y, g) for g in G]); hip = turn(y, hip)
    if o.get('once'): hip, G = hip[a:b + 1], G[:, a:b + 1]
    else: hip, G = close(hip, G, a, b, f)
    hip = hip - [(hip[:, 0].max() + hip[:, 0].min()) / 2, 0, (hip[:, 2].max() + hip[:, 2].min()) / 2 + (0 if o.get('seat') else .0)]
    if o.get('mirror'): hip, G = mirror(hip, G)
    if o.get('still'): hip, G = rooted(hip, G, f)
    if o.get('calm') or o.get('near'): base = make(dir, 'Stand')[:2]
    if o.get('calm'): hip, G = calmer(hip, G, base, o['calm'])
    if o.get('near'): hip, G = gathered(hip, G, base, o['near'])
    if o.get('gaze'): c = turn(G[2], np.array([0, 0, 1.])).mean(0); G[3] = slerp(np.tile(axis(1, np.arctan2(c[0], c[2])), (len(hip), 1)), G[3], np.full(len(hip), o['gaze']))  # who waits looks about, but not at the sky
    if o.get('seat'): hip, G = sitting(hip, G, bool(o.get('lap')))
    for side, at, out, p, w in WAY[o['arms']] if o.get('arms') else (): b_ = .004 * np.sin(np.arange(len(hip)) / f * 2 * np.pi / 3.6)[:, None]; arm_to(G, hip, side, np.array(at) + b_ * [0, 1, .7], out, p, w)
    if not o.get('seat') and not o.get('arms'): clear(hip, G)
    if name in LOOP: # what the last steps changed must still close
        hip[-1] = hip[0]; G[:, -1] = G[:, 0]
    n = max(2, round((len(hip) - 1) / f * fps * o.get('slow', 1))) + 1; k = np.linspace(0, len(hip) - 1, n); i = np.minimum(k.astype(int), len(hip) - 2); u = k - i; G = np.stack([smooth(g) for g in G]); return hip[i] * (1 - u[:, None]) + hip[i + 1] * u[:, None], np.stack([slerp(g[i], g[i + 1], u) for g in G]), (len(hip) - 1) / f * o.get('slow', 1)
LOOP = {k for k, v in MAKE.items() if not v[4].get('once')}
if __name__ == '__main__' and sys.argv[1] == 'find':
    P, Q, fps = take(os.path.join(sys.argv[2], sys.argv[3] + '.bvh')); hip, G, feet = fit(P, Q, fps); print(sys.argv[3], len(hip), 'frames', round(len(hip) / fps, 1), 's; treads', [len(feet[h][1]) for h in (12, 16)])
    for c, a, b in best(hip, G, fps, float(sys.argv[4]), float(sys.argv[5])): p = joints(hip, G)[:, a:b]; print('  %.3f  %d-%d  %.1f s  roams %.2f m  turns %.0f deg  hands go %.2f %.2f m/s' % (c, a, b, (b - a) / fps, travel(hip[a:b]), np.degrees(np.ptp(np.unwrap(np.arctan2(*turn(G[2, a:b], np.array([0, 0, 1.]))[:, [0, 2]].T)))), *(np.linalg.norm(np.diff(p[i], axis=0), axis=1).mean() * fps for i in (6, 10))))
elif __name__ == '__main__':
    only = sys.argv[3].split(',') if len(sys.argv) > 3 else list(MAKE); out = json.load(open(sys.argv[2])) if len(sys.argv) > 3 and os.path.exists(sys.argv[2]) else {}
    for k in only: hip, G, dur = make(sys.argv[1], k); out[k] = dict(dur=round(dur, 3), n=len(hip), loop=int(k in LOOP), hip=np.round(hip, 4).tolist(), turn=np.round(np.moveaxis(G, 0, 1), 4).tolist()); print(k, len(hip), 'frames', round(dur, 1), 's')
    json.dump(out, open(sys.argv[2], 'w')); print(sum(v['n'] for v in out.values()), 'frames')
