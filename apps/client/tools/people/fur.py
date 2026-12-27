"""A layer of tufts of fur, beside the strands of people's hair: four across, rooted at the top, each a handful of clumps that end in points.
How light each hair is, how solid, and which way it runs (twice the angle). fur.py OUT.png"""
import sys
import numpy as np
from PIL import Image, ImageDraw
S, K = 512, 4; rng = np.random.default_rng(11); light, solid, wx, wy = (np.zeros((S * K, S * K), np.float32) for _ in range(4))
def stroke(p, w, l):
    """One hair over the ones below: `p` its points, `w` how wide at each, `l` how light."""
    q = np.diff(p, axis=0); t = q / (np.linalg.norm(q, axis=1, keepdims=True) + 1e-6); t = np.vstack([t, t[-1:]])
    for a in range(len(p) - 1):
        n = int(np.linalg.norm(q[a]) / 1.6) + 1
        for u in np.linspace(0, 1, n, endpoint=False):
            c = p[a] + q[a] * u; r = (w[a] * (1 - u) + w[a + 1] * u) / 2; x0, x1, y0, y1 = int(c[0] - r - 1), int(c[0] + r + 2), int(c[1] - r - 1), int(c[1] + r + 2)
            if x0 < 0 or y0 < 0 or x1 >= S * K or y1 >= S * K: continue
            Y, X = np.mgrid[y0:y1, x0:x1]; d = np.hypot(X + .5 - c[0], Y + .5 - c[1]); m = d <= r; round_ = np.sqrt(np.maximum(0, 1 - (d / max(r, .5)) ** 2)); v = l[a] * (.62 + .38 * round_)
            for A, B in ((light, v), (solid, np.ones_like(v)), (wx, np.full_like(v, t[a, 0])), (wy, np.full_like(v, t[a, 1]))): A[y0:y1, x0:x1][m] = B[m]
for q in range(4):
    x0, w = q * S * K / 4, S * K / 4; clumps = [(c, .5 + (c - .5) * rng.uniform(.75, 1.15) + rng.uniform(-.05, .05), rng.uniform(.68, .98)) for c in np.linspace(.17, .83, 5 + q % 2)]; hairs = []
    for i in range(250):
        r = rng.uniform(.1, .9); c = min(clumps, key=lambda k: abs(k[0] - r) + rng.uniform(0, .07)); L = c[2] * rng.uniform(.62, 1.03) if rng.random() < .85 else rng.uniform(.35, .75); tip = c[1] + rng.normal(0, .02 + .05 * (rng.random() < .16)); bow = rng.normal(0, .035); z = rng.random(); t = np.linspace(0, 1, 15)
        x = r + (tip - r) * t ** 1.35 + bow * np.sin(np.pi * t) + .008 * np.sin(t * 9 + i); y = .006 + t * L; k = .3 + .62 * z ** 1.2 * rng.uniform(.75, 1.1); hairs.append((z, np.stack([x0 + x * w, y * S * K], 1), np.interp(t, [0, .5, .86, 1], [7.4, 6.4, 4.4, 2.2]) * rng.uniform(.8, 1.2), k * np.interp(t, [0, .22, .75, 1], [.42, .8, 1.06, 1.2])))
    for _, p, wd, l in sorted(hairs, key=lambda h: h[0]): stroke(p, wd, l)
half = lambda a: a.reshape(S, K, S, K).mean((1, 3)); a = half(solid); n = np.maximum(a, 1e-3); g = half(light) / n; ang = np.arctan2(half(wy) / n, half(wx) / n + 1e-6)
# where there is no hair the picture goes on with that of its neighbours, so that small copies of it stay clean
for A in (g, ang):
    known = a > .02; v = np.where(known, A, 0); m = known.astype(np.float32)
    for r in (2, 4, 8, 16, 32, 64):
        from scipy.ndimage import uniform_filter
        V, M = uniform_filter(v, r), uniform_filter(m, r); fill = (~known) & (M > 1e-4); A[fill] = (V / np.maximum(M, 1e-6))[fill]; v = np.where(known | fill, A, 0); m = (known | fill).astype(np.float32); known = known | fill
o = np.stack([g, a, np.cos(2 * ang) * .5 + .5, np.sin(2 * ang) * .5 + .5], -1); Image.fromarray((np.clip(o, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(sys.argv[1]); print('fur', 'cover %.2f' % a.mean())
