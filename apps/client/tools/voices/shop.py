"""What happens to a line once it has been read: the mark of whoever says it, its sentences told apart, what the lips do, and the file the game plays."""
import io, re, wave
import numpy as np
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt, sosfiltfilt
SR = 44100
def load(f):
    w = wave.open(f); x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768; return x
band = lambda x, lo, hi, n=2: sosfilt(butter(n, [lo, hi] if lo and hi else (hi or lo), 'band' if lo and hi else 'low' if hi else 'high', fs=SR, output='sos'), x)
def env(x, ms=12): return np.sqrt(np.maximum(sosfiltfilt(butter(1, 1000 / ms / 6.283, 'low', fs=SR, output='sos'), x * x), 1e-12))
def slow(n, hz, seed):
    """Something that wanders between -1 and 1."""
    g = np.random.default_rng(seed); k = max(4, int(n / SR * hz) + 4); return np.interp(np.arange(n) * hz / SR, np.arange(k), g.uniform(-1, 1, k))
def warp(x, f): return np.interp(np.cumsum(f), np.arange(len(x)), x)
def shift(x, r, w=.05):
    """Another pitch at the same pace, with the grain a big throat has."""
    n = np.arange(len(x)); W = w * SR; p = (n * (1 - r) / W) % 1; y = 0
    for k in (0, .5): q = (p + k) % 1; y = y + np.sin(np.pi * q) ** 2 * np.interp(n - q * W, n, x)
    return y
def hall(x, secs, wet, seed=1, lo=180, hi=4200):
    g = np.random.default_rng(seed); n = int(secs * SR); h = band(g.normal(size=n), lo, hi) * np.exp(-np.arange(n) / SR * 6.9 / secs); h[:int(.012 * SR)] *= .2; h /= np.sqrt((h * h).sum()); return np.concatenate([x, np.zeros(n)]) + fftconvolve(np.concatenate([x, np.zeros(n)]), h)[:len(x) + n] * wet
def breath(x, k, lo=2200, hi=9000, seed=2): return x + band(np.random.default_rng(seed).normal(size=len(x)), lo, hi) * env(x, 25) * k
def rough(x, hz, k, seed=3):
    """Folds that do not close: the voice trembles faster than one can count."""
    n = len(x); f = hz * (1 + .18 * slow(n, 7, seed)); p = np.cumsum(f) / SR; return x * (1 - k * (.5 + .5 * np.sin(6.2832 * p)) ** 1.5)
def aged(x, seed=5):
    n = len(x); t = np.arange(n) / SR; a = .55 + .45 * slow(n, 1.1, seed); w = 1 + .0105 * a * np.sin(6.2832 * 5.2 * t + 1.6 * slow(n, 2, seed + 1)) + .004 * slow(n, 18, seed + 2); y = warp(x, w); n = len(y); t = np.arange(n) / SR; return breath(y * (1 - .13 * (.5 + .5 * np.sin(6.2832 * 5.3 * t + .7))), .16, 1800, 7500)
def helmed(x):
    y = band(breath(rough(x, 58, .22), .35, 1500, 6000), 210, 4200); d = int(.0021 * SR); z = y.copy()
    for k in range(1, 6): z[d * k:] += y[:-d * k] * .42 ** k * (-1) ** k
    return np.tanh(z * 2.1 / (np.abs(z).max() + 1e-6)) * .5 + band(z, 800, 1500) * .6
def beastly(x, kind):
    if kind == 'bestia': y = rough(x, 31, .42) + .62 * rough(shift(x, .667), 27, .5) + .42 * shift(x, .5); return hall(breath(y, .3, 900, 5200), .9, .3)
    if kind == 'lobo': y = rough(x, 37, .5) + .55 * rough(shift(x, .7), 33, .5); return hall(breath(y, .34, 1100, 6000), .5, .2)
    if kind == 'oso': y = rough(x, 23, .45) + .7 * rough(shift(x, .6), 21, .55) + .5 * shift(x, .5); return hall(breath(y, .22, 600, 3600), 1.0, .3)
    if kind == 'cuervo': y = rough(band(x, 280, 9000), 66, .62) + .3 * rough(shift(x, 1.33), 74, .7); return hall(breath(y, .3, 2200, 8000), .4, .16)
    y = x + .35 * shift(x, .5) + .22 * shift(x, 1.5); return hall(breath(y, .4, 1500, 8000), 2.0, .42)
def ghostly(x): y = x + .4 * shift(x, 1.007) + .35 * shift(x, .993); return hall(breath(y, .3, 2500, 9500), 1.7, .34)
def marked(x, d):
    if d.get('old'): x = aged(x)
    if d.get('air'): x = ghostly(x)
    if d.get('beast'): x = beastly(x, d['beast'])
    if d.get('helm'): x = helmed(x)
    return x
def even(x, db=-19.):
    """The same loudness for everybody, told over what is really voice."""
    x = band(x, 70, None); e = env(x, 40); on = e > e.max() * .09; k = 10 ** (db / 20) / np.sqrt((x[on] ** 2).mean()); x = x * k; p = np.abs(x); g = np.minimum(1, .86 / np.maximum(env(np.where(p > .5, p, 0), 4) * 1.35, .86)); x = x * g; return np.tanh(x * 1.02 / .92) * .92 if np.abs(x).max() > .92 else x
def trimmed(x, pad=(.03, .1)):
    e = env(x, 15); on = np.nonzero(e > e.max() * .02)[0]; a, b = max(0, on[0] - int(pad[0] * SR)), min(len(x), on[-1] + int(pad[1] * SR)); y = x[a:b].copy(); n = int(.006 * SR); y[:n] *= np.linspace(0, 1, n); m = int(.03 * SR); y[-m:] *= np.linspace(1, 0, m); return y

# ---- sentences ----------------------------------------------------------------------------------------------
def phrases(t):
    """As `phrases()` in prose.ts cuts them."""
    t = re.sub(r'\s+', ' ', t).strip(); out, a = [], 0
    for m in re.finditer(' ', t):
        i = m.start()
        if re.search(r'[.!?…][»”)*]*$', t[:i]) and re.match(r'[«“(¿¡*]*[A-ZÁÉÍÓÚÑÜ\d]', t[i + 1:]): out.append(t[a:i]); a = i + 1
    out.append(t[a:]); return [p for p in out if re.search(r'[^\W_]', p)]
def cuts(x, parts):
    """Where each sentence starts and ends: the silences that fall where one would expect them."""
    h = int(.01 * SR); n = len(x) // h; e = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1)) + 1e-7; db = 20 * np.log10(e / np.percentile(e, 95)); db = np.convolve(db, np.ones(3) / 3, 'same'); k = len(parts)
    on = np.nonzero(db > -34)[0]; a0, b0 = on[0], on[-1] + 1
    if k == 1: return [(max(0, a0 * .01 - .03), min(len(x) / SR, b0 * .01 + .08))]
    gaps = []; i = a0
    while i < b0:
        if db[i] < -30:
            j = i
            while j < b0 and db[j] < -28: j += 1
            if j - i >= 5: gaps.append((i, j))
            i = j
        i += 1
    if len(gaps) < k - 1: return None
    L = np.array([len(p) + 4 for p in parts], float); tot = b0 - a0; want = a0 + np.cumsum(L)[:-1] / L.sum() * tot; C = np.full((k, len(gaps) + 1), 1e9); C[0, 0] = 0; B = np.zeros((k, len(gaps) + 1), int); best = np.full((k, len(gaps)), 1e9); who = np.zeros((k, len(gaps)), int)
    for q in range(k - 1):
        for g, (i, j) in enumerate(gaps):
            c = abs((i + j) / 2 - want[q]) / max(22, tot * .07) - 1.15 * np.log(j - i)
            if q == 0: best[0, g] = c; continue
            if g: p = int(np.argmin(best[q - 1, :g])); best[q, g] = c + best[q - 1, p]; who[q, g] = p
    g = int(np.argmin(best[k - 2])); pick = [g]
    for q in range(k - 2, 0, -1): g = who[q, g]; pick.append(g)
    out = []; a = a0
    for g in pick[::-1]: i, j = gaps[g]; out.append((max(0, a * .01 - .03), i * .01 + .07)); a = j
    out.append((a * .01 - .03, min(len(x) / SR, b0 * .01 + .08))); return out

# ---- lips ---------------------------------------------------------------------------------------------------
SIL, A, E, I, O, U, PB, F, T, S, K, CH, RR = range(13)
def sounds(t):
    """Spanish from letters to what the mouth does."""
    t = re.sub(r'[*«»“”]', '', t.lower()); out = []; i = 0; fold = str.maketrans('áéíóúü', 'aeiouw')
    while i < len(t):
        c, d = t[i], t[i:i + 2]; n = t[i + 1:i + 2].translate(fold); n2 = t[i + 2:i + 3].translate(fold); step = 1
        if c in ',;:—.!?…': out.append(SIL)
        elif d == 'ch': out.append(CH); step = 2
        elif d == 'll': out.append(CH); step = 2
        elif d == 'rr': out.append(RR); step = 2
        elif d in ('qu', 'gu') and n2 in 'ei' and n2: out.append(K); step = 2
        elif d == 'gü': out += [K, U]; step = 2
        elif c in 'aá': out.append(A)
        elif c in 'eé': out.append(E)
        elif c in 'ií': out.append(I)
        elif c in 'oó': out.append(O)
        elif c in 'uúü': out.append(U)
        elif c == 'y': out.append(CH if n and n in 'aeiou' else I)
        elif c in 'pbvm': out.append(PB)
        elif c == 'f': out.append(F)
        elif c == 'c': out.append(T if n and n in 'ei' else K)
        elif c in 'zdtnl': out.append(T)
        elif c == 'r': out.append(RR if i == 0 or not t[i - 1].isalpha() else T)
        elif c in 's': out.append(S)
        elif c == 'x': out += [K, S]
        elif c in 'kgjq': out.append(K)
        elif c == 'ñ': out.append(CH)
        elif c == 'w': out.append(U)
        i += step
    q = []
    for p in out:
        if q and p == q[-1] and p in (SIL, T, S, PB): continue
        q.append(p)
    while q and q[0] == SIL: q.pop(0)
    while q and q[-1] == SIL: q.pop()
    return q or [A]
# loudness, hiss, front of the mouth, low hum: what each of them should look like
FACE = np.array([[-42, .2, 0, .5], [-3, .08, 0, .25], [-6, .12, .55, .35], [-9, .16, .95, .6], [-5, .05, -.7, .4], [-9, .05, -.95, .65], [-20, .12, -.1, .75], [-19, .55, .2, .3], [-15, .2, .25, .55], [-15, .95, .5, .1], [-19, .3, .1, .4], [-14, .6, .6, .35], [-14, .18, 0, .5]], float)
LONG = np.array([99, 11, 10, 9, 10, 9, 5, 6, 4, 7, 5, 6, 5]); SHORT = np.array([1, 2, 2, 1, 2, 1, 1, 2, 1, 2, 1, 2, 1])
HOP = .02
def features(x):
    n = int(HOP * SR); w = int(.03 * SR); m = max(1, len(x) // n); X = np.pad(x, (w // 2, w)); fr = np.stack([X[i * n:i * n + w] for i in range(m)]) * np.hanning(w); P = np.abs(np.fft.rfft(fr, 2048)) ** 2; f = np.fft.rfftfreq(2048, 1 / SR); b = lambda lo, hi: P[:, (f >= lo) & (f < hi)].sum(1) + 1e-9
    all_ = b(80, 9000); db = 10 * np.log10(all_); db -= np.percentile(db, 96); hiss = b(3600, 9000) / all_; hiss = np.clip(hiss * 1.6, 0, 1); fr_ = np.log(b(1700, 2900) / b(700, 1350)); fr_ = np.clip((fr_ + 1.1) / 1.9, -1.2, 1.2); hum = b(80, 420) / all_; return np.stack([np.clip(db, -50, 0), hiss, fr_, hum], 1)
def lips(x, text):
    """For each fiftieth of a second, what the mouth is at and how strongly: the letters laid along the sound they must be."""
    q = sounds(text); Y = features(x); n = len(Y); k = len(q)
    if n < k: q = q[:max(1, n)]; k = len(q)
    W = np.array([.075, 2.2, .75, .9]); C = (((Y[:, None] - FACE[q][None]) * W) ** 2).sum(-1); q_ = np.array(q); D = np.full((k, n + 1), 1e9); B = np.zeros((k, n + 1), int); cum = np.concatenate([np.zeros((1, k)), np.cumsum(C, 0)]); start = np.full(n + 1, 1e9); m = max(1, min(n, 8)); start[:m] = np.arange(m) * .8
    for i in range(k):
        lo, hi = SHORT[q_[i]], LONG[q_[i]]; c0 = start - cum[:, i]
        for d in range(lo, min(hi * 2, 60, n) + 1):
            c = c0[:n + 1 - d] + cum[d:, i] + max(0, d - hi * .6) ** 2 * .06; better = c < D[i, d:]; D[i, d:][better] = c[better]; B[i, d:][better] = np.nonzero(better)[0]
        start = D[i].copy()
        if q_[i] == SIL and i: start = np.minimum(start, D[i - 1] + .4) # a comma one runs over
    out = np.zeros(n, int); e = int(np.argmin(D[k - 1][max(1, n - 8):])) + max(1, n - 8); i = k - 1
    while i >= 0 and e > 0:
        if q_[i] == SIL and i and D[i - 1, e] + .4 < D[i, e]: i -= 1; continue
        s = B[i, e]; out[s:e] = q_[i]; e = s; i -= 1
    loud = np.clip((Y[:, 0] + 26) / 23, 0, 1); return out, loud

def opus(x, rate=28000):
    """A line as an Ogg Opus file."""
    import av
    y = resample_poly(x, 160, 147).astype(np.float32); buf = io.BytesIO(); c = av.open(buf, 'w', format='ogg'); s = c.add_stream('libopus', rate=48000, options=dict(application='audio', vbr='on', compression_level='10', frame_duration='40')); s.layout = 'mono'; s.bit_rate = rate; f = av.AudioFrame.from_ndarray(np.clip(y, -1, 1)[None], format='flt', layout='mono'); f.sample_rate = 48000; f.pts = 0
    fifo = av.AudioFifo(); fifo.write(f); n = s.codec_context.frame_size or 1920
    while (g := fifo.read(n, partial=True)) is not None: [c.mux(p) for p in s.encode(g)]
    [c.mux(p) for p in s.encode(None)]; c.close(); return buf.getvalue()
