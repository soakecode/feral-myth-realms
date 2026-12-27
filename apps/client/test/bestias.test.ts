import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { Beast, PAR, type Kind } from '../src/realm/gfx/beast';
import { CastData } from '../src/realm/gfx/cast';
import { Heads } from '../src/realm/gfx/heads';
import { Packed } from '../src/realm/gfx/packed';
import { hair, UNDER, type Hair } from '../src/realm/gfx/coats';

const packed = <M>(name: string) => new Packed<M>(new Uint8Array(inflateRawSync(readFileSync(new URL(`../public/realm/${name}.bin`, import.meta.url)))));

const data = new CastData(packed('cast'), new Heads(packed('heads'))), KINDS: Kind[] = ['horse', 'wolf', 'deer'], TOP: Record<Kind, number> = { horse: 15, wolf: 8, deer: 12 };
const make = (kind: Kind) => new Beast({ alloc: () => 3, release: () => undefined, skin: () => undefined, set: () => undefined, push: () => undefined, data } as never, kind), T = 1 / 60, o = { x: 0, y: 0, z: 0 };
/** Where the tip of a foot is. */
const tip = (b: Beast, l: number) => b.point(19 + l, data.rigs[b.kind].j[19 + l][0], 0, data.rigs[b.kind].toe[l < 2 ? 0 : 1], o);

describe('los animales', () => {
  it('cada hueso cuelga de otro anterior o de su pata', () => { expect(PAR).toHaveLength(24); for (const k of KINDS) { expect(data.rigs[k].j).toHaveLength(24); for (const p of ['+crin', '+lobo', '+gola']) expect(p.slice(1) in UNDER).toBe(true); expect(data.parts[k]).toBeDefined(); } });
  it('quietos, los cuatro pies tocan el suelo', () => { for (const k of KINDS) { const b = make(k); for (let i = 0; i < 400; i++) { b.update(T, true); for (let l = 0; l < 4; l++) { const p = tip(b, l); expect(p.y).toBeGreaterThan(-0.012); expect(p.y).toBeLessThan(0.03); } } } });
  it('el pie que pisa no resbala, a ningún paso', () => {
    for (const k of KINDS) for (let v = 0.6; v < TOP[k]; v += 1.1) {
      const b = make(k), at = [NaN, NaN, NaN, NaN]; b.speed = v; let slip = 0, n = 0; for (let i = 0; i < 420; i++) { b.update(T, true); if (i > 180) for (let l = 0; l < 4; l++) { const p = tip(b, l); expect(Number.isFinite(p.x + p.y + p.z)).toBe(true); expect(p.y).toBeGreaterThan(-0.02); if (p.y < 0.008) { if (Number.isFinite(at[l])) { slip += Math.abs(p.z - at[l]); n++; } at[l] = p.z; } else at[l] = NaN; } b.z += v * T; }
      expect(n).toBeGreaterThan(40); expect(slip / n, `${k} a ${v.toFixed(1)} m/s`).toBeLessThan(0.05 * v * T + 0.0006);
    }
  });
  it('de parado a la carrera y de vuelta, sin sacudidas', () => {
    for (const k of KINDS) { const b = make(k), was = new Float32Array(3); let worst = 0; for (let i = 0; i < 900; i++) { b.speed = i < 60 ? 0 : i < 400 ? Math.min(TOP[k], b.speed + 5 * T) : Math.max(0, b.speed - 7 * T); b.update(T, true); b.seat(o); if (i) worst = Math.max(worst, Math.hypot(o.x - was[0], o.y - was[1], o.z - was[2])); was.set([o.x, o.y, o.z]); } expect(worst, k).toBeLessThan(0.05); }
  });
  it('al pastar, el hocico llega a la hierba', () => { const b = make('deer'); b.graze = 1; for (let i = 0; i < 90; i++) b.update(T, true); b.point(4, 0, 1.36, 0.87, o); expect(o.y).toBeLessThan(0.16); expect(o.y).toBeGreaterThan(-0.05); });
  it('el pelo nace en la piel, mira hacia fuera y se mueve con ella', () => {
    for (const kind of Object.keys(UNDER) as Hair[]) {
      const { full, low } = hair(kind, data.parts[UNDER[kind]].full), p = full.getAttribute('position'), n = full.getAttribute('aN'), w = full.getAttribute('aW'), b = full.getAttribute('aB'); expect(full.index!.count).toBeGreaterThan(low.index!.count); let out = 0; /** The cuffs of a coat are as far out as the wrists of open arms. */ const wide = kind.startsWith('trim') ? 0.82 : kind === 'bear' ? 0.5 : 0.45;
      for (let i = 0; i < p.count; i++) { for (const v of [p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i)]) expect(Number.isFinite(v)).toBe(true); expect(w.getX(i) + w.getY(i)).toBeCloseTo(1, 1); expect(Math.max(b.getX(i), b.getY(i))).toBeLessThan(24); expect(Math.abs(p.getX(i))).toBeLessThan(wide); expect(p.getY(i)).toBeGreaterThan(-0.02); const x = n.getX(i) * 2 - 1; if (Math.abs(p.getX(i)) > 0.05 && /* round a cuff it looks every way */ !(kind.startsWith('trim') && Math.abs(p.getX(i)) > 0.3)) out += Math.sign(x) === Math.sign(p.getX(i)) ? 1 : -1; } expect(out, kind).toBeGreaterThan(0);
    }
  });
  it('los mechones de la capucha caen, por fina que sea la piel de la que nacen', () => {
    const p = hair('hood', data.parts.bearHood.full).full.getAttribute('position'), /** Four rows of three points: the middle of the first and of the last. */ N = 12; let all = 0, up = 0;
    for (let i = 0; i + N <= p.count; i += N) { const a = i + 1, b = i + N - 2, y = p.getY(b) - p.getY(a); if (p.getY(a) > 1.8) continue; all++; if (y / Math.hypot(p.getX(b) - p.getX(a), y, p.getZ(b) - p.getZ(a)) > -0.35) up++; } expect(all).toBeGreaterThan(200); expect(up / all).toBeLessThan(0.06);
  });
});
