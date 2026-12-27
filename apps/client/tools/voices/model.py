"""Spanish speech from the Supertonic 3 model, on this machine. The model (onnx/ and voice_styles/) is expected in MODEL."""
import json, os, re
from unicodedata import normalize
import numpy as np, onnxruntime as ort
HOME = os.environ.get('VOICES') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.cache', 'voices'); D = os.environ.get('MODEL') or os.path.join(HOME, 'model')
class Reader:
    def __init__(s, threads=3):
        o = ort.SessionOptions(); o.intra_op_num_threads = threads; o.enable_mem_pattern = False; o.enable_cpu_mem_arena = False
        L = lambda n: ort.InferenceSession(os.path.join(D, 'onnx', n + '.onnx'), sess_options=o, providers=['CPUExecutionProvider'])
        s.dp, s.te, s.ve, s.vo = L('duration_predictor'), L('text_encoder'), L('vector_estimator'), L('vocoder')
        s.ix = json.load(open(os.path.join(D, 'onnx', 'unicode_indexer.json'))); c = json.load(open(os.path.join(D, 'onnx', 'tts.json')))
        s.sr = c['ae']['sample_rate']; s.hop = c['ae']['base_chunk_size'] * c['ttl']['chunk_compress_factor']; s.dim = c['ttl']['latent_dim'] * c['ttl']['chunk_compress_factor']; s.st = {}
    def style(s, mix):
        """mix: {'M1': .7, 'F2': .3}"""
        t = d = 0
        for k, w in mix.items():
            if k not in s.st:
                j = json.load(open(os.path.join(D, 'voice_styles', k + '.json'))); s.st[k] = [np.array(j[a]['data'], np.float32).reshape(j[a]['dims']) for a in ('style_ttl', 'style_dp')]
            t = t + s.st[k][0] * w; d = d + s.st[k][1] * w
        n = sum(mix.values()); return (t / n).astype(np.float32), (d / n).astype(np.float32)
    def ids(s, text, lang='es'):
        t = re.sub(r'\s+', ' ', normalize('NFKD', text)).strip()
        if not re.search(r'[.!?;:,)\]…»]$', t): t += '.'
        t = f'<{lang}>{t}</{lang}>'; a = np.array([[s.ix[ord(c)] for c in t]], np.int64); return a, np.ones((1, 1, a.shape[1]), np.float32)
    def say(s, text, style, steps=12, speed=1.0, seed=1):
        a, m = s.ids(text); ttl, dp = style; dur = s.dp.run(None, {'text_ids': a, 'style_dp': dp, 'text_mask': m})[0] / speed
        n = int(dur[0] * s.sr); T = (n + s.hop - 1) // s.hop; rng = np.random.default_rng(seed); x = rng.standard_normal((1, s.dim, T)).astype(np.float32); lm = np.ones((1, 1, T), np.float32)
        e = s.te.run(None, {'text_ids': a, 'style_ttl': ttl, 'text_mask': m})[0]
        for i in range(steps): x = s.ve.run(None, {'noisy_latent': x, 'text_emb': e, 'style_ttl': ttl, 'text_mask': m, 'latent_mask': lm, 'current_step': np.array([i], np.float32), 'total_step': np.array([steps], np.float32)})[0]
        return s.vo.run(None, {'latent': x})[0].reshape(-1)[:n]
def save(p, w, sr):
    import wave
    with wave.open(p, 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(sr); f.writeframes((np.clip(w, -1, 1) * 32767).astype(np.int16).tobytes())
def f0(w, sr):
    """Pitch by autocorrelation, one value each 10 ms; 0 where there is none."""
    from scipy.signal import resample_poly
    y = resample_poly(w, 160, 441) if sr == 44100 else w; r = 16000; n = 640; out = []
    for i in range(0, len(y) - n, 160):
        z = y[i:i + n] * np.hanning(n); e = np.dot(z, z)
        if e < 1e-3: out.append(0); continue
        c = np.fft.irfft(np.abs(np.fft.rfft(z, 2048)) ** 2); lo, hi = r // 420, r // 60; k = lo + int(np.argmax(c[lo:hi])); out.append(r / k if c[k] > .38 * c[0] else 0)
    return np.array(out)
