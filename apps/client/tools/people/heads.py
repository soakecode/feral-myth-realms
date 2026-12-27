"""Heads: one mesh for everybody, with the bones and features of each; the shapes a face can take; skins, hair and beards.
`python heads.py OUT mesh|people|hair|skins`, in that order the first time, with the folder of the packs in MH. `bake-heads.mjs` packs what this leaves."""
import base64, glob, json, os, pickle, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mh, sheet
from bind import Stand, shares, smooth, three, unit
from outfit import HEAD, NAMES, NECK, Piece, W53, enc

SHEET = 768, 1024
"""Dots of the picture of a face, across and down."""
STRAND = 512
B = mh.base(); K = dict(skin=4, tooth=5, flesh=6, eye=11, hair=9, cloth=0)

# ---- who is who -----------------------------------------------------------------------------------------
def both(**k):
    """Shapes of the packs by name, `_` for `/` and `-`; what comes in pairs goes on both sides."""
    out = {}
    for n, w in k.items():
        d, q = n.split('_', 1); q = q.replace('_', '-')
        if w < 0: q, w = (q[:-4] + 'decr' if q.endswith('incr') else q), -w
        if d in ('eyes', 'ears', 'cheek'):
            for s in 'lr': out[f"{d}/{s}-{'cheek-' if d == 'cheek' else ''}{q}"] = w
        else: out[f'{d}/{d}-{q}'] = w
    return out
def who(gender, years, pic, hair=None, brow=1, lash=1, beard=None, over=None, race=(0, 0, 1), muscle=.5, weight=.5, stub=0., **shape): return dict(gender=gender, age=.5 + (years - 25) / 130 if years >= 25 else .1875 + (years - 11) / 14 * .3125, muscle=muscle, weight=weight, race=race, detail=both(**shape), pic=pic, hair=hair, brow=brow, lash=lash, beard=beard, over=over, stub=stub)
PEOPLE = dict(
    maren=who(0, 33, 'yf', 'tied', 4, 1, weight=.42, cheek_bones_incr=.5, chin_jaw_drop_incr=.2, nose_hump_incr=.25, mouth_lowerlip_volume_incr=.35, mouth_upperlip_volume_incr=.25, eyes_eye_height2_incr=.2, head_oval=.4, ears_ear_scale_decr=.3),
    oria=who(0, 46, 'mf', 'bun', 2, 2, muscle=.62, weight=.62, head_square=.12, chin_width_incr=.08, nose_volume_incr=.25, eyebrows_trans_down=.12, mouth_scale_horiz_incr=.2, mouth_lowerlip_volume_incr=.4, mouth_upperlip_volume_incr=.3, cheek_bones_incr=.45, cheek_volume_incr=.15, eyes_eye_scale_incr=.15),
    tello=who(.8, 14, 'fr', 'mop', 1, 2, weight=.42, ears_ear_wing_incr=.45, ears_ear_scale_incr=.25, nose_point_up=.3, head_oval=.3),
    berta=who(0, 78, 'of', 'bun', 6, 3, weight=.4, cheek_inner_decr=.3, nose_scale_vert_incr=.3, nose_point_down=.25, chin_prominent_incr=.3, mouth_scale_horiz_decr=.2),
    ysolde=who(0, 43, 'mf', 'crop', 12, 2, muscle=.7, weight=.45, head_rectangular=.45, chin_width_incr=.45, chin_bones_incr=.4, eyebrows_angle_down=.35, eyes_eye_height2_decr=.25, nose_greek_incr=.3, mouth_upperlip_volume_decr=.25, cheek_bones_incr=.35),
    corvo=who(1, 46, 'dm', 'tied', 9, 2, 'full', None, (.45, .1, .55), weight=.5, stub=.8, nose_hump_incr=.6, nose_scale_depth_incr=.35, nose_point_down=.35, eyebrows_trans_down=.4, eyes_eye_eyefold_down=.3, cheek_bones_incr=.3, mouth_angles_up=.35),
    hroald=who(1, 60, 'om', 'mane', 9, 3, 'long', muscle=.75, weight=.6, stub=.9, head_square=.5, nose_volume_incr=.5, nose_width2_incr=.4, forehead_nubian_incr=.4, eyebrows_trans_down=.5, eyes_eye_bag_incr=.4),
    aldric=who(1, 64, 'om', 'mane', 8, 3, 'full', muscle=.35, weight=.22, stub=.8, head_rectangular=.5, cheek_inner_decr=.6, cheek_bones_incr=.6, nose_scale_vert_incr=.35, nose_hump_incr=.35, eyes_eye_bag_incr=.7, eyes_eye_push1_in=.35, forehead_temple_decr=.4),
    ena=who(.1, 11, 'yf', 'pair', 7, 1, weight=.35, head_oval=.4, eyes_eye_scale_incr=.2, nose_scale_vert_decr=.2),
    folk1=who(1, 34, 'mm', 'short', 1, 2, 'short', stub=.8, nose_width2_incr=.25, chin_width_incr=.2, head_square=.2),
    folk2=who(0, 31, 'yf', 'bun', 5, 1, over='coif', weight=.6, cheek_volume_incr=.4, nose_point_up=.25, mouth_lowerlip_volume_incr=.3, head_round=.4),
    folk3=who(0, 38, 'mf', 'tied', 2, 2, race=(0, .3, .7), cheek_bones_incr=.45, nose_scale_horiz_incr=.2, mouth_scale_horiz_incr=.2),
    folk4=who(1, 76, 'om', None, 10, 3, 'full', weight=.4, stub=.8, nose_volume_incr=.5, ears_ear_scale_incr=.5, ears_ear_lobe_incr=.5, cheek_inner_decr=.35, neck_double_incr=.2),
    folk5=who(1, 44, 'dm', 'short', 9, 2, 'short', None, (.7, 0, .3), muscle=.7, weight=.62, stub=1., nose_scale_horiz_incr=.3, mouth_lowerlip_volume_incr=.4, head_square=.35),
    folk6=who(1, 27, 'fr', 'mop', 11, 2, 'short', weight=.42, stub=.5, nose_hump_incr=.4, nose_scale_depth_incr=.25, ears_ear_wing_incr=.35, chin_height_incr=.25),
    folk7=who(0, 24, 'yf', 'braid', 7, 1, weight=.45, head_oval=.5, eyes_eye_scale_incr=.15, nose_scale_horiz_decr=.25, mouth_upperlip_volume_incr=.25),
    folk8=who(1, 57, 'om', 'short', 3, 3, 'full', muscle=.6, weight=.72, stub=.9, head_round=.4, nose_volume_incr=.6, cheek_volume_incr=.5, neck_double_incr=.4, eyebrows_trans_down=.3),
    folk9=who(0, 81, 'of', 'bun', 6, 3, over='coif', weight=.35, nose_point_down=.4, chin_prognathism_incr=.3, cheek_inner_decr=.5, mouth_scale_horiz_decr=.2),
    folk10=who(0, 35, 'df', 'bun', 2, 1, race=(.85, 0, .15), cheek_bones_incr=.35, mouth_lowerlip_volume_incr=.3, chin_triangle=.25),
    folk11=who(.9, 9, 'fr', 'mop', 1, 2, weight=.5, nose_point_up=.35, ears_ear_wing_incr=.5, head_round=.3), folk12=who(.1, 9, 'yf', 'pair', 5, 1, race=(0, .3, .7), weight=.45, head_round=.3, nose_scale_vert_decr=.2),
    guard1=who(1, 30, 'mm', 'short', 1, 2, 'short', stub=.7, chin_width_incr=.2, eyebrows_angle_down=.2), guard2=who(1, 36, 'ym', 'short', 9, 2, 'full', muscle=.65, stub=.8, head_square=.4, nose_volume_incr=.3, eyebrows_trans_down=.3), guard3=who(1, 39, 'dm', None, 12, 2, race=(.3, .2, .5), stub=.8, nose_hump_incr=.45, cheek_bones_incr=.4, cheek_inner_decr=.3), guard4=who(1, 23, 'ym', 'short', 11, 1, weight=.4, stub=.35, head_oval=.4, nose_scale_vert_decr=.2), guard5=who(1, 57, 'om', 'short', 3, 3, 'full', stub=.9, nose_width2_incr=.5, eyes_eye_bag_incr=.4, forehead_nubian_incr=.3),
    bear=who(1, 38, 'mm', 'crop', 9, 2, 'long', muscle=.9, weight=.6, stub=1., head_square=.6, chin_width_incr=.4, nose_volume_incr=.4, nose_width1_incr=.4, eyebrows_trans_down=.5, forehead_nubian_incr=.4, cheek_bones_incr=.3),
    mage=who(1, 47, 'mm', 'mane', 4, 2, 'short', weight=.36, stub=.9, head_rectangular=.35, nose_greek_incr=.35, nose_scale_vert_incr=.25, cheek_inner_decr=.35, eyebrows_angle_up=.3),
    shade=who(1, 52, 'om', None, 8, 3, weight=.2, muscle=.35, stub=.4, cheek_inner_decr=.8, cheek_bones_incr=.7, eyes_eye_push1_in=.5, eyes_eye_bag_incr=.6, nose_scale_horiz_decr=.3, chin_triangle=.4))
SKINS = dict(ym='young_lightskinned_male_diffuse', yf='young_lightskinned_female_diffuse2', mm='middleage_lightskinned_male_diffuse', mf='middleage_lightskinned_female_diffuse', om='old_lightskinned_male_diffuse', of='old_lightskinned_female_diffuse', fr='young_lightskinned_female_diffuse_freckles', dm='middleage_darkskinned_male_diffuse', df='young_darkskinned_female_diffuse')
HAIRS = dict(mane='hair01:culturalibre_hair_01', tied='sys:ponytail01', braid='hair01:elvs_unkempt_french_braid', pair='hair01:elvs_double_mh_braid', bun='hair01:rehmanpolanski_hair_bun_brown')

# ---- the mesh -------------------------------------------------------------------------------------------
def stand(p): v = mh.person(**{k: p[k] for k in ('gender', 'age', 'muscle', 'weight', 'race', 'detail') if k in p}); return v, Stand(v)
def rest(st, V): return st.core(st.put(V))
AVG = {n: stand(a) for n, a in dict(man=dict(gender=1, age=.6, muscle=.58), woman=dict(gender=0, age=.55), child=dict(gender=.6, age=.25)).items()}
P0 = rest(AVG['man'][1], AVG['man'][0]); _r = np.hypot(P0[:, 0], P0[:, 2] + .02); SEL = (HEAD + NECK > .04) | (_r < .125) & (P0[:, 1] > 1.375) & (np.abs(P0[:, 0]) < .12)
F, T = B.tris(lambda i, f: B.g[i] == 'body' and all(SEL[x] for x in f)); _u = B.uv[T].mean(1); FLESH = (_u[:, 0] > .75) & (_u[:, 0] < .93) & (_u[:, 1] < .146)
EAR = _u[:, 0] < .16
def eye(st, side):
    """Where an eyeball is and how big."""
    a, b = (14598, 14670) if side > 0 else (14670, 14742); q = rest(st, st.raw[a:b]); c = (q.min(0) + q.max(0)) / 2; return c, float((q.max(0) - q.min(0))[:2].mean() / 2)
RINGS, ROUND = [0, .1, .2, .3, .4, .5, .62, .76, .94, 1.15, 1.4, 1.7], 20
def ball(c, r):
    P, D = [], []
    for a in RINGS:
        for k in range(1 if a == 0 else ROUND): t = k / ROUND * 2 * np.pi; d = np.array([np.sin(a) * np.cos(t), np.sin(a) * np.sin(t), np.cos(a)]); D.append(d); P.append(c + d * r)
    return np.array(P), np.array(D)
def balltris():
    t = [[0, 1 + k, 1 + (k + 1) % ROUND] for k in range(ROUND)]
    for i in range(len(RINGS) - 2):
        a, b = 1 + i * ROUND, 1 + (i + 1) * ROUND
        for k in range(ROUND): j = (k + 1) % ROUND; t += [[a + k, b + k, b + j], [a + k, b + j, a + j]]
    return np.array(t)
MOUTH = [i for i, g in enumerate(B.g) if g in ('helper-upper-teeth', 'helper-lower-teeth', 'helper-tongue')]

SHAPES = [dict(eyeBlinkLeft=1, eyeBlinkRight=1), dict(jawOpen=1), dict(mouthStretchLeft=.75, mouthStretchRight=.75, mouthUpperUpLeft=.3, mouthUpperUpRight=.3, mouthLowerDownLeft=.45, mouthLowerDownRight=.45), dict(mouthPucker=.85, mouthFunnel=.35), dict(viseme_PP=1), dict(viseme_FF=1), dict(mouthSmileLeft=1, mouthSmileRight=1, cheekSquintLeft=.35, cheekSquintRight=.35), dict(mouthFrownLeft=1, mouthFrownRight=1, mouthShrugLower=.4), dict(browOuterUpLeft=1, browOuterUpRight=1, browInnerUp=.7), dict(browDownLeft=1, browDownRight=1, noseSneerLeft=.4, noseSneerRight=.4), dict(eyeSquintLeft=1, eyeSquintRight=1, cheekSquintLeft=.3, cheekSquintRight=.3), dict(browInnerUp=1.2)]
"""Lids shut, mouth open, stretched, round, pressed, lip under the teeth, smile, sour, brows up, brows down, narrowed eyes, brows of sorrow."""
_files = {os.path.basename(f).split('.')[0]: f for p in ('faceunits01', 'visemes02') for f in glob.glob(mh.path(p, 'x', '**', '*.target*'), recursive=True)}
def moved(shape, V):
    d = np.zeros_like(V)
    for n, w in shape.items(): i, x = mh.target(_files[n]); d[i] += x * w
    return d

def bite(P, up):
    """Where each point of a row of teeth is: how far round the arch, and how far from the edge that bites; the lower row in the lower half."""
    x = P[:, 0] / .0125; e = np.array([(P[np.abs(np.abs(P[:, 0]) - abs(q)) < .005, 1] * up).min() for q in P[:, 0]]); return np.stack([.5 + .5 * .0125 * (x * np.sqrt(1 + x * x) + np.arcsinh(x)) / .16, (up > 0) * .5 + .499 * np.clip((P[:, 1] * up - e) / .012, 0, 1)], 1)
class Head:
    """The common mesh: corners split where the picture is cut, then eyes, teeth and tongue."""
    def __init__(s):
        f, t = F[~FLESH], T[~FLESH].copy(); c = P0[f].mean(1); ear = B.uv[t].mean(1)[:, 0] < .16; back = ~ear & ((c[:, 2] < .012 + .1 * np.maximum(0, c[:, 1] - 1.70)) | (c[:, 1] > 1.772)) & (c[:, 1] > 1.47); low = ~ear & (c[:, 1] <= 1.47); t[back] += len(B.uv); t[low] += 2 * len(B.uv)
        p = Piece('skin', P0, f, t, np.concatenate([B.uv] * 3), np.zeros((len(P0), 20)), K['skin'], None, 1.); p.worth = lambda c: .15 if c[1] < 1.46 else .3 if c[2] < .0 and abs(c[0]) < .07 else .7 if abs(c[0]) > .062 else 1.; sheet.lay([p], SHEET); p.worth = 1.; s.piece = p; key = p.F.astype(np.int64) * 100000 + p.T; u, first, r = np.unique(key.reshape(-1), return_index=True, return_inverse=True); c, k = first // 3, first % 3; s.ref = [p.F[c, k]]; s.uv = [p.at[c, k] / SHEET]; s.dots = float(np.median(p.scale[(P0[p.F].mean(1)[:, 2] > .06)])); idx = [r.reshape(-1, 3)]; s.kind = [np.full(len(u), K['skin'])]; n = len(u); s.skin = n; s.sink = [np.zeros((n, 3))]
        f = F[FLESH]; u, r = np.unique(f, return_inverse=True); s.ref.append(u); s.uv.append(np.zeros((len(u), 2))); s.kind.append(np.full(len(u), K['flesh'])); idx.append(r.reshape(-1, 3) + n); n += len(u); s.sink.append(np.zeros((len(u), 3)))
        # who speaks lets the edge of the upper teeth be seen, hardly the lower ones, and not the tongue
        for name, kd, by in (('helper-upper-teeth', 'tooth', (0, -.0026, -.001)), ('helper-lower-teeth', 'tooth', (0, -.0036, -.002)), ('helper-tongue', 'flesh', (0, -.0045, -.007))): f, _ = B.tris(lambda i, q: B.g[i] == name); u, r = np.unique(f, return_inverse=True); s.ref.append(u); s.uv.append(bite(P0[u], 1 if 'upper' in name else -1) if kd == 'tooth' else np.zeros((len(u), 2))); s.kind.append(np.full(len(u), K[kd])); idx.append(r.reshape(-1, 3) + n); n += len(u); s.sink.append(np.full((len(u), 3), by))
        s.ref = np.concatenate(s.ref); s.sink = np.concatenate(s.sink); s.eyes = n; bt = balltris(); q = ball(np.zeros(3), 1)[1]; s.nb = len(q)
        for _ in 'lr': s.uv.append(q[:, :2] * .5 + .5); s.kind.append(np.full(len(q), K['eye'])); idx.append(bt + n); n += len(q)
        s.uv, s.kind, s.idx, s.n = np.concatenate(s.uv), np.concatenate(s.kind), np.concatenate(idx), n
    def of(s, raw, st, base):
        """Where every corner is for somebody; below the chin they all have the neck their clothes were cut for."""
        P = rest(st, raw); Q = rest(AVG[base][1], AVG[base][0]); w = smooth(1.475, 1.55, P0[:, 1])[:, None]; P = Q * (1 - w) + P * w; k = smooth(.045, .08, np.abs(P0[:, 0])) * smooth(1.53, 1.475, P0[:, 1]) * .013; P = P - unit(np.stack([P0[:, 0], np.full(len(P0), .09), P0[:, 2] * .4], 1)) * k[:, None]; return np.concatenate([P[s.ref] + s.sink, ball(*eye(st, 1))[0], ball(*eye(st, -1))[0]])
    def bend(s, st, shape):
        d = moved(shape, st.raw) * st.k; return np.concatenate([d[s.ref], np.zeros((2 * s.nb, 3))])

# ---- hair -----------------------------------------------------------------------------------------------
def strands(seed=4):
    """Tufts: seven of them side by side, root at the top; and in the eighth place hair lying flat, with nothing to be seen between it."""
    g = np.random.default_rng(seed); n = 1536; im = Image.new('L', (n, n), 0); li = Image.new('L', (n, n), 90); a, l = ImageDraw.Draw(im), ImageDraw.Draw(li); w = n / 8
    for c in range(7):
        for _ in range(64):
            x = (c + .5) * w + g.normal() * w * .2; bend, tip = g.normal() * w * .16, .55 + .45 * g.random() ** .6; pts = [(np.clip(x + bend * t * t + np.sin(t * 5 + x) * 2, c * w + 5, (c + 1) * w - 5), t * tip * n) for t in np.linspace(0, 1, 14)]; k = int(90 + 150 * g.random())
            for i in range(13): r = max(1, round(5.2 * (1 - i / 13) ** .7)); a.line([pts[i], pts[i + 1]], 255, r); l.line([pts[i], pts[i + 1]], k, r + 3)
    s = lambda q: np.array(q.resize((STRAND, STRAND), Image.LANCZOS)); L, A = s(li), s(im); m = STRAND // 8; z = lambda a, b: (lambda q: q / q.std())(gaussian_filter(g.normal(size=(STRAND, m)), (a, b), mode='wrap')); L[:, -m:] = np.clip(112 + 30 * z(26, .7) + 16 * z(60, 3), 24, 235); A[:, -m:] = 255; return L, A
def tuft(img, k=.8):
    """Light and see-through parts of a picture of hair. The big lights and shadows painted on it go: those the game puts."""
    a = np.asarray(img.convert('RGBA').resize((STRAND, STRAND), Image.LANCZOS)).astype(np.float32); w = a[..., 3] / 255; L = np.maximum(a[..., :3] @ [.3, .59, .11], 3); blur = lambda q, r: gaussian_filter(q * w, r) / np.maximum(gaussian_filter(w, r), 1e-3); q = (L / np.maximum(blur(L, 9), 6)) ** k * 118; q = np.where(w > .02, q, np.maximum(blur(q, 5), 90)); return np.clip(q, 10, 255).astype(np.uint8), a[..., 3].astype(np.uint8)
def grain(L, A):
    """Which way the strands run at each dot, as an angle told twice over so that neighbours can be averaged."""
    q = gaussian_filter(L.astype(np.float32), .8); gy, gx = np.gradient(q); w = A / 255. + 1e-3; b = lambda v: gaussian_filter(v * w, 3.5); xx, yy, xy = b(gx * gx), b(gy * gy), b(gx * gy); c, d = yy - xx, -2 * xy; l = np.hypot(c, d) + 1e-3; k = np.clip(l / (xx + yy + 1e-3) * 1.6, 0, 1); f = lambda v: np.clip(v / l * k * 127 + 128, 0, 255).astype(np.uint8); return f(c), f(d)
def strand(L, A): c, d = grain(np.asarray(L), np.asarray(A)); return Image.merge('RGBA', [Image.fromarray(np.asarray(q)) for q in (L, A, c, d)])

def bristles(head, H):
    """Where a beard grows and how thickly, over the average head; and how high the lips meet."""
    st = AVG['man'][1]; up, lo = (rest(st, st.raw)[mh.target(mh.data('targets', 'mouth', f'mouth-{q}-volume-incr.target.gz'))[0]].mean(0) for q in ('upperlip', 'lowerlip')); my = (up[1] + lo[1]) / 2
    def thick(p):
        X = np.abs(p[:, 0]); a = np.arctan2(X, p[:, 2] + .01); top = np.interp(a, [0, .28, .55, .95, 1.25, 1.45], [my - .017, my + .013, my + .007, my + .028, my + .052, my + .064]); c = smooth(top + .004, top - .008, p[:, 1]) * smooth(1.62, 1.4, a) * smooth(-.012, .004, p[:, 1] - np.interp(a, [0, .5, .9, 1.25, 1.5], [my - .066, my - .058, my - .04, my - .016, my + .004])); ring = np.exp(-((X / .023) ** 2 + ((p[:, 1] - my) / .0098) ** 2) ** 2); lip = smooth(.034, .026, X) * smooth(my + .006, my + .0095, p[:, 1]) * smooth(my + .027, my + .021, p[:, 1]) * (p[:, 2] > .08) * smooth(.0, .004, X + .002); return np.maximum(c * (1 - ring), lip), lip > c
    return thick, my
def beard(head, H, long_):
    """Tufts rooted along the jaw and over the lip, combed down by their own weight."""
    g = np.random.default_rng(7); thick, my = bristles(head, H); idx = head.idx[(head.idx < head.skin).all(1)]; A = H[idx]; n = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); area = np.linalg.norm(n, axis=1) / 2; N = sheet.normals(H, head.idx, sheet.welded(H)); cen = A.mean(1); w, _ = thick(cen); m = dict(short=(700, .012, .0082), full=(980, .032, .0098), long=(980, .06, .0115))[long_]; w = w * (1 + 1.4 * thick(cen)[1]) * smooth(-.6, .1, N[idx].mean(1)[:, 2] + .5); pick = g.choice(len(idx), m[0], p=area * w / (area * w).sum()); P, UV, R, AO, I_, NN = [], [], [], [], [], []
    for f in pick:
        u, v = g.random(2)
        if u + v > 1: u, v = 1 - u, 1 - v
        q = A[f, 0] * (1 - u - v) + A[f, 1] * u + A[f, 2] * v; nn = unit((N[idx[f]] * [[1 - u - v], [u], [v]]).sum(0)); lip = thick(q[None])[1][0]; chin = smooth(.055, .012, abs(q[0])) * smooth(my, my - .03, q[1]); L = m[1] * (.75 + .5 * g.random()) * (.42 if lip else .5 + .8 * chin); wd = m[2] * (.8 + .5 * g.random()) * (.72 if lip else .74 + .26 * chin); side = np.sign(q[0]) if abs(q[0]) > .002 else g.choice([-1, 1]); d = unit(nn * (.55 if lip else .2 + .35 * chin) + np.array([side * (.75 if lip else .12), -.75 if not lip else -.45, .1])); right = unit(np.cross(d, nn) + g.normal(size=3) * .22); c = q - nn * .0012; col = g.integers(7); ref = int(np.argmin(((H[:head.skin] - q) ** 2).sum(1))); o = len(P); seg = 3
        for k in range(seg + 1):
            t = k / seg; ww = wd * (1 - .74 * t ** 1.4); off = unit(np.cross(right, d)); off = off if off @ nn > 0 else -off
            for e in (-1, 1): P.append(c + right * ww * e / 2); UV.append([(col + .5 + e * .46) / 8, .01 + t * .97]); R.append(ref); AO.append((lambda a: a + (1 - a) * t)(.42 if lip else .66 - .24 * chin)); NN.append(unit(off * .35 + nn * .9 + right * e * .3))
            c = c + d * L / seg; d = unit(d + np.array([side * .0, -.30, 0]) + (nn * -.05 if not lip else nn * -.1) + g.normal(size=3) * .05)
        for k in range(seg): a = o + k * 2; I_ += [[a, a + 1, a + 3], [a, a + 3, a + 2]]
    return np.array(P), np.array(UV), np.array(R), np.array(AO), np.array(I_), np.array(NN)

def lock(name, folder, head, H, st, raw, layer, rect=(0, 0, 1, 1), kind='hair'):
    """A cut of hair on the average head: what each of its corners follows, and how much light gets in there."""
    c = mh.Clothes(folder); f, t = c.obj.tris(); V = rest(st, c.fit(raw)); key = f.astype(np.int64) * 200000 + t; u, first, r = np.unique(key.reshape(-1), return_index=True, return_inverse=True); q, k = first // 3, first % 3; P = V[f[q, k]]; uv = c.obj.uv[t[q, k]]; uv = np.stack([uv[:, 0], 1 - uv[:, 1]], 1) % 1.0001; uv = np.stack([rect[0] + uv[:, 0] * rect[2], rect[1] + uv[:, 1] * rect[3]], 1); w = sheet.welded(P); N = sheet.normals(P, r.reshape(-1, 3), w); own = [(rest(st, c.fit(raw + moved(q, raw))) - V)[f[q_, k]] for q in SHAPES for q_ in (first // 3,)] if name[:4] in ('brow', 'lash') else None; return dict(P=P, uv=uv, idx=r.reshape(-1, 3), N=N, layer=layer, kind=K[kind], ref=cKDTree(H[:head.skin]).query(P)[1], own=own)
def gather(P, k):
    """Long hair falls close to the neck instead of lying spread over the shoulders."""
    w = smooth(1.60, 1.42, P[:, 1])[:, None] * (1 - k); c = np.array([0, 0, -.045]); return np.stack([P[:, 0] * (1 - w[:, 0]), P[:, 1], c[2] + (P[:, 2] - c[2]) * (1 - w[:, 0] * .5)], 1)
CROWN = np.array([0, 1.685, .004])
def hairline(p):
    """How far above the edge of the hair a point of the head is: over the brow, back at the temples, down in front of the ears and round to the nape."""
    a = np.arctan2(np.abs(p[:, 0]), p[:, 2] - CROWN[2]); return p[:, 1] - np.interp(a, [0, .3, .62, .9, 1.12, 1.3, 1.42, 1.6, 1.85, 2.2, 2.7, 3.2], [1.751, 1.753, 1.757, 1.738, 1.712, 1.672, 1.676, 1.7, 1.672, 1.632, 1.612, 1.608])
# length over the brow, on top, at the sides and behind; how far it stands off; how untidy it is; which way the top is combed, and how firmly; how many tufts and how wide
CUTS = dict(short=dict(l=(.03, .034, .016, .02), up=.0075, wild=.34, comb=(.15, 0, .9), firm=.8, n=780, w=.0125), crop=dict(l=(.062, .058, .034, .04), up=.0135, wild=.26, comb=(-.75, .1, -.75), firm=1.5, n=800, w=.0145), mop=dict(l=(.05, .062, .055, .058), up=.0135, wild=.5, comb=(.55, 0, .75), firm=.7, n=860, w=.0145))
def thatch(head, H, l, up, wild, comb, firm, n, w, seed=11):
    """A short cut: hair lying close to the skull, and over it hundreds of tufts that grow away from the crown, bend and overlap."""
    g = np.random.default_rng(seed); D = H[:head.skin] - CROWN; D = D[D[:, 1] > -.09]; r = np.linalg.norm(D, axis=1); tree = cKDTree(D / r[:, None]); whorl = unit(np.array([.16, .9, -.42])); comb = np.array(comb, float)
    def skull(u): d, i = tree.query(u, k=10); k = np.exp(-(d / .05) ** 2) + 1e-6; return (r[i] * k).sum(1) / k.sum(1)
    way_ = g.normal(size=(40, 3)); amp = g.normal(size=(40, 3)); wave = lambda u: np.cos(u @ way_.T * 3.2 + amp[:, 0]) @ amp / 6.3
    def flow(u):
        t = u * (u @ whorl)[:, None] - whorl; t = t / np.maximum(np.linalg.norm(t, axis=1), .15)[:, None]; top = smooth(.25, .75, u[:, 1] + .35 * u[:, 2])[:, None]; t = t * (1 - .55 * top * min(firm, 1)) + comb * firm * top + wave(u) * wild * .55 + np.array([0, -.55, 0]) * (1 - top); t = t - u * (t * u).sum(1)[:, None]; return unit(t)
    # lying hair
    a, b = 30, 10; th = np.linspace(0, 2 * np.pi, a + 1); ray = lambda t, f: np.stack([np.sin(t) * np.sin(f), np.cos(f), np.cos(t) * np.sin(f)], 1); lo, hi = np.full(a + 1, .5), np.full(a + 1, 2.4)
    for _ in range(20): mid = (lo + hi) / 2; u = ray(th, mid); ok = hairline(CROWN + u * skull(u)[:, None]) > .004; lo = np.where(ok, mid, lo); hi = np.where(ok, hi, mid)
    P, UV, AO, NN, I_ = [], [], [], [], []
    for j in range(b): t = j / (b - 1); u = ray(th, np.maximum(lo * t ** .9, 1e-4)); P.append(CROWN + u * (skull(u) + up * .62 * smooth(1.02, .7, t) - .0022 * smooth(.8, 1, t))[:, None]); UV.append(np.stack([(7 + .14 + .72 * (np.arange(a + 1) % 2)) / 8, np.full(a + 1, .03 + .9 * t)], 1)); AO.append(np.full(a + 1, .52)); NN.append(u)
    i = np.arange((a + 1) * b).reshape(b, a + 1); q = [z.ravel() for z in (i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1])]; I_.append(np.concatenate([np.stack([q[0], q[3], q[2]], 1), np.stack([q[0], q[2], q[1]], 1)])); cap = len(I_[0]); P, UV, AO, NN = (np.concatenate(z) for z in (P, UV, AO, NN))
    # tufts, evenly spread: each new root is the farthest of a few from those there are
    c = unit(g.normal(size=(60000, 3))); s = CROWN + c * skull(c)[:, None]; e = hairline(s); c, e = c[e > .001], e[e > .001]; keep = [0]; far = np.full(len(c), 9.)
    for _ in range(n - 1): far = np.minimum(far, ((c - c[keep[-1]]) ** 2).sum(1) * (1 + .9 * (e < .012))); keep.append(int(np.argmax(far)))
    u, e = c[keep], e[keep]; front, side, back = smooth(.45, .8, u[:, 2]), smooth(.62, .85, np.abs(u[:, 0])), smooth(.35, .7, -u[:, 2]); L = l[1] * np.ones(n); L = L + (l[0] - L) * front; L = L + (l[2] - L) * side; L = L + (l[3] - L) * back; low_ = smooth(.03, 0, e); L = L * (1 - .5 * low_ * (1 - front)) * (.72 + .56 * g.random(n)); lay = g.random(n); wide = w * (.75 + .5 * g.random(n)) * (1 - .3 * low_); col = g.integers(7, size=n); seg = 3; d = unit(flow(u) + g.normal(size=(n, 3)) * wild * .5); rows = []; at = CROWN + u * (skull(u) - .0012)[:, None]; lift = up * (.45 + .95 * lay) * (1 - .55 * low_ * (1 - front)); v = u
    for k in range(seg + 1):
        t = k / seg; p = CROWN + v * (skull(v) - .0012 + lift * np.sin(min(1, t * 1.25) * np.pi / 2) * (1 - .5 * max(0, t - .6) / .4) + (.0035 * lay * t))[:, None]; rt = unit(np.cross(d, v) + g.normal(size=(n, 3)) * .16); ww = wide * 1.12 * (1 - .8 * t ** 1.4); rows.append((p, rt, ww, v, t)); s = unit(v + d * (L / seg / .1)[:, None]); f = flow(s); d = unit(d * .7 + f * .3 + g.normal(size=(n, 3)) * wild * .16); d = unit(d - s * (d * s).sum(1)[:, None]); v = s
    o = len(P); V, T_, A_, N_ = [], [], [], []
    for p, rt, ww, v, t in rows:
        for q in (-1, 1): V.append(p + rt * (ww * q / 2)[:, None] - v * (.0012 * abs(q))); T_.append(np.stack([(col + .5 + q * .46) / 8, np.full(n, .02 + .95 * t)], 1)); A_.append((.4 + .6 * t ** .7) * (.6 + .4 * lay)); N_.append(unit(v + rt * q * .38 + d * .1))
    V, T_, A_, N_ = (np.stack(z, 1).reshape(n * 2 * (seg + 1), -1) for z in (V, T_, A_, N_)); k = o + np.arange(n)[:, None] * 2 * (seg + 1) + np.arange(seg)[None] * 2; k = k.ravel(); I_.append(np.concatenate([np.stack([k, k + 1, k + 3], 1), np.stack([k, k + 3, k + 2], 1)])); P = np.concatenate([P, V]); return dict(P=P, uv=np.concatenate([UV, T_]), idx=np.concatenate(I_), N=np.concatenate([NN, N_]), ao=np.concatenate([AO, A_[:, 0]]), edge=np.concatenate([np.ones(len(AO)), np.tile(np.repeat(smooth(0, .5, np.arange(seg + 1) / seg), 2), n)]), layer=1, kind=K['hair'], ref=cKDTree(H[:head.skin]).query(P)[1], low=I_[0])
GATHER = dict(mane=.8)
def rooted(h, head, H, loose=False):
    """Hair combed back rises from the scalp little by little: along its front edge it lies closer to the skin, and how far each corner is from there tells how thinly it grows. `loose`: some locks hang before that edge."""
    P, idx = h['P'], h['idx']; N = sheet.normals(H, head.idx, sheet.welded(H)); tree = cKDTree(H[:head.skin])
    def at(q): i = tree.query(q)[1]; return i, ((q - H[i]) * N[i]).sum(1), np.arctan2(np.abs(q[:, 0]), q[:, 2] - CROWN[2]), hairline(q)
    _, up, a, s = at(sheet.points(P, idx, .002)); ok = (up > .0004) & (up < .022) & (s > -.03) & (s < .05); b = np.linspace(0, 1.7, 35); low = np.array([np.percentile(s[m], 2) if (m := ok & (np.abs(a - q) < .05)).sum() > 20 else np.nan for q in b]); g = np.isfinite(low); low = gaussian_filter(np.interp(b, b[g], low[g]), 1., mode='nearest')
    i, up, a, s = at(P); s = s - np.interp(a, b, low); w = smooth(1.62, 1.5, a) * (up < .022) * ((s > -.012) | (not loose)); h['P'] = P - N[i] * (np.maximum(up - .004, 0) * smooth(.016, 0, s) * w)[:, None]; h['edge'] = 1 - (1 - np.clip(s / .016, 0, 1)) * w; print('  rises from', np.round(low[::5], 3).tolist()); return h
def kerchief(head, H, layer, hair):
    """A linen kerchief tied at the nape, over the hair, which shows in front of it."""
    C = np.array([0, 1.685, .004]); D = np.concatenate([H[:head.skin], hair]) - C; r = np.linalg.norm(D, axis=1); tree = cKDTree(D / r[:, None]); n, m = 84, 30; th = np.linspace(0, 2 * np.pi, n + 1); low = lambda q: (1.607 + 1.42 * (q[:, 2] + .078) + .012 * np.cos(np.clip(q[:, 0] / .07, -1, 1) * np.pi)) - q[:, 1]
    def reach(u):
        """How far out the head goes in a direction, with room for the hair."""
        d, i = tree.query(u, k=60); w = np.exp(-(d / .09) ** 2) * np.exp((r[i] - .1) * 160) + 1e-9; return (r[i] * w).sum(1) / w.sum(1) + .0045
    ray = lambda t, f: np.stack([np.sin(t) * np.sin(f), np.cos(f), np.cos(t) * np.sin(f)], 1); lo, hi = np.full(n + 1, .6), np.full(n + 1, 2.7)
    for _ in range(22): mid = (lo + hi) / 2; u = ray(th, mid); out = low(C + u * reach(u)[:, None]) > 0; hi = np.where(out, mid, hi); lo = np.where(out, lo, mid)
    end = gaussian_filter(lo[:-1], 1.2, mode='wrap'); end = np.append(end, end[0]); G_ = []; K0 = np.array([0, 1.612, -.092])
    for j in range(m):
        t = j / (m - 1); f = end * (t ** .9); u = ray(th, np.maximum(f, 1e-4)); p = u * reach(u)[:, None]; q = C + p - K0; a = np.arctan2(q[:, 0], q[:, 1] + .02); far = np.linalg.norm(q, axis=1); pleat = (np.sin(a * 9 + 1.9 * np.sin(a * 2.6 + 1)) + .6 * np.sin(a * 17 + 2 + far * 30)) * .0034 * np.exp(-((far - .06) / .1) ** 2) * smooth(1.05, .5, u[:, 2]) + .0022 * np.sin(u[:, 0] * 21 + 3 * np.sin(u[:, 2] * 6)) * smooth(.3, .9, u[:, 1]) * smooth(.9, .2, t); hem = .0042 * np.exp(-((1 - t) * end * .1 / .0065) ** 2); G_.append(C + p + u * (pleat + hem)[:, None])
    u = ray(th, end + .012); G_.append(C + u * (reach(u) - .004)[:, None]); G_ = np.array(G_); G_[:, -1] = G_[:, 0]; h, w = G_.shape[:2]; i = np.arange(h * w).reshape(h, w); a, b, c, d = (q.ravel() for q in (i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1])); P, I_, uv = [G_.reshape(-1, 3)], [np.concatenate([np.stack([a, d, c], 1), np.stack([a, c, b], 1)])], [np.stack(np.meshgrid(np.linspace(0, 1, w), np.linspace(0, .8, h)), -1).reshape(-1, 2)]
    def tube(path, wide, flat, rows=9, ring=10):
        T_ = unit(np.gradient(path, axis=0)); X = unit(np.cross(T_, [0, .1, -1])); Y = np.cross(X, T_); q = np.linspace(0, 2 * np.pi, ring + 1); V = path[:, None] + X[:, None] * (np.cos(q)[None, :, None] * wide[:, None, None]) + Y[:, None] * (np.sin(q)[None, :, None] * flat[:, None, None]); k = sum(len(x) for x in P); i = np.arange(rows * (ring + 1)).reshape(rows, ring + 1) + k; a, b, c, d = (z.ravel() for z in (i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1])); P.append(V.reshape(-1, 3)); I_.append(np.concatenate([np.stack([a, d, c], 1), np.stack([a, c, b], 1)])); uv.append(np.stack(np.meshgrid(np.linspace(0, .2, ring + 1), np.linspace(.8, 1, rows)), -1).reshape(-1, 2))
    t = np.linspace(0, 1, 9); K1 = K0 + [0, .002, -.022]; tube(K1 + np.stack([(t - .5) * .044, .004 * np.sin(t * np.pi), -.004 * np.sin(t * np.pi)], 1), .0125 * np.sqrt(np.sin(np.clip(t, .04, .96) * np.pi)), .011 * np.sqrt(np.sin(np.clip(t, .04, .96) * np.pi)))
    for s_, L in ((-1, .105), (1, .085)): tube(K1 + np.stack([s_ * (.006 + .026 * t + .006 * np.sin(t * 4)), -L * t, -.004 - .012 * np.sin(t * 2.2)], 1), .006 + .0135 * t ** .8, .0035 + .002 * np.sin(t * 9 + s_))
    P, I_, uv = np.concatenate(P), np.concatenate(I_), np.concatenate(uv); N = sheet.normals(P, I_, sheet.welded(P)); out = ((P - C) * N).sum(1)
    if np.median(out[:h * w]) < 0: I_ = I_[:, ::-1]; N = -N
    return dict(P=P, uv=uv, idx=I_, N=N, layer=layer, kind=K['cloth'], ref=cKDTree(H[:head.skin]).query(P)[1])
def linen(seed=8):
    """Plain cloth: an uneven yarn and a few soft creases."""
    g = np.random.default_rng(seed); q = sum(gaussian_filter(g.normal(size=(STRAND, STRAND)), (a, b), mode='wrap') * k for a, b, k in ((26, 9, 260), (3, 3, 26), (.6, 5, 16), (5, .6, 16))); return np.clip(118 + q, 60, 190).astype(np.uint8), np.full((STRAND, STRAND), 255, np.uint8)
def dark(X, solid, k=1.):
    """How much light finds its way in between the hairs."""
    return np.clip(sheet.shade(X, None, solid, 70, .005, .004) ** k * 1.5, .1, 1)


class Saved:
    """The common mesh as it was laid out, so that every step after the first starts from it."""
    def __init__(s, d): s.__dict__.update(d)
    of, bend = Head.of, Head.bend

if __name__ == '__main__':
    out, step = sys.argv[1:3]; os.makedirs(out, exist_ok=True); put = lambda n, d: json.dump(d, open(os.path.join(out, n + '.json'), 'w')); kept = os.path.join(out, 'mesh.pkl')
    if step == 'mesh':
        head = Head(); print('head', head.n, 'points', len(head.idx), 'triangles, skin', head.skin, f'{head.dots:.0f} dots a metre on the face', flush=True); pickle.dump(head.__dict__, open(kept, 'wb'))
    else: head = Saved(pickle.load(open(kept, 'rb')))
    H = head.of(*AVG['man'], 'man'); solid = sheet.points(H, head.idx, .0035)
    if step == 'mesh':
        W = three(shares(NAMES, W53, P0[:, 1])); hw = np.concatenate([W[head.ref], np.tile(np.eye(20)[3], (2 * head.nb, 1))]); o = np.argsort(-hw, 1)[:, :3]; wb = np.round(np.take_along_axis(hw, o, 1) * 255).astype(int); wb[:, 0] += 255 - wb.sum(1); N0 = sheet.normals(H, head.idx, sheet.welded(H))
        put('mesh', dict(n=head.n, skin=head.skin, eyes=head.eyes, nb=head.nb, uv=enc(head.uv.astype(np.float32), 'Float32Array'), kind=enc(head.kind.astype(np.uint8), 'Uint8Array'), idx=enc(head.idx.astype(np.uint32), 'Uint32Array'), pos=enc(H.astype(np.float32), 'Float32Array'), bi=enc(o.astype(np.uint8), 'Uint8Array'), bw=enc(wb.astype(np.uint8), 'Uint8Array'), sheet=SHEET, strand=STRAND, jaw=enc(np.round(np.concatenate([bristles(head, H)[0](H[:head.skin])[0], np.zeros(head.n - head.skin)]).clip(0, 1) * 255).astype(np.uint8), 'Uint8Array'), shapes=[enc(head.bend(AVG['man'][1], q).astype(np.float32), 'Float32Array') for q in SHAPES], ao=enc(np.round(np.clip(sheet.shade(H, N0, solid, 90, .004, .005) ** 1.2 * 1.08, .04, 1) * 255).astype(np.uint8), 'Uint8Array')))
    if step == 'people':
        who_ = {}
        for n, q in PEOPLE.items():
            raw, st = stand(q); base = 'child' if q['age'] < .35 else 'man' if q['gender'] > .5 else 'woman'; P = head.of(raw, st, base); e = [eye(st, s) for s in (1, -1)]; who_[n] = dict(d=enc(np.round((P - H) * 20000).astype(np.int16), 'Int16Array'), pic=q['pic'], hair=q['hair'], brow=q['brow'], lash=q['lash'], beard=q['beard'], over=q['over'], stub=q['stub'], eyes=[[*np.round(c, 5).tolist(), round(r, 5)] for c, r in e]); print(n, end=' ', flush=True)
        put('people', who_)
    if step == 'skins': # pictures of skin, with their own relief
        p = head.piece; from outfit import tangents; p.N = sheet.normals(P0, p.F, p.weld); p.tan = tangents(p)
        for n in sys.argv[3:] or SKINS:
            src = mh.path('faces', SKINS[n] + '.png'); ref = np.array([194, 150, 128]) / 255.
            soft = np.asarray(Image.open(src).convert('RGB').resize((256, 256), Image.BOX).filter(ImageFilter.GaussianBlur(3))) # an old photograph brings its own shadow over the eyes, and the game puts another
            def tone(o):
                a = sheet.picture(src, o['px'] * 2048); s = sheet.sample(a, o['uv'])[:, :3] / 255; c = sheet.light(s); L = c @ np.array([.3, .59, .11]); mid = (o['X'][:, 2] > .05) & (np.abs(o['X'][:, 0]) < .055) & (o['X'][:, 1] > 1.6) & (o['X'][:, 1] < 1.75); c = c * (sheet.light(ref) / np.median(c[mid], 0)); B = sheet.light(sheet.sample(soft, o['uv'])[:, :3] / 255) @ np.array([.3, .59, .11]); x, y, z = o['X'].T; c = c * (np.clip(B / np.median(B[mid]), .35, 1) ** (-.62 * (n[0] == 'o') * smooth(.066, .05, np.abs(x)) * smooth(1.652, 1.668, y) * smooth(1.728, 1.712, y) * (z > .05)))[:, None]; e = o['px'] * 1.2; h = lambda d: np.sqrt((sheet.light(sheet.sample(a, o['uv'] + d)[:, :3] / 255)) @ np.array([.3, .59, .11])); m = np.sqrt(np.median(L[mid])); k = dict(o=1.05, m=.8).get(n[0], .6) / m; nn = -(o['Ts'] * (h([e, 0]) - h([-e, 0]))[:, None] + o['Bs'] * (h([0, e]) - h([0, -e]))[:, None]) * k * 1.6; red = s[:, 0] / np.maximum(s[:, 1], .02); lip = smooth(1.55, 1.95, red / np.median(red[mid]) * 1.33) * (o['X'][:, 2] > .085); oil = np.exp(-(o['X'][:, 0] / .03) ** 2) * smooth(1.60, 1.66, o['X'][:, 1]) * (o['X'][:, 2] > .07); return dict(c=c, a=np.full(len(c), .65), rough=np.clip(.6 - .16 * oil - .22 * lip + .05 * sheet.noise(o['X'] * 160), .2, 1), n=nn)
            p.tone = tone; r, c, used = sheet.paint([p], SHEET, solid); Image.fromarray(c[..., :3]).save(os.path.join(out, f'face-{n}.png')); Image.fromarray(np.dstack([r[..., 0], r[..., 1], r[..., 2]])).save(os.path.join(out, f'relief-{n}.png')); Image.fromarray(r[..., 3]).save(os.path.join(out, f'rough-{n}.png')); print(n, f'{used:.2f}', flush=True)
    if step == 'hair':
        raw, st = AVG['man']; tiles = Image.new('L', (STRAND, STRAND), 118), Image.new('L', (STRAND, STRAND), 0); sheets = []; sm = {}; cuts = {}; skull = H[:head.skin]
        for i in range(12): sm[f'brow{i + 1}'] = ('sys', f'eyebrow{i + 1:03d}', (i % 4 * .25, i // 4 * .25, .25, .25))
        for i in range(4): sm[f'lash{i + 1}'] = ('sys', f'eyelashes{i + 1:02d}', (i * .25, .75, .25, .25))
        find = lambda p, n: [d for d, _, f in os.walk(mh.path(p, 'x')) if os.path.basename(d) == n and any(x.endswith('.mhclo') for x in f)][0]; hair = {}
        for n, (p, g, r) in sm.items(): d = find(p, g); hair[n] = lock(n, d, head, H, st, raw, 0, r); L, a = tuft(Image.open(mh.Clothes(d).picture())); box = (round(r[0] * STRAND), round(r[1] * STRAND)); [t.paste(Image.fromarray(q).resize((STRAND // 4, STRAND // 4), Image.LANCZOS), box) for t, q in zip(tiles, (L, a))]; hair[n]['ao'] = np.ones(len(hair[n]['P']))
        sheets.append(strand(*tiles)); sheets.append(strand(*strands())); print('brows', flush=True)
        for n in ('short', 'full', 'long'): P, uv, ref, ao, idx, nn = beard(head, H, n); hair['beard-' + n] = dict(P=P, uv=uv, idx=idx, N=nn, layer=1, kind=K['hair'], ref=ref, ao=ao)
        print('beards', flush=True)
        for n, o in CUTS.items(): hair[n] = thatch(head, H, **o); print(n, len(hair[n]['P']), len(hair[n]['idx']), flush=True)
        for n, q in HAIRS.items():
            d = find(*q.split(':')); h = lock(n, d, head, H, st, raw, len(sheets)); h['P'] = gather(h['P'], GATHER.get(n, 1.)); h = rooted(h, head, H, n == 'pair') if n in ('tied', 'bun', 'pair') else h; h['ao'] = dark(h['P'], np.concatenate([sheet.points(h['P'], h['idx'], .004), solid])); hair[n] = h; L, a = tuft(Image.open(mh.Clothes(d).picture())); sheets.append(strand(L, a)); print(n, len(h['P']), len(h['idx']), flush=True)
        h = kerchief(head, H, len(sheets), hair['bun']['P']); h['ao'] = dark(h['P'], np.concatenate([sheet.points(h['P'], h['idx'], .004), solid])); hair['coif'] = h; sheets.append(strand(*linen())); print('coif', len(h['P']), len(h['idx']), flush=True)
        for n, h in hair.items():
            far = np.zeros(head.skin)
            if n in CUTS: far = smooth(-.002, .007, hairline(skull))
            elif n in HAIRS: far = np.exp(-(cKDTree(sheet.points(h['P'], h['idx'], .005)).query(skull)[0] / .011) ** 2) * smooth(-.016, -.002, hairline(skull))
            elif n.startswith('beard'): far = bristles(head, H)[0](skull)[0]
            cuts[n] = dict(n=len(h['P']), layer=h['layer'], kind=int(h['kind']), pos=enc(h['P'].astype(np.float32), 'Float32Array'), nor=enc(h['N'].astype(np.float32), 'Float32Array'), uv=enc(h['uv'].astype(np.float32), 'Float32Array'), idx=enc(h['idx'].astype(np.uint32), 'Uint32Array'), ref=enc(h['ref'].astype(np.uint16), 'Uint16Array'), ao=enc(np.round(h['ao'] * 255).astype(np.uint8), 'Uint8Array'), edge=enc(np.round(h.get('edge', np.ones(len(h['P']))) * 255).astype(np.uint8), 'Uint8Array'), under=enc(np.round(far * 255).astype(np.uint8), 'Uint8Array'), **(dict(own=[enc(d.astype(np.float32), 'Float32Array') for d in h['own']]) if h.get('own') else {}), **(dict(low=enc(h['low'].astype(np.uint32), 'Uint32Array')) if 'low' in h else {}))
        for i, q in enumerate(sheets): q.save(os.path.join(out, f'hair-{i}.png'))
        put('hair', cuts); print('done', len(sheets), 'pictures of hair', flush=True)
