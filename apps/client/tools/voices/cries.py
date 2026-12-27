"""Effort, pain and the last breath: short shouts read by each voice, then pushed as somebody out of breath would. cries.py [max seconds] [voices]"""
import os, re, sys, time
import numpy as np
import shop as T
from cast import V
from model import Reader, f0, save
from read import H, raw, script, style
WORD = {'push': ['¡Ha!', '¡Ah!', '¡Eh!', '¡Agh!'], 'hurt': ['¡Agh!', '¡Ay!', '¡Eh!', '¡Ah!'], 'fall': ['¡Aaah!', '¡Agh!', '¡Aah!']}
# pace, how much higher it starts and ends, seconds, hoarseness, breath
FORCE = {'push': (1.15, 1.42, 1.12, .42, .2, .2), 'hurt': (1.1, 1.62, 1.08, .5, .3, .2), 'fall': (.72, 1.5, .74, 1.15, .28, .3)}
def pushed(x, up):
    """Another pitch from the same throat: the beats of the voice are found and laid closer together or further apart. `up` is asked at every second of the result."""
    p = f0(x, T.SR); n = len(x); per = np.where(p > 0, T.SR / np.maximum(p, 1), 0); at = lambda i: per[min(len(per) - 1, max(0, int(i / (.01 * T.SR)) - 1))] if len(per) else 0; marks = []; i = int(.004 * T.SR)
    while i < n:
        w = at(i) or .006 * T.SR; a, b = int(max(0, i - w * .3)), int(min(n, i + w * .3)); m = a + int(np.argmax(x[a:b])) if at(i) and b > a else int(i); marks.append((m, w, bool(at(i)))); i = max(m + w, i + w * .5)
    y = np.zeros(n + 4096); t = marks[0][0]; M = np.array([m[0] for m in marks])
    while t < n:
        k = int(np.argmin(np.abs(M - t))); m, w, v = marks[k]; W = int(w); g = x[max(0, m - W):m + W]; o = int(t) - (m - max(0, m - W)); h = np.hanning(2 * W)[W - (m - max(0, m - W)):][:len(g)]; a = max(0, -o); e = min(len(y), o + len(g)); y[o + a:e] += (g * h)[a:e - o]; t += w / (up(t / n) if v else 1)
    return y[:n]
def cry(reader, voice, kind, k, seed):
    """One take and how good it is: a single shout, mostly voice, of a likely length."""
    pace, hi, lo, secs, hoarse, air = FORCE[kind]; d = V[voice]; x = T.trimmed(reader.say(WORD[kind][k], style(reader, voice, 'urgent' if kind != 'fall' else 'sad'), steps=10, speed=d['v'] * pace / d['r'], seed=seed), (.015, .05)); e = T.env(x, 18); on = e > e.max() * .22; beats = int(np.sum(np.diff(on.astype(int)) == 1) + on[0]); p = f0(x, T.SR); v = p[p > 0]
    good = (beats == 1) * 2 + min(1, len(v) / max(1, len(p)) / .5) - (abs(np.median(v) - (118 if 'M' in ''.join(d['mix']) else 205)) / 90 if len(v) else 3); r = d['r']
    y = pushed(x, lambda u: hi + (lo - hi) * u ** .7); y = np.interp(np.arange(int(len(y) / r)) * r, np.arange(len(y)), y); n = len(y); t = np.arange(n) / T.SR; y = T.rough(y, 72, hoarse, seed % 97); y = y + T.band(y, 1100, 4200) * .7; y = T.breath(np.tanh(y / (np.abs(y).max() + 1e-6) * 1.7) * .6, air, 1400, 7000, seed % 89)
    a = int(np.nonzero(T.env(y, 10) > T.env(y, 10).max() * .12)[0][0]); y = y[max(0, a - int(.008 * T.SR)):]; m = int(secs * T.SR); g = np.ones(len(y)); f = int(.16 * T.SR if kind != 'fall' else .5 * T.SR); q = max(0, min(len(y), m) - f); g[q:] = np.maximum(0, 1 - np.arange(len(y) - q) / f) ** 1.6; return (y * g)[:m].astype(np.float32), good
if __name__ == '__main__':
    end = time.time() + float(sys.argv[1] if len(sys.argv) > 1 else 1e9); only = sys.argv[2].split(',') if len(sys.argv) > 2 else None; reader = None; n = 0
    for _, v, t, m in script():
        if not re.fullmatch(r'\w+ \d', t) or os.path.exists(raw(v, t, m)) or (only and v not in only): continue
        if time.time() > end: print('there is more to shout'); break
        reader = reader or Reader(int(os.environ.get('THREADS', 3))); kind, k = t.split(); seed = int(H(v, t, m)[:7], 16); best = max((cry(reader, v, kind, int(k), seed + j) for j in range(3)), key=lambda c: c[1]); save(raw(v, t, m), best[0] / (np.abs(best[0]).max() + 1e-6) * .8, T.SR); n += 1
        if n % 11 == 0: print(v, n, flush=True)
    print(n, 'shouted')
