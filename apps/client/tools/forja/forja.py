# Runs inside Blender: lights the height maps of relieve.py and photographs them from above.
import math, sys, time
from pathlib import Path
import bpy, numpy as np

tmp, *names = sys.argv[sys.argv.index('--') + 1:]; tmp = Path(tmp); S = bpy.context.scene; bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
S.render.engine = 'CYCLES'; C = S.cycles; C.samples = 20; C.use_denoising = True; C.max_bounces = 5; S.render.film_transparent = False; S.view_settings.view_transform = 'Standard'; S.render.image_settings.file_format = 'PNG'
try:
    P = bpy.context.preferences.addons['cycles'].preferences
    for k in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try: P.compute_device_type = k
        except TypeError: continue
        P.get_devices(); on = [d for d in P.devices if d.type == k]
        if on:
            for d in P.devices: d.use = d.type == k
            C.device = 'GPU'; break
except Exception as e: print('CPU', e)

W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; nt = W.node_tree; bg = next(n for n in nt.nodes if n.type == 'BACKGROUND'); g, r, m = (nt.nodes.new(t) for t in ('ShaderNodeTexCoord', 'ShaderNodeValToRGB', 'ShaderNodeSeparateXYZ')); nt.links.new(g.outputs['Generated'], m.inputs[0]); mm = nt.nodes.new('ShaderNodeMapRange'); mm.inputs[1].default_value = -1; nt.links.new(m.outputs[1], mm.inputs[0]); nt.links.new(mm.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], bg.inputs[0])
E = r.color_ramp.elements; E[0].color = (.010, .011, .014, 1); E[1].color = (.34, .38, .46, 1); e = E.new(.62); e.color = (.07, .08, .10, 1)   # sky above, dark below: what the metal reflects
def light(loc, size, power, col):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; l.color = col; o = bpy.data.objects.new('l', l); S.collection.objects.link(o); o.location = loc; from mathutils import Vector; o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
light((-3.2, 4.2, 3.4), (3.4, 1.0), 420, (1, .93, .84)); light((4.4, 1.2, 2.2), (.7, 4), 120, (.62, .76, 1)); light((0, -4.6, 1.6), (5, .5), 60, (1, .46, .22))
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); co.location = (0, 0, 5); S.camera = co

def image(n, a):
    h, w = a.shape[:2]; i = bpy.data.images.new(n, w, h, float_buffer=True, is_data=True); q = np.ones((h, w, 4), 'f4'); q[..., :3] = a if a.ndim == 3 else a[..., None]; i.pixels.foreach_set(q[::-1].ravel()); i.update(); return i
for n in names:
    t = time.time(); d = np.load(tmp / f'{n}.npz'); z = d['z']; h, w = z.shape; u = 2 / w; k = 1 if h * w < 500_000 else 2; ys, xs = np.arange(0, h, k), np.arange(0, w, k); H, V = len(ys), len(xs); X, Y = np.meshgrid(xs, ys); co_ = np.stack([(X + .5 - w / 2) * u, (h / 2 - Y - .5) * u, z[::k, ::k] * u], -1).reshape(-1, 3).astype('f4'); i = np.arange(H * V).reshape(H, V); f = np.stack([i[1:, :-1], i[1:, 1:], i[:-1, 1:], i[:-1, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(n); me.vertices.add(len(co_)); me.vertices.foreach_set('co', co_.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype('i4')); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype='i4')); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); uv = me.uv_layers.new(); p = co_[f.ravel()]; uv.data.foreach_set('uv', np.stack([p[:, 0] / 2 + .5, p[:, 1] / (h * u) + .5], 1).ravel().astype('f4')); o = bpy.data.objects.new(n, me); S.collection.objects.link(o)
    mat = bpy.data.materials.new(n); mat.use_nodes = True; N = mat.node_tree; b = next(x for x in N.nodes if x.type == 'BSDF_PRINCIPLED')
    def tex(k, a): x = N.nodes.new('ShaderNodeTexImage'); x.image = image(n + k, a); return x.outputs[0]
    N.links.new(tex('c', d['c']), b.inputs['Base Color']); N.links.new(tex('m', d['m']), b.inputs['Metallic']); N.links.new(tex('r', d['r']), b.inputs['Roughness'])
    if d['e'].max() > 0: N.links.new(tex('e', d['e']), b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1
    me.materials.append(mat); cam.ortho_scale = max(2, h * u); S.render.resolution_x, S.render.resolution_y = w, h; S.render.filepath = str(tmp / f'{n}.png'); bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); print('HECHO', n, C.device, round(time.time() - t, 1))
