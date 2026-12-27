import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { phrases } from '../src/realm/game/prose';
import { caf, named, recorded, shaped, unpack, type Take } from '../src/realm/game/reel';
import { phrase, type Mood } from '../src/realm/game/score';
import { NEWCOMERS, SOULS } from '../src/realm/game/town';
import { CRIES, KIN, SHOUTS, SOUND, keyOf } from '../src/realm/game/voice';
import INDEX from '../src/realm/game/voices.json';
import { script } from '../tools/voices/script';

const HOME = join(__dirname, '../public/realm/voces'), FILES = INDEX as unknown as Record<string, [string, string]>, jobs = script(), said = jobs.filter((j) => !/^\w+ \d$/.test(j.text));
const all = new Map<string, Take>(); for (const [file] of Object.values(FILES)) { const b = readFileSync(join(HOME, file)); for (const [k, t] of unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)) all.set(k, t); }

describe('las voces grabadas', () => {
  it('cada frase del guion está grabada con la voz de quien la dice', () => { const lost = jobs.filter((j) => !recorded(named(j.voice, j.text, j.mood))).map((j) => `${j.voice}: ${j.text}`); expect(lost).toEqual([]); });
  it('no sobra ni falta ningún archivo', () => { expect(readdirSync(HOME).sort()).toEqual(Object.values(FILES).map((f) => f[0]).sort()); for (const [file, keys] of Object.values(FILES)) { expect(existsSync(join(HOME, file)), file).toBe(true); for (const k of keys.split(' ')) expect(all.has(k), `${file} ${k}`).toBe(true); } });
  it('cada frase tiene su sonido, sus pausas y sus labios', () => {
    for (const j of said) {
      const t = all.get(named(j.voice, j.text, j.mood))!, w = `${j.voice}: ${j.text}`, letters = j.text.replace(/[^\p{L}]/gu, '').length; expect(String.fromCharCode(...t.file.subarray(0, 4)), w).toBe('OggS'); expect(t.secs, w).toBeGreaterThan(0.18); expect(t.secs, w).toBeLessThan(2.4 + letters * 0.16); expect(t.secs, w).toBeGreaterThan(letters * 0.034);
      expect(t.cut.length, w).toBe(phrases(j.text).length * 2); for (let i = 1; i < t.cut.length; i++) expect(t.cut[i], w).toBeGreaterThanOrEqual(t.cut[i - 1] - 0.12); expect(t.cut[t.cut.length - 1], w).toBeLessThanOrEqual(t.secs + 0.05); expect(Math.abs(t.lips.length / 50 - t.secs), w).toBeLessThan(0.1);
    }
  });
  it('los labios se mueven con lo que se dice y se cierran al final', () => {
    const o = new Float32Array(5); let open = 0, shut = 0, n = 0; for (const j of said.slice(0, 200)) { const t = all.get(named(j.voice, j.text, j.mood))!; for (let s = 0; s < t.secs; s += 1 / 30) { shaped(t.lips, s, o); for (const x of o) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1.001); } n++; open += +(o[0] > 0.25); shut += +(o[3] > 0.5); } expect(shaped(t.lips, t.secs + 0.2, o)).toBe(false); expect(Math.max(...o)).toBe(0); }
    expect(open / n).toBeGreaterThan(0.2); expect(open / n).toBeLessThan(0.85); expect(shut / n).toBeGreaterThan(0.02);
  });
  it('se pueden envolver para los navegadores que no abren Ogg', () => {
    for (const j of said.slice(0, 40)) { const t = all.get(named(j.voice, j.text, j.mood))!, d = caf(t.file), v = new DataView(d), word = (p: number) => String.fromCharCode(...new Uint8Array(d, p, 4)); expect(word(0)).toBe('caff'); let p = 8; const seen: string[] = []; let secs = 0; while (p < d.byteLength) { const n = v.getUint32(p + 8); seen.push(word(p)); if (word(p) === 'pakt') secs = v.getUint32(p + 24) / 48000; p += 12 + n; } expect(p).toBe(d.byteLength); expect(seen).toEqual(['desc', 'chan', 'pakt', 'data']); expect(Math.abs(secs - t.secs), j.text).toBeLessThan(0.09); }
  });
  it('cada vecino tiene una voz de su familia', () => { const kin = Object.values(KIN).flat(); for (const s of [...Object.values(SOULS).flat(), ...NEWCOMERS]) { expect(kin, s.name).toContain(SOUND[s.name]); expect(KIN.kids.includes(SOUND[s.name]), s.name).toBe(!!s.kid); } });
  it('los soldados gritan lo suyo y cualquiera responde a una orden', () => { for (const v of KIN.foes) for (const k of ['spot', 'horn', 'rout', 'cold'] as const) for (const t of SHOUTS[k]) expect(keyOf(v, t), `${v}: ${t}`).not.toBe(''); for (const v of [...KIN.men, ...KIN.women]) for (const k of ['yes', 'hands', 'work', 'fight', 'done', 'hire'] as const) for (const t of SHOUTS[k]) expect(keyOf(v, t), `${v}: ${t}`).not.toBe(''); });
  it('quien pelea se queja con su propia voz', () => { for (const v of ['guardian', 'berserker', 'arcanist', ...KIN.men, ...KIN.women, ...KIN.foes]) for (const [k, n] of Object.entries(CRIES)) for (let i = 0; i < n; i++) { const t = all.get(named(v, `${k} ${i}`)); expect(t, `${v} ${k} ${i}`).toBeDefined(); expect(t!.secs).toBeLessThan(1.9); } });
});

describe('la música', () => {
  it('encadena frases con notas dentro de su compás en cualquier momento de la partida', () => {
    let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (const m of ['day', 'night', 'fight', 'deep', 'deepfight'] as Mood[]) for (let k = 0; k < 12; k++) for (const heat of [0, 0.5, 1]) { const p = phrase(m, k, heat, rnd); expect(p.secs, m).toBeGreaterThan(1); expect(p.gap).toBeGreaterThanOrEqual(0); for (const n of p.notes) { expect(n.at, m).toBeGreaterThanOrEqual(0); expect(n.at, m).toBeLessThan(p.secs + 1); expect(n.f).toBeGreaterThan(0); expect(n.f).toBeLessThan(4000); expect(n.v).toBeGreaterThan(0); expect(n.len).toBeGreaterThan(0); } }
  });
});
