"""From a body as MakeHuman leaves it standing to the skeleton of the game.

The mesh is drawn with the arms half way down, and that is how it has to look when the bones put it back there: each point is
taken to the rest pose (arms straight out) by the inverse of the very matrices that will move it."""
import numpy as np
import mh

BONES = 'hips spine chest head upperarmL lowerarmL handL slotL upperarmR lowerarmR handR slotR upperlegL lowerlegL footL toesL upperlegR lowerlegR footR toesR'.split()
I = {b: i for i, b in enumerate(BONES)}
_J = dict(hips=[0, .93, 0], spine=[0, 1.05, 0], chest=[0, 1.22, 0], head=[0, 1.56, 0], upperarm=[.185, 1.47, -.01], lowerarm=[.465, 1.47, -.01], hand=[.735, 1.47, 0], slot=[.8, 1.434, 0], upperleg=[.095, .94, 0], lowerleg=[.1, .5, .01], foot=[.1, .095, -.02], toes=[.105, .03, .115])
REST = np.array([np.array(_J[b] if b in _J else _J[b[:-1]]) * ([-1, 1, 1] if b[-1] == 'R' else [1, 1, 1]) for b in BONES], float)
PARENT = [-1, 0, 1, 2, 2, 4, 5, 6, 2, 8, 9, 10, 0, 12, 13, 14, 0, 16, 17, 18]
SLOPE = .032
"""How far a shoulder comes down with its arm: the same as in figure.ts."""

unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(v, float) - a) / (b - a), 0, 1))
def frame(x, y):
    """A turn whose first column is x and whose second lies towards y."""
    x = unit(np.asarray(x, float)); z = unit(np.cross(x, y)); return np.stack([x, np.cross(z, x), z], 1)
def turn(axis, a):
    x, y, z = unit(np.asarray(axis, float)); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
def least(a, b):
    """The shortest turn from one direction to another."""
    a, b = unit(np.asarray(a, float)), unit(np.asarray(b, float)); c = np.cross(a, b); l = np.linalg.norm(c); return np.eye(3) if l < 1e-9 else turn(c, np.arctan2(l, a @ b))

def trunk(y):
    """Shares of the breastbone, the waist and the hips by height."""
    c, h = smooth(1.1, 1.26, y), smooth(1.06, .95, y); return np.stack([(1 - c) * h, (1 - c) * (1 - h), c], -1)

class Stand:
    """A body on its feet, `tall` metres high, and the way from there to the rest pose."""
    def __init__(s, v, tall=1.8, slim=1.):
        s.raw = v; low = v[:13380, 1].min(); s.k = tall / (v[:13380, 1].max() - low); s.low = low; s.v = s.put(v); J = {n: p for n, p in mh.joints(s.v).items()}; s.J = J; s.tall = tall
        s.rest = REST.copy(); s.rest[[I['upperarmL'], I['upperarmR'], I['upperlegL'], I['upperlegR']], 0] *= slim
        for L in 'LR':
            for a, b in (('upperarm', 'lowerarm'), ('lowerarm', 'hand'), ('hand', 'slot')): s.rest[I[b + L]] = s.rest[I[a + L]] + REST[I[b + L]] - REST[I[a + L]]
            for a, b in (('upperleg', 'lowerleg'), ('lowerleg', 'foot'), ('foot', 'toes')): s.rest[I[b + L]] = s.rest[I[a + L]] + REST[I[b + L]] - REST[I[a + L]]
        T, n = s.rest, len(BONES); D = np.tile(np.eye(3), (n, 1, 1)); Q = T.copy(); src = T.copy(); src[I['chest']] = [0, 1.22, 0]
        for L, l, m in (('L', 'l-', 1), ('R', 'r-', -1)):
            sh, el, wr = J[l + 'shoulder'], J[l + 'elbow'], J[l + 'hand']; u, f = unit(el - sh), unit(wr - el); hinge = unit(np.cross(u, f)) * m; X = np.array([m, 0, 0.])
            up = lambda x: frame(x * m, -hinge)  # in the rest pose the elbow closes forwards, round a line that points down
            D[I['upperarm' + L]] = up(u); D[I['lowerarm' + L]] = up(f); mid, ind, pin = J[l + 'finger-3-1'], J[l + 'finger-2-1'], J[l + 'finger-5-1']; h = unit(mid - wr); z = ind - pin; y = np.cross(z, h) * m
            D[I['hand' + L]] = D[I['slot' + L]] = frame(h * m, y); k = np.clip((.1 - u[1]) / .9, 0, 1); a = I['upperarm' + L]; Q[a] = T[a] + [-.35 * m * SLOPE * k, -SLOPE * k, 0]
            Q[a + 1] = Q[a] + D[a] @ (T[a + 1] - T[a]); Q[a + 2] = Q[a + 1] + D[a + 1] @ (T[a + 2] - T[a + 1]); Q[a + 3] = Q[a + 2] + D[a + 2] @ (T[a + 3] - T[a + 2]); src[a], src[a + 1], src[a + 2] = sh, el, wr
            hp, kn, an = J[l + 'upper-leg'], J[l + 'knee'], J[l + 'ankle']; b = I['upperleg' + L]; D[b] = least(T[b + 1] - T[b], kn - hp); D[b + 1] = least(T[b + 2] - T[b + 1], an - kn); fw = J[l + 'foot-1'] - an if l + 'foot-1' in J else np.array([0, 0, 1.])
            tz = T[b + 3] - T[b + 2]; D[b + 2] = D[b + 3] = turn([0, 1, 0], np.arctan2(fw[0], fw[2]) - np.arctan2(tz[0], tz[2])); Q[b + 1] = Q[b] + D[b] @ (T[b + 1] - T[b]); Q[b + 2] = Q[b + 1] + D[b + 1] @ (T[b + 2] - T[b + 1]); Q[b + 3] = Q[b + 2] + D[b + 2] @ (T[b + 3] - T[b + 2]); src[b], src[b + 1], src[b + 2] = hp, kn, an
        s.D, s.Q = D, Q
        # each bone brings its own stretch of the body over to where the game has it: a matter of a centimetre or two
        A, t = np.tile(np.eye(3), (n, 1, 1)), np.zeros((n, 3))
        for L in 'LR':
            for a, b in (('upperarm', 'lowerarm'), ('lowerarm', 'hand'), ('upperleg', 'lowerleg'), ('lowerleg', 'foot')):
                i, j = I[a + L], I[b + L]; e, q = src[j] - src[i], Q[j] - Q[i]
                if b == 'foot': q = q + [0, src[j][1] - Q[j][1], 0]  # the sole stays on the ground, wherever the ankle turns
                d = unit(e); A[i] = least(e, q) @ (np.eye(3) + (np.linalg.norm(q) / np.linalg.norm(e) - 1) * np.outer(d, d)); t[i] = Q[i] - A[i] @ src[i]
            i = I['hand' + L]; t[i] = t[i + 1] = Q[i] - src[i]; i = I['foot' + L]; t[i] = t[i + 1] = [Q[i][0] - src[i][0], 0, Q[i][2] - src[i][2]]
        s.A, s.t = A, t; hip, sho = (src[I['upperlegL']] + src[I['upperlegR']]) / 2, (src[I['upperarmL']] + src[I['upperarmR']]) / 2; s.up = [0, hip[1], sho[1], tall], [0, Q[I['upperlegL']][1], Q[I['upperarmL']][1], tall + (Q[I['upperarmL']][1] - sho[1]) * .6]
        s.fore = [hip[1], sho[1]], [Q[I['upperlegL']][2] - hip[2], Q[I['upperarmL']][2] - sho[2]]; s.wide = 1 - (1 - Q[I['upperarmL']][0] / src[I['upperarmL']][0]) * .6
    def put(s, p): return (np.asarray(p) - [0, s.low, 0]) * s.k
    def core(s, p):
        """Trunk and head go up and down with their joints. Hair stands above the head: it goes up with it."""
        y = p[:, 1]; w = 1 + (s.wide - 1) * smooth(1.6, 1.42, y); return np.stack([p[:, 0] * w, np.interp(y, *s.up) + np.maximum(y - s.up[0][-1], 0), p[:, 2] + np.interp(y, *s.fore)], 1)
    def pose(s, p, W):
        """Places of a standing body moved to where the bones of the game stand like it."""
        n = np.einsum('nb,nbk->nk', W, np.einsum('bij,nj->nbi', s.A, p) + s.t[None]); c = W[:, :4].sum(1, keepdims=True); lost = np.einsum('nb,nbk->nk', W[:, :4], np.einsum('bij,nj->nbi', s.A[:4], p) + s.t[None, :4]); return n - lost + c * s.core(p)
    def back(s, p, W, dirs=()):
        """The rest pose of those places, and of directions at them."""
        M = np.einsum('nb,bij->nij', W, s.D); o = np.einsum('nb,bk->nk', W, s.Q - np.einsum('bij,bj->bi', s.D, s.rest)); N = np.linalg.inv(M); return [np.einsum('nij,nj->ni', N, p - o)] + [unit(np.einsum('nij,nj->ni', N, d)) for d in dirs]
    def forth(s, p, W): return np.einsum('nb,bij,nj->ni', W, s.D, p) + np.einsum('nb,bk->nk', W, s.Q - np.einsum('bij,bj->bi', s.D, s.rest))

def shares(names, W, y=None):
    """Weights of the rig of MakeHuman told as those of the game's; `y`: height of each point as the game has it, for the trunk."""
    out = np.zeros((len(W), len(BONES))); g = {}
    for i, n in enumerate(names):
        q, L = n.rsplit('_', 1) if n[-2:] in ('_l', '_r') else (n, ''); L = {'l': 'L', 'r': 'R', '': ''}[L]; q = q.rstrip('0123456789').rstrip('_')
        b = {'upperarm': 'upperarm', 'lowerarm': 'lowerarm', 'hand': 'hand', 'thumb': 'hand', 'index': 'hand', 'middle': 'hand', 'ring': 'hand', 'pinky': 'hand', 'thigh': 'upperleg', 'calf': 'lowerleg', 'foot': 'foot', 'ball': 'toes'}.get(q)
        if b: out[:, I[b + L]] += W[:, i]
        else: g.setdefault('head' if q in ('head', 'neck') else 'trunk', []).append(i)
    hd = W[:, [i for i in g['head'] if names[i].startswith('head')]].sum(1); nk = W[:, [i for i in g['head'] if names[i].startswith('neck')]].sum(1); tr = W[:, g['trunk']].sum(1)
    out[:, 3] = hd + nk * .5; share = trunk(y if y is not None else np.full(len(W), 1.3)); out[:, :3] += tr[:, None] * share; out[:, 2] += nk * .5; return out / np.maximum(out.sum(1, keepdims=True), 1e-9)

def three(W):
    """No more than three bones to a point."""
    o = np.argsort(-W, 1); W = W.copy(); np.put_along_axis(W, o[:, 3:], 0, 1); W[W < .012] = 0; return W / W.sum(1, keepdims=True)
