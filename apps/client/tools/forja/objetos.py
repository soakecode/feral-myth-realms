# Runs inside Blender: photographs weapons, goods and signs of power for the menus.  blender -b -P objetos.py -- <models> <out> <cache> [name ...]
import base64, json, math, random, sys, time
from pathlib import Path
import bpy, bmesh, numpy as np
from mathutils import Matrix, Vector, Euler

mod, out, cache, *want = sys.argv[sys.argv.index('--') + 1:]; mod, out, cache = Path(mod), Path(out), Path(cache); bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; C = S.cycles; C.samples = 20; C.use_denoising = True; C.max_bounces = 4; S.render.film_transparent = True; S.view_settings.view_transform = 'Standard'; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.use_persistent_data = False
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; nt = W.node_tree; bg = next(n for n in nt.nodes if n.type == 'BACKGROUND'); tc, sp, mr, cr = (nt.nodes.new('ShaderNode' + t) for t in ('TexCoord', 'SeparateXYZ', 'MapRange', 'ValToRGB')); nt.links.new(tc.outputs['Generated'], sp.inputs[0]); mr.inputs[1].default_value = -1; nt.links.new(sp.outputs[1], mr.inputs[0]); nt.links.new(mr.outputs[0], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0]); E = cr.color_ramp.elements; E[0].color = (.03, .026, .024, 1); E[1].color = (.75, .82, .95, 1); e = E.new(.6); e.color = (.16, .17, .20, 1)
def light(loc, size, power, col): l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; l.color = col; o = bpy.data.objects.new('l', l); S.collection.objects.link(o); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
light((-3, 4, 4), (2.4, 1.2), 400, (1, .92, .82)); light((4, 2, .6), (.8, 4), 230, (.55, .74, 1)); light((-3.6, -2.6, 1.2), (.6, 3), 110, (1, .42, .18))
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); co.location = (0, 0, 9); S.camera = co
MATS = {}
def mat(col, metal=0., rough=.5, glow=0., alpha=1., bump=0., scale=30., glass=0., vcol=False):
    k = (tuple(col), metal, rough, glow, alpha, bump, scale, glass, vcol)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new('m'); m.use_nodes = True; N = m.node_tree; b = next(n for n in N.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough; b.inputs['Alpha'].default_value = alpha
    if glow: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = glow
    if glass: b.inputs['Transmission Weight'].default_value = glass
    if bump:
        n = N.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 6; q = N.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value = bump; q.inputs['Distance'].default_value = .03; N.links.new(n.outputs[0], q.inputs['Height']); N.links.new(q.outputs[0], b.inputs['Normal'])
        x = N.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = .7; sk = [s for s in x.inputs if s.type == 'RGBA']; sk[0].default_value = (*col, 1); r = N.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .32; r.color_ramp.elements[0].color = (.35, .33, .32, 1); r.color_ramp.elements[1].position = .66; N.links.new(n.outputs[0], r.inputs[0]); N.links.new(r.outputs[0], sk[1])
        if vcol: v = N.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'c'; N.links.new(v.outputs[0], sk[0])
        N.links.new(next(s for s in x.outputs if s.type == 'RGBA'), b.inputs['Base Color'])
    MATS[k] = m; return m
STEEL = lambda: mat((.42, .43, .45), 1, .26, bump=.12, scale=14); DARK = lambda: mat((.06, .062, .07), 1, .4, bump=.2, scale=20); GOLD = lambda: mat((.86, .52, .16), 1, .24, bump=.06, scale=12); WOOD = lambda: mat((.20, .095, .038), 0, .6, bump=.35, scale=11); BARK = lambda: mat((.10, .062, .036), 0, .85, bump=.9, scale=9); ROCK = lambda: mat((.09, .088, .09), 0, .8, bump=.9, scale=5)
def EM(c, g=6.): return mat(c, 0, .3, g * .42)
OB = []
def add(me, *ms, M=None): o = bpy.data.objects.new('o', me); S.collection.objects.link(o); [me.materials.append(m) for m in ms]; o.matrix_world = M or Matrix(); OB.append(o); return o
def place(M):
    for o in OB: o.matrix_world = M @ o.matrix_world
def T(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1.): return Matrix.Translation((x, y, z)) @ Euler([math.radians(a) for a in (rx, ry, rz)]).to_matrix().to_4x4() @ (Matrix.Diagonal((*s, 1)) if isinstance(s, tuple) else Matrix.Scale(s, 4))
def raw(pos, tri, smooth=None, cols=None, mats=None, mi=None):
    me = bpy.data.meshes.new('m'); me.vertices.add(len(pos)); me.vertices.foreach_set('co', np.asarray(pos, 'f4').ravel()); f = np.asarray(tri, 'i4'); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype='i4')); me.update(calc_edges=True); me.validate(); return me
def prim(fn, m, M=None, smooth=True, bevel=0., **k):
    b = bmesh.new(); getattr(bmesh.ops, 'create_' + fn)(b, **k)
    if bevel: bmesh.ops.bevel(b, geom=b.edges[:], offset=bevel, segments=2, affect='EDGES', profile=.6)
    me = bpy.data.meshes.new('m'); b.to_mesh(me); b.free(); o = add(me, m, M=M); [setattr(p, 'use_smooth', smooth) for p in me.polygons]; return o
def lathe(prof, m, M=None, n=48, smooth=True):
    """Turned about Y: [radius, height]."""
    V, F = [], []; k = len(prof)
    for i in range(n): a = i / n * math.tau; V += [(math.cos(a) * r, y, math.sin(a) * r) for r, y in prof]
    for i in range(n):
        for j in range(k - 1): a, b = i * k + j, (i + 1) % n * k + j; F += [(a, a + 1, b + 1), (a, b + 1, b)]
    me = raw(V, F); [setattr(p, 'use_smooth', smooth) for p in me.polygons]; return add(me, m, M=M)
def sweep(pts, rad, m, M=None, n=20):
    V, F = [], []; P = [Vector(p) for p in pts]; up = Vector((0, 0, 1))
    for i, p in enumerate(P): t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); x = t.cross(up).normalized(); y = x.cross(t); V += [tuple(p + (x * math.cos(j / n * math.tau) + y * math.sin(j / n * math.tau)) * rad[i]) for j in range(n)]
    for i in range(len(P) - 1):
        for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; F += [(a, b, b + n), (a, b + n, a + n)]
    me = raw(V, F); [setattr(p, 'use_smooth', True) for p in me.polygons]; return add(me, m, M=M)
def crystal(m, M, l=1., r=.2): return prim('cone', m, M @ T(0, l * .5, 0, -90) , False, cap_ends=True, segments=6, radius1=r, radius2=r * .05, depth=l)
def rock(m, M, seed=1, r=1., k=.28):
    b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=3, radius=r); random.seed(seed); C_ = [Vector((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 1))).normalized() for _ in range(13)]
    for v in b.verts:
        d = v.co.normalized(); v.co = d * r * min([1.] + [(1 - k * (.5 + .5 * ((i * 7) % 5) / 4)) / max(.2, d.dot(c)) for i, c in enumerate(C_) if d.dot(c) > .5])
    me = bpy.data.meshes.new('m'); b.to_mesh(me); b.free(); return add(me, m, M=M)

def focus(id):
    d = json.loads((mod / f'{id}.json').read_text()); P = np.array(d['pos'], 'f4').reshape(-1, 3); c = np.array(d['col'], 'f4'); K = {}; mi = np.zeros(len(c), 'i4')
    for i, q in enumerate(map(tuple, c)): mi[i] = K.setdefault(q, len(K))
    u, inv = np.unique(np.round(P * 20000).astype('i4'), axis=0, return_inverse=True); me = raw(u / 20000, inv.reshape(-1, 3)); TINT = dict(colmillo=(1, .32, .06), enjambre=(.12, .62, 1), trueno=(1, .62, .16), rugido=(1, .2, .04), ojo=(.62, .25, 1), aliento=(.16, 1, .42))[id]; ms = []
    for q in K: r, g, b, e, ro, me_ = q; ms.append(mat(TINT, 0, .2, 1.5 + e * .3) if e else mat((r * r, g * g, b * b), me_, ro, bump=.10 if me_ else .3, scale=160))
    o = add(me, *ms); me.polygons.foreach_set('material_index', mi[:len(me.polygons)]); bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=.6); o.select_set(False); o.matrix_world = Matrix(((0, 0, -1, 0), (0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 0, 1))) @ o.matrix_world   # muzzle to the left, seen from its side

SCALE = {2: 3.2, 3: 2, 4: 2.5, 5: 2, 6: 1.1, 7: 1.5, 12: 1.4, 13: 1}
def work(id):
    d = json.loads((mod / f'{id}.json').read_text()); P = np.array(d['pos'], 'f4').reshape(-1, 3); F = np.array(d['idx']).reshape(-1, 3); F = F[(F[:, 0] != F[:, 1])]; L = np.array(d['layer']); n = len(P); L = L.reshape(n, -1)[:, 0]; q = np.array(d['tint'], 'f4').reshape(n, -1) / 140; q = q[:, :3] if q.shape[1] >= 3 else np.repeat(q[:, :1], 3, 1); base = {6: (.13, .082, .048), 7: (.27, .145, .062), 13: (.13, .13, .14), 12: (.42, .34, .22), 4: (.2, .19, .18)}
    y = P[F].min(1)[:, 1]; F = F[y > -.7]
    for l in np.unique(L[F[:, 0]]):
        f = F[L[F[:, 0]] == l]; u, inv = np.unique(f, return_inverse=True); me = raw(P[u], inv.reshape(-1, 3)); a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([q[u] * np.array(base.get(int(l), (.2, .2, .2))), np.ones((len(u), 1))], 1).astype('f4').ravel()); add(me, mat((.5, .5, .5), 1. if l == 13 else 0., .45 if l == 13 else .75, bump=.4, scale=7, vcol=True))
def cast(name, M=None):
    d = json.loads((cache / f'{name}.json').read_text()); A = lambda k: np.frombuffer(base64.b64decode(d[k]['b']), d[k]['t'].replace('Array', '').lower()); P = A('pos').reshape(-1, 3).astype('f8'); F = A('idx').reshape(-1, 3).astype('i4'); z = d['size']; c = A('color').reshape(z, z, 4)[..., :3].astype('f4') / 255; P = P - (P.min(0) + P.max(0)) / 2; me = raw(P, F); uv = me.uv_layers.new(); U = A('uv').reshape(-1, 2); uv.data.foreach_set('uv', U[F.ravel()[:len(me.loops)]].astype('f4').ravel())
    i = bpy.data.images.new(name, z, z); q = np.ones((z, z, 4), 'f4'); q[..., :3] = c; i.pixels.foreach_set(q.ravel()); i.update(); m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree; b = next(n for n in N.nodes if n.type == 'BSDF_PRINCIPLED'); t = N.nodes.new('ShaderNodeTexImage'); t.image = i; N.links.new(t.outputs[0], b.inputs['Base Color'])
    mt = A('mat'); fm = mt[F[:, 0]][:len(me.polygons)]; m2 = m.copy(); b2 = next(n for n in m2.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b2.inputs['Metallic'].default_value = 1; b2.inputs['Roughness'].default_value = .3; b.inputs['Roughness'].default_value = .65; o = add(me, m, m2, M=M); me.polygons.foreach_set('material_index', (fm == 2).astype('i4')); [setattr(p, 'use_smooth', True) for p in me.polygons]; return o
UPZ = T(rx=-90)   # what stood along Z stands upright

# ---- pictures: what to build, and size in pixels ----
def flask(): 
    lathe([(0, -.9), (.62, -.86), (.86, -.5), (.80, -.05), (.34, .36), (.27, .52), (.27, .80), (.40, .84), (.40, .95), (.24, .95), (.2, .5), (.0, .5)], mat((.9, .12, .06), 0, .08, .9, glass=.25)); lathe([(.0, .84), (.21, .84), (.24, 1.2), (.17, 1.27), (0, 1.27)], mat((.36, .2, .1), 0, .8, bump=.5, scale=9)); [lathe([(r, y - .06), (r + .06, y), (r, y + .06), (r - .05, y)], DARK()) for r, y in ((.30, .56), (.86, -.42))]; [sweep([(math.cos(a) * r, y, math.sin(a) * r) for r, y in ((.33, .56), (.60, .2), (.88, -.1), (.90, -.42))], [.045] * 4, DARK(), n=8) for a in (.6, 1.57, 2.54)]; place(T(rz=-12))
def coins():
    random.seed(4)
    for x, z, n in ((-.5, 0, 4), (.45, .3, 6), (0, -.6, 3), (-.05, .8, 2)):
        for i in range(n): prim('cone', GOLD(), T(x + random.uniform(-.05, .05), i * .15 - .5, z, -90, 0, random.uniform(0, 90)), bevel=.018, cap_ends=True, segments=28, radius1=.42, radius2=.42, depth=.13)
    prim('cone', GOLD(), T(.0, .0, 1.05, -28, 14, 8), bevel=.02, cap_ends=True, segments=32, radius1=.44, radius2=.44, depth=.12); place(T(rx=32))
def logs():
    for x, y, z in ((-.46, -.3, 0), (.46, -.3, .05), (0, .46, .02)):
        prim('cone', BARK(), T(x, y, z, 0, 0, 0), cap_ends=True, segments=22, radius1=.44, radius2=.45, depth=2.2); prim('cone', mat((.46, .27, .12), 0, .7, bump=.4, scale=16), T(x, y, z + 1.11), cap_ends=True, segments=22, radius1=.40, radius2=.38, depth=.04)
    place(T(rx=24, ry=-36))
def ingots():
    def bar(M): o = prim('cube', mat((.30, .32, .36), 1, .32, bump=.25, scale=6), M @ T(s=(1.7, .42, .62)), bevel=.05, size=1); [setattr(v, 'co', Vector((v.co.x * .84, v.co.y, v.co.z * .72))) for v in o.data.vertices if v.co.y > 0]
    bar(T(0, -.3, -.4)); bar(T(0, -.3, .4)); bar(T(.05, .14, 0, 0, 8, 0)); place(T(rx=30, ry=-32))
def ring():
    pts = [(math.cos(a) * .72, math.sin(a) * .72 - .25, 0) for a in np.linspace(0, math.tau, 65)]; sweep(pts, [.13 + .05 * max(0, math.sin(a)) for a in np.linspace(0, math.tau, 65)], GOLD()); prim('icosphere', mat((.62, .02, .015), 0, .05, .7, glass=.4), T(0, .74, .02, 20, 30, 0, (.34, .30, .34)), False, subdivisions=1, radius=1); [sweep([(math.cos(a) * .2, .48, math.sin(a) * .2), (math.cos(a) * .36, .70, math.sin(a) * .36), (math.cos(a) * .24, .96, math.sin(a) * .24)], [.07, .06, .015], GOLD(), n=8) for a in np.arange(4) * math.pi / 2 + .5]; place(T(rx=22, ry=-34, rz=-14))
def amulet():
    a = np.linspace(-.32, math.pi + .32, 50); sweep([(math.cos(t) * .74, math.sin(t) * .74 + .3, 0) for t in a], [.035] * 50, DARK()); lathe([(.36, -.07), (.47, 0), (.36, .07), (.28, 0), (.36, -.07)], GOLD(), T(0, -.46, 0, 90)); prim('icosphere', mat((.03, .30, .62), 0, .05, .8, glass=.4), T(0, -.46, .02, s=(.31, .31, .16)), False, subdivisions=2, radius=1)
    for k in range(3): sweep([(-.2 + .2 * k, -.88 + abs(k - 1) * .08, 0), (-.24 + .24 * k, -1.1, .03), (-.17 + .17 * k, -1.3 + abs(k - 1) * .14, .06)], [.07, .06, .005], mat((.72, .62, .44), 0, .45, bump=.2, scale=12), n=10)
def helm(): cast('wolfHelm', T(s=4.6)); place(T(rx=8, ry=-28))
def crossed(name, a=38, s=1.): cast(name, T(rz=a) @ UPZ @ T(s=s)); cast(name, T(rz=-a, z=.25) @ Matrix.Scale(-1, 4, (1, 0, 0)) @ UPZ @ T(s=s))
def one(name, rz, ry=0, s=1.): return lambda: cast(name, T(rz=rz) @ T(ry=ry) @ UPZ @ T(s=s))
def bash(): cast('shield', T(ry=-30, rx=6) @ T(rx=90, s=2.2)); [sweep([(-1.7 - k * .1, y, -.6), (-.7, y * .9, -.3)], [.004, .05], EM((1, .5, .16), 7)) for k, y in enumerate((.55, .0, -.55))]
def horn():
    a = np.linspace(0, 1, 40); pts = [(-1 + 2.0 * t, -.55 + 1.5 * t * t - .35 * math.sin(t * 3.1), 0) for t in a]; sweep(pts, [.05 + .40 * t ** 1.5 for t in a], mat((.50, .36, .20), 0, .38, bump=.25, scale=5)); [sweep([pts[i - 1], pts[i], pts[min(39, i + 1)]], [.05 + .40 * (i / 39) ** 1.5 + .035] * 3, GOLD()) for i in (3, 14, 27, 38)]; [sweep([(1.0 + r * math.cos(t), 1.02 + r * math.sin(t), 0) for t in np.linspace(-.1, 1.5, 16)], [.035 * math.sin(math.pi * i / 15) + .002 for i in range(16)], EM((1, .56, .2), 7), n=8) for r in (.5, .75, 1.0)]; place(T(ry=-16))
def leap(): cast('wolfHelm', T(0, .2, .5, 14, 0, 0, 3.7)); [sweep([(math.sin(t) * r, -1.0 + .32 * math.cos(t) * -1, math.cos(t) * r) for t in np.linspace(-1.5, 1.5, 24)], [.045 * math.sin(math.pi * i / 23) + .002 for i in range(24)], EM((.22, .52, 1), 8), n=8) for r in (.8, 1.15)]
def whirl(): crossed('axe', 48, 1.9); [sweep([(math.cos(t) * r, math.sin(t) * r, -.5) for t in np.linspace(p, p + 2.3, 30)], [.075 * (i / 29) ** 1.5 + .002 for i in range(30)], EM((1, .24, .06), 7), n=8) for p in (0, math.tau / 3, 2 * math.tau / 3) for r in (1.12,)]
def blood(): 
    lathe([(0, -1), (.42, -.90), (.68, -.6), (.74, -.26), (.60, .14), (.34, .56), (.12, .95), (0, 1.25)], mat((.55, .008, .006), 0, .06, .25)); lathe([(0, -.24), (.12, -.2), (.18, -.08), (.1, .1), (0, .26)], mat((.55, .008, .006), 0, .06, .25), T(.86, -.55, .1)); lathe([(0, -.24), (.12, -.2), (.18, -.08), (.1, .1), (0, .26)], mat((.55, .008, .006), 0, .06, .25), T(-.8, .1, -.1, s=.8))
def quake():
    random.seed(3)
    for k in range(9): a = k / 9 * math.tau + .2; crystal(ROCK(), T(math.cos(a) * .55, -.75 + .1 * math.sin(a), math.sin(a) * .35, 0, 0, -math.cos(a) * 46) @ T(ry=k * 40), 1.0 + .35 * ((k * 3) % 4) / 3, .27)
    prim('icosphere', EM((1, .22, .03), 9), T(0, -.72, .1, s=(.95, .13, .5)), subdivisions=3, radius=1); cast('maul', T(0, .42, .5, 0, 0, 196) @ UPZ @ T(s=1.25))
def nova():
    I = mat((.42, .72, .98), 0, .07, .55, glass=.35)
    for k in range(6): crystal(I, T(rz=k * 60) @ T(0, .16, 0), 1.12, .17); crystal(I, T(rz=k * 60 + 30) @ T(0, .1, .1), .62, .14); [crystal(I, T(rz=k * 60) @ T(0, .55, 0) @ T(rz=s * 52), .36, .07) for s in (-1, 1)]
    prim('icosphere', EM((.4, .8, 1), 5), T(s=.2), False, subdivisions=1, radius=1)
def meteor():
    rock(mat((.05, .036, .032), 0, .85, bump=1., scale=4), T(-.38, -.38, .2), 5, .62); rock(EM((1, .20, .02), 7), T(-.37, -.37, .1), 5, .59)
    random.seed(8)
    for k in range(17): u = (k - 8) / 8; l = 1.55 - abs(u) * .8 + random.uniform(-.2, .2); crystal(EM((1, .16 + .34 * (1 - abs(u)), .02), 5), T(-.38 - u * .34, -.38 + u * .34, -.4 + .1 * (k % 3), 0, 0, -45 + u * 9), l, .17)
def step():
    B = (.24, .34, 1); [sweep([(math.cos(t) * r * .62, math.sin(t) * r, z) for t in np.linspace(p, p + 5.2, 60)], [.07 * math.sin(math.pi * i / 59) + .004 for i in range(60)], EM(B, 7), n=8) for r, p, z in ((1.12, 0, 0), (.9, 2, -.1), (.68, 4, -.2))]; prim('icosphere', mat((.02, .02, .10), 0, .3, 1.5), T(0, 0, -.4, s=(.58, .96, .05)), subdivisions=3, radius=1); [crystal(mat((.4, .5, 1), 0, .08, 1.6), T(math.cos(a) * .72, math.sin(a) * 1.15, .2, 0, 0, math.degrees(a) - 90), .3, .06) for a in np.arange(8) * math.tau / 8 + .2]
def pick(): sweep([(-1.0, .42, 0), (-.55, .78, 0), (0, .9, 0), (.55, .78, 0), (1.0, .42, 0)], [.01, .10, .15, .10, .01], STEEL()); sweep([(0, 1.08, 0), (0, 0, 0), (0, -1.15, 0)], [.075, .07, .085], WOOD()); prim('cube', DARK(), T(0, .9, 0, s=(.34, .30, .30)), bevel=.03, size=1); place(T(rz=-34, ry=12))
def shell(c): return lambda: (lathe([(0, -1), (.30, -1), (.33, -.95), (.33, -.86), (.27, -.82), (.27, -.76), (.32, -.72), (.32, .18), (.24, .34), (0, .34)], GOLD()), crystal(mat(c, 0, .12, 2.6), T(0, .28, 0), .78, .24))
def spent(): lathe([(0, -1), (.30, -1), (.33, -.95), (.33, -.86), (.27, -.82), (.27, -.76), (.32, -.72), (.32, .18), (.24, .34), (.2, .3), (0, -.4)], mat((.05, .045, .04), 1, .5))
def boots(): [ (sweep([(x, 1.0, 0), (x, .2, 0), (x, -.42, 0)], [.34, .27, .26], mat((.10, .052, .028), 0, .6, bump=.35, scale=10)), sweep([(x, -.46, -.15), (x, -.5, .3), (x, -.56, .75), (x, -.6, .95)], [.27, .27, .22, .08], mat((.10, .052, .028), 0, .6, bump=.35, scale=10)), sweep([(x, .98, 0), (x, .8, 0)], [.40, .38], mat((.42, .34, .24), 0, .95, bump=1, scale=22))) for x in (-.42, .42)]; place(T(rx=18, ry=-48))
def bannerf():
    sweep([(-.6, 1.3, 0), (-.6, -1.3, 0)], [.05, .06], WOOD()); lathe([(0, 0), (.1, .06), (0, .34)], GOLD(), T(-.6, 1.28, 0)); n = 26; V = [(-.58 + 1.35 * u / n * (1 if j else 1), (1.12 if j else .02 + .16 * (1 - abs(2 * u / n - 1))), .13 * math.sin(u / n * 7)) for u in range(n + 1) for j in (0, 1)]; me = raw(V, [t for u in range(n) for t in ((2 * u, 2 * u + 2, 2 * u + 3), (2 * u, 2 * u + 3, 2 * u + 1))]); [setattr(p, 'use_smooth', True) for p in me.polygons]; add(me, mat((.36, .022, .016), 0, .8, bump=.25, scale=40))
def house(): prim('cube', mat((.36, .32, .26), 0, .9, bump=.4, scale=6), T(0, -.45, 0, s=(1.3, .9, 1.0)), size=1); V = [(-.85, -.05, .66), (.85, -.05, .66), (.85, .85, 0), (-.85, .85, 0), (-.85, -.05, -.66), (.85, -.05, -.66)]; add(raw(V, [(0, 1, 2), (0, 2, 3), (4, 3, 2), (4, 2, 5), (0, 3, 4), (1, 5, 2)]), mat((.24, .06, .035), 0, .8, bump=1, scale=14)); prim('cube', WOOD(), T(.1, -.55, .52, s=(.34, .68, .06)), bevel=.02, size=1); [prim('cube', WOOD(), T(x, -.45, .5, s=(.09, .92, .09)), size=1) for x in (-.62, .62)]; prim('cube', ROCK(), T(-.45, .75, 0, s=(.24, .6, .24)), size=1); place(T(rx=20, ry=-32))

G = {k: (lambda k=k: focus(k), 640, 300) for k in ('colmillo', 'enjambre', 'trueno', 'rugido', 'ojo', 'aliento')}
VIEW = dict(wall=(18, -28), gate=(16, -26), barricade=(22, -30), spikes=(34, -30), brazier=(18, 0), ballista=(20, -38), platform=(14, -36), ramp=(18, -118))
def piece(k): work(k); place(T(rx=VIEW[k][0]) @ T(ry=VIEW[k][1]))
G.update({k: (lambda k=k: piece(k), 200, 200) for k in VIEW})
I = 200; G.update(sword=(one('sword', -45), I, I), axe=(one('axe', -45), I, I), staff=(one('staff', -45), I, I), bow=(one('bow', 40), I, I), spear=(one('spear', -45), I, I), helm=(helm, I, I), amulet=(amulet, I, I), ring=(ring, I, I), flask=(flask, I, I), coins=(coins, I, I), logs=(logs, I, I), ingots=(ingots, I, I), pick=(pick, I, I), shieldi=(lambda: cast('shield', T(ry=-20, rx=8) @ T(rx=90, s=2.2)), I, I), boots=(boots, I, I), flag=(bannerf, I, I), house=(house, I, I),
    guardian0=(bash, I, I), guardian1=(horn, I, I), guardian2=(leap, I, I), berserker0=(whirl, I, I), berserker1=(blood, I, I), berserker2=(quake, I, I), arcanist0=(nova, I, I), arcanist1=(meteor, I, I), arcanist2=(step, I, I),
    crest_guardian=(lambda: cast('wolfHelm', T(rx=6, ry=-30, s=4.6)), 300, 300), crest_berserker=(lambda: cast('bearHood', T(rx=6, ry=-30, s=4)), 300, 300), crest_arcanist=(lambda: cast('wizardHat', T(rx=10, ry=-20, s=4.4)), 300, 300), spent=(spent, 48, 104))
for k, c in dict(colmillo=(1, .28, .04), enjambre=(.1, .55, 1), trueno=(1, .58, .12), rugido=(1, .16, .03), ojo=(.55, .2, 1), aliento=(.1, 1, .36)).items(): G['b_' + k] = (shell(c), 48, 104)
for n in want or G:
    t = time.time(); fn, w, h = G[n]; fn(); bpy.context.view_layer.update(); lo, hi = Vector((9e9,) * 3), Vector((-9e9,) * 3)
    for o in OB:
        a = np.empty(len(o.data.vertices) * 3, 'f4'); o.data.vertices.foreach_get('co', a); a = a.reshape(-1, 3) @ np.array(o.matrix_world.to_3x3()).T + np.array(o.matrix_world.translation); lo = Vector(np.minimum(lo, a.min(0))); hi = Vector(np.maximum(hi, a.max(0)))
    d = hi - lo; k = 1.86 / max(d.x, d.y * w / h); place(T(s=k) @ Matrix.Translation(-(lo + hi) / 2)); cam.ortho_scale = 2 * max(1, h / w); S.render.resolution_x, S.render.resolution_y = w, h; S.render.filepath = str(out / f'{n}.png'); bpy.ops.render.render(write_still=True)
    for o in OB: m = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(m)
    OB.clear(); print('HECHO', n, round(time.time() - t, 1), flush=True)
