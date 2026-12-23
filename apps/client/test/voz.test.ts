import { describe, expect, it } from 'vitest';
import { phrase, type Mood } from '../src/realm/game/score';
import { sounds, speak, type Throat } from '../src/realm/game/speech';
import { HERO, SHOUTS } from '../src/realm/game/voice';

const man: Throat = { f0: 110, tract: 1 }, woman: Throat = { f0: 200, tract: 1.17 };
const level = (d: Float32Array) => { let e = 0, peak = 0; for (const x of d) { if (!Number.isFinite(x)) throw new Error('muestra rota'); e += x * x; peak = Math.max(peak, Math.abs(x)); } return { rms: Math.sqrt(e / d.length), peak }; };
/** Strongest repeat between 70 and 400 Hz, taken from the loudest stretch. */
const pitch = (d: Float32Array, sr: number) => {
  const n = 1024; let at = 0, top = 0; for (let i = 0; i + n * 2 < d.length; i += 256) { let e = 0; for (let j = 0; j < n; j++) e += d[i + j] ** 2; if (e > top) { top = e; at = i; } }
  let best = 0, lag = 1; for (let l = Math.floor(sr / 400); l < sr / 70; l++) { let c = 0; for (let j = 0; j < n; j++) c += d[at + j] * d[at + j + l]; if (c > best) { best = c; lag = l; } } return sr / lag;
};

describe('la voz de la isla', () => {
  it('acentúa cada palabra donde toca', () => {
    const beat = (w: string) => { const v = sounds(w).filter((s) => 'aeiou'.includes(s.p) && !s.glide); return v.findIndex((s) => s.stress) - v.length; };
    expect(['camino', 'ciudad', 'árbol', 'canción', 'médico', 'soldados'].map(beat)).toEqual([-2, -1, -2, -1, -3, -2]);
  });
  it('dice cualquier frase del juego sin romperse ni saturar', () => {
    const lines = Object.values(SHOUTS).flat() as string[]; expect(lines.length).toBeGreaterThan(20);
    for (const t of [...lines.slice(0, 24), '¿Quién anda ahí?', 'Trae 30 de hierro, 5 de oro y 112 de leña.', '¡Ay!']) { const d = speak(t, man), { rms, peak } = level(d); expect(peak, t).toBeLessThanOrEqual(1); expect(rms, t).toBeGreaterThan(0.02); expect(d.length / 22050, t).toBeGreaterThan(0.15); expect(d.length / 22050, t).toBeLessThan(0.4 + t.length * 0.16); }
  });
  it('un hombre suena más grave que una mujer', () => { const t = 'La isla no se rinde.', a = pitch(speak(t, man), 22050), b = pitch(speak(t, woman), 22050); expect(a).toBeGreaterThan(75); expect(a).toBeLessThan(160); expect(b).toBeGreaterThan(a * 1.35); });
  it('una frase vacía no da error', () => { for (const t of ['', '…', '¡!']) expect(() => speak(t, man)).not.toThrow(); });
  it('cada héroe tiene su propia garganta', () => { const f = Object.values(HERO).map((t) => t.f0); expect(new Set(f).size).toBe(f.length); });
});

describe('la música', () => {
  it('encadena frases con notas dentro de su compás en cualquier momento de la partida', () => {
    let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (const m of ['day', 'night', 'fight', 'deep', 'deepfight'] as Mood[]) for (let k = 0; k < 12; k++) for (const heat of [0, 0.5, 1]) { const p = phrase(m, k, heat, rnd); expect(p.secs, m).toBeGreaterThan(1); expect(p.gap).toBeGreaterThanOrEqual(0); for (const n of p.notes) { expect(n.at, m).toBeGreaterThanOrEqual(0); expect(n.at, m).toBeLessThan(p.secs + 1); expect(n.f).toBeGreaterThan(0); expect(n.f).toBeLessThan(4000); expect(n.v).toBeGreaterThan(0); expect(n.len).toBeGreaterThan(0); } }
  });
});
