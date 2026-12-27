"""Reads the open anatomy of MakeHuman (CC0): the base mesh, the shapes it can take, its joints, the weights of its bones and the
clothes and hair made to fit it. Metres, +Y up, +Z ahead, +X to the left of whoever it is."""
import gzip, json, os, re
import numpy as np

ROOT = os.environ.get('MH', '')
"""Where the packs were unpacked: see docs/RECURSOS.md. One folder for each, with its files in `x`."""
UNIT = 0.1
_cache = {}

def path(*p): return os.path.join(ROOT, *p)
def data(*p): return path('mpfb', 'x', 'data', *p)

class Obj:
    """A mesh as it was drawn: corners of its faces point to a place and to a spot of its picture."""
    def __init__(s, file):
        v, t, f, ft, g, grp = [], [], [], [], [], ''
        for l in open(file, encoding='utf8', errors='replace'):
            p = l.split()
            if not p: continue
            if p[0] == 'v': v.append([float(x) for x in p[1:4]])
            elif p[0] == 'vt': t.append([float(x) for x in p[1:3]])
            elif p[0] in 'go' and len(p) > 1: grp = p[1]
            elif p[0] == 'f':
                q = [c.split('/') for c in p[1:]]; f.append([int(c[0]) - 1 if int(c[0]) > 0 else len(v) + int(c[0]) for c in q]); ft.append([int(c[1]) - 1 if len(c) > 1 and c[1] else 0 for c in q]); g.append(grp)
        s.v = np.array(v) * UNIT; s.uv = np.array(t) if t else np.zeros((1, 2)); s.f = f; s.ft = ft; s.g = g
    def tris(s, keep=None):
        """Triangles as (places, spots of the picture); `keep` tells which faces."""
        a, b = [], []
        for i, (f, t) in enumerate(zip(s.f, s.ft)):
            if keep is not None and not keep(i, f): continue
            for k in range(1, len(f) - 1): a.append([f[0], f[k], f[k + 1]]); b.append([t[0], t[k], t[k + 1]])
        return np.array(a, int).reshape(-1, 3), np.array(b, int).reshape(-1, 3)

def base():
    if 'base' not in _cache: _cache['base'] = Obj(data('3dobjs', 'base.obj'))
    return _cache['base']

def target(file):
    """A shape: which points move and how far."""
    if file not in _cache:
        op = gzip.open if file.endswith('.gz') else open
        i, d = [], []
        with op(file, 'rt', encoding='utf8') as fh:
            for l in fh:
                p = l.split()
                if len(p) == 4 and p[0][0] != '#': i.append(int(p[0])); d.append([float(x) for x in p[1:]])
        _cache[file] = np.array(i, int), np.array(d, float).reshape(-1, 3) * UNIT
    return _cache[file]

def _parts(name, v):
    for p in _cache.setdefault('macro', json.load(open(data('targets', 'macrodetails', 'macro.json'))))['macrotargets'][name]['parts']:
        if p['lowest'] <= v <= p['highest']:
            k = (v - p['lowest']) / (p['highest'] - p['lowest']); return [(p['low'], 1 - k), (p['high'], k)]
    return []

def person(gender=1, age=.5, muscle=.5, weight=.5, height=.5, proportions=.5, race=(0, 0, 1), cup=.5, firm=.5, detail=None):
    """The base mesh made into somebody. gender 0 woman to 1 man; age .19 child, .5 young, 1 old; race: african, asian, caucasian; detail: {'nose/nose-width1-incr': .4}"""
    v = base().v.copy()
    def add(file, w):
        if w <= 1e-4 or not os.path.exists(file): return
        i, d = target(file); v[i] += d * w
    G, A, M, W = (_parts(n, x) for n, x in (('gender', gender), ('age', age), ('muscle', muscle), ('weight', weight))); m = lambda *p: data('targets', *p)
    s = sum(race)
    for g, gw in G:
        for a, aw in A:
            for r, rw in zip(('african', 'asian', 'caucasian'), race): add(m('macrodetails', f'{r}-{g}-{a}.target.gz'), gw * aw * rw / s)
            for u, uw in M:
                for w, ww in W:
                    k, n = gw * aw * uw * ww, f'{g}-{a}-{u}-{w}'; add(m('macrodetails', f'universal-{n}.target.gz'), k)
                    for h, hw in _parts('height', height):
                        if h: add(m('macrodetails', 'height', f'{n}-{h}.target.gz'), k * hw)
                    for p, pw in _parts('proportions', proportions):
                        if p: add(m('macrodetails', 'proportions', f'{n}-{p}.target.gz'), k * pw)
                    for c, cw in _parts('cupsize', cup):
                        for f, fw in _parts('firmness', firm): add(m('breast', f'{n}-{c}-{f}.target.gz'), k * cw * fw)
    for n, w in (detail or {}).items():
        f = m(n + '.target.gz')
        if not os.path.exists(f): raise FileNotFoundError(n)
        add(f, w)
    return v

def joints(v):
    """Middle of the little cubes that mark each joint."""
    if 'cubes' not in _cache:
        g = json.load(open(data('mesh_metadata', 'basemesh_vertex_groups.json'))); _cache['cubes'] = {k[6:]: np.concatenate([np.arange(a, b + 1) for a, b in r]) for k, r in g.items() if k.startswith('joint-')}
    return {k: v[i].mean(0) for k, i in _cache['cubes'].items()}

def group(name):
    g = _cache.setdefault('groups', json.load(open(data('mesh_metadata', 'basemesh_vertex_groups.json')))); return np.concatenate([np.arange(a, b + 1) for a, b in g[name]])

def weights():
    """Weight of every bone of the rig on every point, bones by name."""
    if 'w' not in _cache:
        w = json.load(open(data('rigs', 'standard', 'weights.game_engine.json')))['weights']; names = list(w); W = np.zeros((len(base().v), len(names)))
        for k, n in enumerate(names):
            for i, x in w[n]: W[i, k] = x
        W /= np.maximum(W.sum(1, keepdims=True), 1e-9); _cache['w'] = names, W
    return _cache['w']

class Clothes:
    """Something made to be worn: it follows the body it is put on, point by point."""
    def __init__(s, folder):
        f = [n for n in os.listdir(folder) if n.endswith('.mhclo')][0]; s.dir = folder; s.name = f[:-6]; ref, wt, off, s.scale, s.hide, s.mat, obj, mode = [], [], [], {}, set(), None, None, ''
        for l in open(os.path.join(folder, f), encoding='utf8', errors='replace'):
            p = l.split()
            if not p or p[0][0] == '#': continue
            if p[0] == 'verts': mode = 'v'; continue
            if p[0] == 'delete_verts': mode = 'd'; continue
            if p[0] in ('x_scale', 'y_scale', 'z_scale'): s.scale['xyz'.index(p[0][0])] = int(p[1]), int(p[2]), float(p[3]); continue
            if p[0] == 'obj_file': obj = p[1]; continue
            if p[0] == 'material': s.mat = ' '.join(p[1:]); continue
            if mode == 'v' and re.match(r'^-?\d', p[0]):
                if len(p) == 1: ref.append([int(p[0])] * 3); wt.append([1, 0, 0]); off.append([0, 0, 0])
                else: ref.append([int(x) for x in p[:3]]); wt.append([float(x) for x in p[3:6]]); off.append([float(x) for x in p[6:9]] if len(p) >= 9 else [0, 0, 0])
            elif mode == 'd':
                i = 0
                while i < len(p):
                    if i + 2 < len(p) and p[i + 1] == '-': s.hide.update(range(int(p[i]), int(p[i + 2]) + 1)); i += 3
                    elif p[i].isdigit(): s.hide.add(int(p[i])); i += 1
                    else: break
            elif mode == 'v': mode = ''
        s.ref, s.wt, s.off = np.array(ref), np.array(wt), np.array(off); s.obj = Obj(os.path.join(folder, obj)); assert len(s.ref) == len(s.obj.v), (s.name, len(s.ref), len(s.obj.v))
    def fit(s, body):
        """Its points once worn by this body."""
        k = np.array([abs(body[s.scale[c][0], c] - body[s.scale[c][1], c]) / (s.scale[c][2] * UNIT) if c in s.scale else 1 for c in range(3)])
        return (body[s.ref] * s.wt[..., None]).sum(1) + s.off * UNIT * k
    def carry(s, a):
        """Anything known of each point of the body, taken over by what is worn on it."""
        w = np.clip(s.wt, 0, None); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9); return (a[s.ref] * w.reshape(w.shape + (1,) * (a.ndim - 1))).sum(1)
    def picture(s, key='diffuseTexture'):
        for l in open(os.path.join(s.dir, s.mat), encoding='utf8', errors='replace') if s.mat else []:
            p = l.split(None, 1)
            if p and p[0] == key: return os.path.join(s.dir, os.path.basename(p[1].strip()))

def find(pack, name):
    """Folder of a garment by part of its name."""
    all = [d for d, _, f in os.walk(path(pack, 'x')) if any(n.endswith('.mhclo') for n in f)]; own = lambda d: os.path.basename(d)
    for ok in (lambda n: n == name, lambda n: n.endswith('_' + name), lambda n: name in n):
        for d in all:
            if ok(own(d)): return d
    raise FileNotFoundError(f'{pack}: {name}')
def clothes(pack, name):
    k = pack + '/' + name
    if k not in _cache: _cache[k] = Clothes(find(pack, name))
    return _cache[k]
