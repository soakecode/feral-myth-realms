"""Reads aloud into VOICES/raw every line of script.json that no pack holds yet. Goes on where it left off. read.py [max seconds] [voices]"""
import hashlib, json, os, re, sys, time
import numpy as np
from cast import MOOD, SAY, V
from model import HOME, Reader, save
from scipy.signal import resample_poly
from fractions import Fraction
H = lambda voice, text, mood, k=0: hashlib.sha1(f'{voice}|{text}|{mood}|{k}'.encode()).hexdigest()[:12]
B36 = '0123456789abcdefghijklmnopqrstuvwxyz'
def named(voice, text, mood):
    """What a line is called among the recordings: the same as `named()` in reel.ts."""
    h = 2166136261; s = ''
    for c in f'{voice}|{mood or ""}|{text}': h = ((h ^ ord(c)) * 16777619) & 0xffffffff
    while h: h, r = divmod(h, 36); s = B36[r] + s
    return s or '0'
def plain(t):
    t = re.sub(r'[*«»“”]', '', t)
    for a, b in SAY: t = t.replace(a, b)
    return t.strip()
def style(reader, voice, mood):
    d = V[voice]; mix = dict(d['mix']); _, _, f, m, k = MOOD[mood]
    if k:
        w = sum(v for a, v in mix.items() if a[0] == 'F') / sum(mix.values()); mix = {a: v * (1 - k) for a, v in mix.items()}
        if w > 0: mix[f] = mix.get(f, 0) + k * w
        if w < 1: mix[m] = mix.get(m, 0) + k * (1 - w)
    return reader.style(mix)
def say(reader, voice, text, mood=None, k=0, steps=10):
    d = V[voice]; pace, thr, *_ = MOOD[mood]; r = d['r'] * thr; t = plain(text); n = len(t); quick = .9 if n < 14 else .96 if n < 30 else 1
    w = reader.say(t, style(reader, voice, mood), steps=steps, speed=d['v'] * pace * quick / r, seed=int(H(voice, text, mood, k)[:8], 16))
    q = Fraction(r).limit_denominator(120); return resample_poly(w, q.denominator, q.numerator).astype(np.float32) if q != 1 else w
def raw(voice, text, mood, k=0): return os.path.join(HOME, 'raw', H(voice, text, mood, k) + '.wav')
def script(): return [(j['pack'], j['voice'], j['text'], j.get('mood')) for j in json.load(open(os.path.join(HOME, 'script.json'), encoding='utf8'))]
def takes():
    """Lines whose first reading was no good, and which one was."""
    f = os.path.join(HOME, 'takes.json'); return json.load(open(f, encoding='utf8')) if os.path.exists(f) else {}
if __name__ == '__main__':
    from pack import packed
    end = time.time() + float(sys.argv[1] if len(sys.argv) > 1 else 1e9); only = sys.argv[2].split(',') if len(sys.argv) > 2 else None; other = takes(); have = packed(); os.makedirs(os.path.join(HOME, 'raw'), exist_ok=True); reader = None; made = 0
    for _, v, t, m in script():
        k = other.get(H(v, t, m), 0); f = raw(v, t, m, k)
        if re.fullmatch(r'\w+ \d', t) or os.path.exists(f) or (not k and named(v, t, m) in have) or (only and v not in only): continue
        if time.time() > end: print('there is more to read'); break
        reader = reader or Reader(int(os.environ.get('THREADS', 2))); w = say(reader, v, t, m, k); save(f + '.tmp', w, reader.sr); os.replace(f + '.tmp', f); made += 1
        if made % 20 == 0: print(made, flush=True)
    print(made, 'read')
