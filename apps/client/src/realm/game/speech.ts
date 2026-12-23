/*
 * Spanish read aloud by rule. Letters become sounds, sounds become targets for five formants, and a glottal
 * pulse (or noise) goes through them. Nothing is recorded, so every throat on the island can be different.
 */
export interface Throat {
  /** Pitch in Hz. */ f0: number;
  /** Length of the vocal tract: 1 a man, 1.17 a woman, 1.3 a child, below 1 something larger. */ tract: number;
  rate?: number; /** Air in the voice, 0 to 1. */ breath?: number; /** Hoarseness, 0 to 1. */ rough?: number;
  /** How much the melody moves; 1 is a normal conversation. */ range?: number; /** Shouted: tense and bright. */ shout?: boolean; /** How far the pitch sinks by the end, 0 to 1. */ fall?: number;
}
type Sound = { p: string; stress: boolean; end: boolean; glide?: boolean };
interface Seg { f: [number, number, number]; ms: number; /** voiced, noise */ v: number; n: number; /** where the noise sits and how wide */ nf: number; nb: number; tone: number; /** air instead of voice through the same throat */ h: number; bw: number; /** a slide between two vowels */ slow?: boolean }

const HISS = 0.62;
const V: Record<string, [number, number, number]> = { a: [760, 1350, 2550], e: [460, 1950, 2620], i: [290, 2300, 3000], o: [480, 930, 2500], u: [320, 720, 2400] };
/** Loose words that carry no beat of their own. */
const WEAK = new Set('el la los las lo le les un una unos unas de del a al y e o u que en con por para se me te nos os mi tu su mis tus sus si no ni es ha he'.split(' '));
const strong = (c: string) => 'aeoáéíóú'.includes(c), vowel = (c: string) => 'aeiouáéíóúü'.includes(c), plain = (c: string) => 'aeiouu'['áéíóúü'.indexOf(c)] ?? c;
const SMALL = 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince'.split(' '), TENS = ['', 'dieci', 'veinti', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const number = (n: number): string => (n < 16 ? SMALL[n] : n < 30 ? (n === 20 ? 'veinte' : TENS[Math.floor(n / 10)] + SMALL[n % 10]) : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? ` y ${SMALL[n % 10]}` : '') : n === 100 ? 'cien' : String(n).split('').map((d) => SMALL[+d]).join(' '));

/** The sounds of one word, with the beat on the right vowel. */
export function sounds(word: string): Sound[] {
  const w = word.toLowerCase(), out: Array<Sound & { nucleus?: boolean; mark?: boolean }> = [];
  for (let i = 0; i < w.length; i++) {
    const c = w[i], n = w[i + 1] ?? '', prev = w[i - 1] ?? '', soft = 'eiéí'.includes(n) && n !== ''; const put = (p: string) => out.push({ p, stress: false, end: false });
    if (vowel(c)) {
      if (c === 'u' && (prev === 'q' || (prev === 'g' && soft))) continue; const weak = 'iuü'.includes(c), glide = weak && ((vowel(n) && strong(n)) || (vowel(prev) && strong(prev) && !(prev === 'u' && w[i - 2] === 'q')) || (weak && 'iu'.includes(n) && n !== '' && n !== c));
      if (glide && i === 0 && c === 'u') put('g'); out.push({ p: plain(c), stress: false, end: false, glide, nucleus: !glide, mark: 'áéíóú'.includes(c) }); continue;
    }
    switch (c) {
      case 'h': if (n === 'u' && vowel(w[i + 2] ?? '')) put('g'); break;
      case 'c': if (n === 'h') { put('C'); i++; } else put(soft ? 'T' : 'k'); break;
      case 'z': put('T'); break; case 'q': put('k'); break; case 'g': put(soft ? 'x' : 'g'); break; case 'j': put('x'); break; case 'v': put('b'); break; case 'ñ': put('N'); break; case 'x': put('k'); put('s'); break; case 'w': put('g'); out.push({ p: 'u', stress: false, end: false, glide: true }); break;
      case 'l': if (n === 'l') { put('y'); i++; } else put('l'); break;
      case 'r': if (n === 'r') { put('R'); i++; } else put(!prev || 'nls'.includes(prev) ? 'R' : 'r'); break;
      case 'y': if (!n || !vowel(n)) out.push({ p: 'i', stress: false, end: false, glide: vowel(prev), nucleus: !vowel(prev) }); else put('y'); break;
      default: if (/[a-z]/.test(c)) put(c);
    }
  }
  const N = out.filter((s) => s.nucleus), mark = N.find((s) => s.mark), last = w[w.length - 1] ?? ''; if (!WEAK.has(w) || mark) { const b = mark ?? (N.length < 2 ? N[0] : 'aeiouns'.includes(last) ? N[N.length - 2] : N[N.length - 1]); if (b) b.stress = true; } if (out.length) out[out.length - 1].end = true;
  return out.map(({ p, stress, end, glide }) => ({ p, stress, end, glide }));
}

/** Sounds with their neighbours in mind: length, melody and where the tongue is. */
function plan(text: string, o: Throat): Seg[] {
  const S: Seg[] = [], range = o.range ?? 1, rest = (ms: number) => S.push({ f: [500, 1500, 2500], ms, v: 0, n: 0, nf: 3000, nb: 1500, tone: 1, h: 0, bw: 1 });
  const parts = text.replace(/\d+/g, (d) => number(+d)).replace(/[«»"()]/g, '').split(/(?<=[.,;:…?!])\s*/).filter((p) => /[\p{L}]/u.test(p));
  for (const part of parts) {
    const ask = part.includes('?'), cry = part.includes('!') || !!o.shout, seq = part.split(/\s+/).flatMap((w) => sounds(w.replace(/[^\p{L}]/gu, ''))); if (!seq.length) continue;
    const beats = seq.filter((s) => s.stress).length, comma = /[,;:]\s*$/.test(part); let beat = 0;
    seq.forEach((s, i) => {
      const next = seq[i + 1], prev = seq[i - 1], k = i / Math.max(1, seq.length - 1), nv = next && V[next.p] ? V[next.p] : V[prev && V[prev.p] ? prev.p : 'e'], tail = i >= seq.length - 2;
      // falls gently, climbs on each beat, and the end says whether it was a question
      let tone = 1 + range * (0.11 - 0.2 * k); if (s.stress) { beat++; tone += range * (cry ? 0.24 : 0.13) * (beat === beats && !ask && !cry ? 0.45 : 1); } if (ask && beat >= beats) tone += range * (tail ? 0.42 : 0.12); else if (tail && comma) tone += range * 0.09; else if (tail) tone -= range * 0.12;
      const put = (f: [number, number, number], ms: number, v: number, n = 0, nf = 3000, nb = 1500, h = 0, bw = 1) => S.push({ f, ms, v, n, nf, nb, tone, h, bw }), after = !prev || S[S.length - 1]?.v === 0, nasal = prev && 'mnN'.includes(prev.p);
      if (V[s.p]) { const f = V[s.p], long = s.glide ? 58 : s.stress ? (tail ? 150 : 104) : tail ? 108 : 68; put(s.glide ? [f[0] + 30, f[1], f[2]] : f, long * (cry && s.stress ? 1.22 : 1), s.glide ? 0.9 : s.stress ? 1 : 0.88); S[S.length - 1].slow = s.glide || !!prev?.glide || !!(prev && V[prev.p]); return; }
      switch (s.p) {
        case 'm': put([260, 1050, 2200], 66, 0.6, 0, 0, 0, 0, 1.6); break; case 'n': { const f = next?.p; if (f === 'p' || f === 'b') put([260, 1050, 2200], 58, 0.6, 0, 0, 0, 0, 1.6); else if (f === 'k' || f === 'g' || f === 'x') put([270, 1900, 2350], 58, 0.55, 0, 0, 0, 0, 1.6); else put([270, 1550, 2600], 58, 0.6, 0, 0, 0, 0, 1.6); break; } case 'N': put([270, 2150, 2900], 78, 0.6, 0, 0, 0, 0, 1.5); break;
        case 'l': put([350, 1350, 2750], 56, 0.72, 0, 0, 0, 0, 1.2); break; case 'y': put([290, 2150, 2900], 62, 0.5, 0.05, 3200, 1500); break;
        case 'r': put([420, 1400, 2300], 14, 0.6); put([330, 1450, 2300], 20, 0.12); put([420, 1400, 2300], 12, 0.62); break; case 'R': for (let j = 0; j < 3; j++) { put([360, 1350, 2150], 17, 0.1, 0.02, 2200, 1500); put([450, 1350, 2200], 21, 0.6); } break;
        case 'b': if (after || nasal) { put([210, 850, 2100], 52, 0.14); put([300, Math.min(950, nv[1]), 2200], 14, 0.7, 0.3, 900, 900); } else put([330, Math.min(1050, nv[1] * 0.8), 2250], 50, 0.58); break;
        case 'd': if (after || nasal || prev?.p === 'l') { put([210, 1700, 2650], 50, 0.14); put([300, 1700, 2650], 14, 0.65, 0.35, 3400, 1500); } else put([340, 1550, 2600], next ? 46 : 60, next ? 0.55 : 0.25, 0.025, 4500, 2500); break;
        case 'g': { const q = Math.max(950, Math.min(2150, nv[1] * 1.08)); if (after || nasal) { put([210, q, 2400], 52, 0.13); put([300, q, 2400], 16, 0.6, 0.32, q, 600); } else put([330, q, 2400], 50, 0.55); break; }
        case 'p': put([230, 850, 2100], 74, 0); put([330, 900, 2200], 12, 0, 0.6, 900, 900, 0.25); break; case 't': put([230, 1750, 2650], 72, 0); put([330, 1750, 2650], 15, 0, 0.62, 3700, 1600, 0.25); break;
        case 'k': { const q = Math.max(1050, Math.min(2500, nv[1] * 1.12)); put([230, q, 2450], 68, 0); put([330, q, 2450], 24, 0, 0.8, q, 520, 0.3); break; }
        case 'C': put([230, 1950, 2750], 58, 0); put([300, 1950, 2750], 62, 0, 0.62, 3300, 1300); break;
        case 's': put([320, 1700, 2650], next ? 88 : 104, 0, 0.62, 5400, 1500); break; case 'T': put([320, 1450, 2600], next ? 88 : 104, 0, 0.32, 5600, 4500); break; case 'f': put([320, 1100, 2300], 88, 0, 0.3, 4200, 5000); break; case 'x': { const q = Math.max(1200, Math.min(2500, nv[1] * 1.06)); put([400, q, 2500], 82, 0, 0.5, q, 700, 0.6); break; }
      }
    });
    rest(comma ? 130 : 230);
  }
  return S;
}

/** Reads a sentence. The result is mono, at the rate asked for. */
export function speak(text: string, o: Throat, sr = 22050): Float32Array<ArrayBuffer> {
  const segs = plan(text, o), rate = o.rate ?? 1, L = segs.map((s) => Math.max(1, Math.round((s.ms / 1000 / rate) * sr))), total = L.reduce((a, b) => a + b, 0) + Math.round(sr * 0.05), d = new Float32Array(total); if (!segs.length) return d;
  const breath = o.breath ?? 0.1, rough = o.rough ?? 0, tract = o.tract, F = [500, 1500, 2500, 3550, 4500, 5700, 7000], cur = [500 * tract, 1500 * tract, 2500 * tract], y1 = new Float64Array(12), y2 = new Float64Array(12), A = new Float64Array(12), B = new Float64Array(12), C = new Float64Array(12), nyq = sr * 0.46;
  const tune = (k: number, f: number, bw: number) => { const r = Math.exp((-Math.PI * bw) / sr); C[k] = -r * r; B[k] = 2 * r * Math.cos((2 * Math.PI * Math.min(f, nyq)) / sr); A[k] = 1 - B[k] - C[k]; }, run = (k: number, x: number) => { const y = A[k] * x + B[k] * y1[k] + C[k] * y2[k]; y2[k] = y1[k]; y1[k] = y; return y; };
  // the mouth starts moving towards the next sound a little before it is heard
  const lead = Math.round(0.026 * sr), pace = (ms: number) => 1 - Math.exp(-16 / ((ms / 1000) * sr)), kf = pace(21 / rate), ks = pace(34 / rate), ka = pace(9), kn = pace(6), kt = pace(38); let si = 0, left = L[0], v = 0, n = 0, h = 0, tone = segs[0].tone, bw = 1, ph = 0, f0 = o.f0, drift = 0, wob = 1, tilt = 0, half = 1, peak = 0, nf = 3000, nb = 1500, edge = 0.5, hp1 = 0, hp2 = 0; const oq = o.shout ? 0.54 : 0.62, soft = o.shout ? 1 : 0.8;
  for (let i = 0; i < total; i++) {
    if (left-- <= 0 && si < segs.length - 1) { si++; left = L[si] - 1; } const s = segs[si], ahead = left < Math.min(lead, L[si] * 0.45) && si < segs.length - 1 ? segs[si + 1] : s;
    if (i % 16 === 0) {
      const end = si === segs.length - 1 && left <= 0; for (let k = 0; k < 3; k++) cur[k] += (ahead.f[k] * tract - cur[k]) * (ahead.slow ? ks : kf); v += ((end ? 0 : s.v) - v) * ka; n += ((end ? 0 : s.n) - n) * kn; h += ((end ? 0 : s.h) - h) * ka; tone += (s.tone - tone) * kt; bw += (s.bw - bw) * ka; if (s.n) { nf = s.nf; nb = s.nb; }
      drift += (Math.random() - 0.5) * 0.004 - drift * 0.02; f0 = o.f0 * tone * (1 + drift + 0.006 * Math.sin(i * 0.0016)) * (1 - (o.fall ?? 0) * (i / total));
      tune(0, cur[0], 70 * bw + (o.shout ? 25 : 0)); tune(1, cur[1], 95 * bw); tune(2, cur[2], 140 * bw); tune(3, F[3] * tract, 230); tune(4, F[4] * tract, 320); tune(5, F[5] * tract, 420); tune(6, F[6] * tract, 600); tune(7, nf * (0.5 + 0.5 * tract), nb); tune(8, Math.min(9000, nf * 1.5), nb * 1.3); edge = 1 - Math.exp((-2 * Math.PI * Math.min(4200, nf * 0.72)) / sr);
    }
    ph += f0 / sr; if (ph >= 1) { ph -= 1; half = half === 1 && rough > 0 ? 1 - rough * 0.55 : 1; wob = half * (1 + (Math.random() - 0.5) * (0.05 + rough * 0.35)); }
    // glottal pulse: opens slowly, shuts at once
    const q = ph / oq, dt = f0 / sr / oq; let g = q < 1 ? 2 * q - 3 * q * q : 0; if (q < 1 && q > 1 - dt) { const t = (q - 1) / dt; g += (t * t + 2 * t + 1) * 0.5; } else if (q >= 1 && q < 1 + dt) { const t = (q - 1) / dt; g += (t * t - 2 * t + 1) * -0.5; }
    tilt += (g - tilt) * soft; const noise = Math.random() * 2 - 1, air = noise * (breath * 0.5 * v * (q < 1 ? 1 : 0.35) + h * 0.55); let x = tilt * v * wob * 1.5 + air; for (let k = 0; k < 7; k++) x = run(k, x); hp1 += (noise * n - hp1) * edge; const c1 = noise * n - hp1; hp2 += (c1 - hp2) * edge; const fr = c1 - hp2; x += (run(7, fr) * 0.8 + run(8, fr) * 0.4) * HISS;
    d[i] = x; peak = Math.max(peak, Math.abs(x));
  }
  const push = 1.35 + rough * 1.2 + (o.shout ? 0.7 : 0); if (peak > 0) for (let i = 0; i < total; i++) d[i] = Math.tanh((d[i] / peak) * push) * 0.82; return d;
}
