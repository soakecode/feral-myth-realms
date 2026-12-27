"""Turns recordings into what the game plays: handfuls of lines, each with its sentences timed and what the lips do. Lines that are already in a pack and have not been read again are taken from there.
pack.py [max seconds]"""
import glob, hashlib, json, os, re, struct, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'public', 'realm', 'voces'); INDEX = os.path.join(HERE, '..', '..', 'src', 'realm', 'game', 'voices.json'); PLAIN = str.maketrans('áéíóúñÁÉÍÓÚÑ', 'aeiounAEIOUN')
def packed():
    """Every line of the present packs: length, sentences, lips and sound."""
    o = {}
    for f in glob.glob(os.path.join(OUT, '*.bin')):
        d = open(f, 'rb').read(); n = struct.unpack('<I', d[:4])[0]; p = 4 + n
        for k, secs, cut, l, s in json.loads(d[4:p]): o[k] = (secs, cut, d[p:p + l], d[p + l:p + l + s]); p += l + s
    return o
def dressed(voice, text, f):
    """A reading as it will be heard, with its times and its lips."""
    import shop as T; from cast import V
    if re.fullmatch(r'\w+ \d', text): text = 'a'
    x = T.even(T.marked(T.trimmed(T.load(f)), V[voice])); parts = T.phrases(text); secs = len(x) / T.SR; c = T.cuts(x, parts)
    if c is None: n = np.cumsum([0] + [len(p) + 4 for p in parts]) / sum(len(p) + 4 for p in parts) * secs; c = list(zip(n[:-1], n[1:]))
    q, loud = T.lips(x, text); return round(secs, 2), [round(float(v), 2) for p in c for v in p], (np.array(q, np.uint8) << 4 | np.round(loud * 15).astype(np.uint8)).tobytes(), T.opus(x)
if __name__ == '__main__':
    from read import H, HOME, named, raw, script, takes
    end = time.time() + float(sys.argv[1] if len(sys.argv) > 1 else 1e9); have = packed(); other = takes(); store = os.path.join(HOME, 'done'); os.makedirs(store, exist_ok=True); os.makedirs(OUT, exist_ok=True); packs = {}; names = {}; missing = []
    for p, v, t, m in script():
        k = named(v, t, m); assert names.setdefault(k, (v, t, m)) == (v, t, m), 'two lines with one name'; f = raw(v, t, m, other.get(H(v, t, m), 0)); g = os.path.join(store, os.path.basename(f)[:-4] + '.npz')
        if os.path.exists(f):
            if not os.path.exists(g) or os.path.getmtime(g) < os.path.getmtime(f):
                if time.time() > end: print('there is more to dress'); sys.exit(2)
                secs, cut, lips, ogg = dressed(v, t, f); np.savez(g + '.tmp.npz', secs=secs, cut=cut, lips=np.frombuffer(lips, np.uint8), ogg=np.frombuffer(ogg, np.uint8)); os.replace(g + '.tmp.npz', g)
            z = np.load(g); have[k] = (float(z['secs']), [float(x) for x in z['cut']], z['lips'].tobytes(), z['ogg'].tobytes())
        if k in have: packs.setdefault(p, {})[k] = have[k]
        else: missing.append(f'{v}: {t}')
    for f in glob.glob(os.path.join(OUT, '*.bin')): os.remove(f)
    index = {}; total = 0; secs = 0
    for p, l in sorted(packs.items()):
        j = json.dumps([[k, e[0], e[1], len(e[2]), len(e[3])] for k, e in l.items()], separators=(',', ':')).encode(); d = struct.pack('<I', len(j)) + j + b''.join(e[2] + e[3] for e in l.values()); f = f'{p.translate(PLAIN)}.{hashlib.sha1(d).hexdigest()[:8]}.bin'; open(os.path.join(OUT, f), 'wb').write(d); index[p] = [f, ' '.join(l)]; total += len(d); secs += sum(e[0] for e in l.values())
    json.dump(index, open(INDEX, 'w', encoding='utf8', newline='\n'), ensure_ascii=False, separators=(',', ':')); print(f'{sum(map(len, packs.values()))} lines in {len(index)} packs, {total / 1e6:.1f} MB, {secs / 60:.0f} min of speech; index {os.path.getsize(INDEX) / 1e3:.1f} KB; not recorded: {len(missing)}', *missing[:6], sep='\n  ')
