"""Listens to what the game plays and writes down what is understood of each line, to find the ones that were read badly. Goes on where it left off, a few lines of each voice at a time.
check.py [max seconds] [voices] ; check.py bad [below] lists the worst; check.py again [below] asks for another reading of them, and then read.py and pack.py do it"""
import collections, difflib, io, json, os, re, sys, time, unicodedata
import numpy as np
from pack import packed
from read import H, HOME, named, script, takes
from scipy.signal import resample_poly
LOG = os.path.join(HOME, 'heard.json'); heard = json.load(open(LOG, encoding='utf8')) if os.path.exists(LOG) else {}
def sounds(t):
    """Letters as they sound, so that a spelling nobody can hear does not count."""
    t = ''.join(c for c in unicodedata.normalize('NFD', t.lower().replace('ñ', 'ny')) if c.isalpha())
    for a, b in ((r'qu(?=[ei])', 'k'), (r'c(?=[ei])', 's'), (r'g(?=[ei])', 'j'), (r'gu(?=[ei])', 'g'), ('ch', 'x'), ('h', ''), ('v', 'b'), ('z', 's'), ('ll', 'y'), ('c', 'k'), ('w', 'gu'), (r'(.)\1', r'\1')): t = re.sub(a, b, t)
    return t
def sound(ogg):
    import av
    with av.open(io.BytesIO(ogg)) as f: x = np.concatenate([a.to_ndarray().reshape(-1) if a.format.is_planar else a.to_ndarray().reshape(-1, len(a.layout.channels))[:, 0] for a in f.decode(audio=0)]); r = f.streams.audio[0].rate
    x = x.astype(np.float32); x = x / 32768 if abs(x).max() > 2 else x; return resample_poly(x, 1, r // 16000).astype(np.float32)
def score(text, got): return round(difflib.SequenceMatcher(None, sounds(text), sounds(got), autojunk=False).ratio(), 3)
def lines():
    have = packed(); other = takes(); seen = set()
    for _, v, t, m in script():
        k = named(v, t, m); id = f'{k}:{other.get(H(v, t, m), 0)}'
        if k in have and k not in seen and not re.fullmatch(r'\w+ \d', t) and len(t) > 9: seen.add(k); yield id, v, t, m, have[k]
if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] in ('bad', 'again'):
        low = float(a[1]) if len(a) > 1 else .8; bad = sorted((heard[i][0], v, t, heard[i][1], m) for i, v, t, m, _ in lines() if i in heard and heard[i][0] < low); other = takes()
        for s, v, t, g, m in bad: print(f'{s:.2f} {v}: {t}\n        -> {g}'); other[H(v, t, m)] = other.get(H(v, t, m), 0) + 1
        if a[0] == 'again': json.dump(other, open(os.path.join(HOME, 'takes.json'), 'w', encoding='utf8'), indent=0)
        print(len(bad), 'of', sum(i in heard for i, *_ in lines()), 'below', low); sys.exit()
    from faster_whisper import WhisperModel
    end = time.time() + float(a[0] if a else 1e9); only = a[1].split(',') if len(a) > 1 else None; todo = [l for l in lines() if l[0] not in heard and (not only or l[1] in only)]; n = collections.Counter(); todo.sort(key=lambda l: (n.update([l[1]]), n[l[1]] // 8, l[1])[1:]); M = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=int(os.environ.get('THREADS', 2))); print(len(todo), 'to hear', flush=True)
    while todo and time.time() < end:
        X, at, T, got = [], [], 0, []
        while todo and (not at or T + todo[0][4][0] + .8 < 28): l = todo.pop(0); x = sound(l[4][3]); at.append((T, T + len(x) / 16000)); got.append((l, [])); X += [x, np.zeros(12800, np.float32)]; T += len(x) / 16000 + .8
        for s in M.transcribe(np.concatenate(X), language='es', beam_size=1, condition_on_previous_text=False, vad_filter=False, word_timestamps=True)[0]:
            for w in s.words or []: c = (w.start + w.end) / 2; got[min(range(len(at)), key=lambda i: max(at[i][0] - c, c - at[i][1], 0))][1].append(w.word)
        for (id, v, t, m, _), w in got: g = ''.join(w).strip(); heard[id] = [score(t, g), g]
        json.dump(heard, open(LOG + '.tmp', 'w', encoding='utf8'), ensure_ascii=False, indent=0); os.replace(LOG + '.tmp', LOG); print(len(heard), 'heard,', len(todo), 'left', flush=True)
