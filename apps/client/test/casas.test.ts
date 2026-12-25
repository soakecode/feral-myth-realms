import { beforeAll, describe, expect, it } from 'vitest';
import { WEAR } from '../src/realm/game/wear';
import { ERRANDS, PAPERS, SOULS } from '../src/realm/game/town';
import { PEOPLE } from '../src/realm/game/tale';
import { Builder } from '../src/realm/gfx/build';
import { generate } from '../src/realm/world/gen';
import { Ground } from '../src/realm/world/ground';
import { dress } from '../src/realm/world/dress';
import { Indoor, type Step } from '../src/realm/world/indoor';
import { PLACES } from '../src/realm/world/layout';
import { hurry, type Perch, type Plan } from '../src/realm/world/rooms';
import { SITE, type Spots } from '../src/realm/world/sites';
import { Solids } from '../src/realm/world/solids';

const plans: Plan[] = [], yards: Array<[string, Perch[]]> = [], homeless: string[] = [], where = new Map<Plan, string>(); let S: Solids, G: Ground, ways: Indoor;

beforeAll(() => {
  const w = generate(() => {}); G = new Ground(w); S = new Solids(G); ways = new Indoor(S, { path: (_a, _b, x, z) => [[x, z]], open: () => true }); let n = 0;
  for (const p of PLACES) {
    const y = w.levels[p.id], s: Spots = { chests: [], posts: [], plots: [], chief: [0, 0] }, b = new Builder(S, p.x, y, p.z, p.yaw, ++n, n); SITE[p.kind](b, s); const d = new Builder(S, p.x, y, p.z, p.yaw, n, n + 60); homeless.push(...dress(d, p.kind, s).map((k) => `${p.id}: ${k}`));
    yards.push([p.id, [...b.perches, ...d.perches]]); for (const q of b.rooms) { q.zone = p.id; where.set(q, p.id); plans.push(q); ways.add(q); }
  }
  for (const p of plans) { const b = new Builder(S, p.x, p.y, p.z, p.yaw, p.group, p.seed); b.inner = true; b.plan = p; hurry(p.furnish(b, p)); p.made = true; ways.settle(p); }
}, 60_000);
const label = (p: Plan) => `${where.get(p)} · ${p.name} (${p.kind})`;

describe('los edificios', () => {
  it('todos tienen nombre y una puerta a pie de calle o que da a otro edificio', () => { expect(plans.length).toBeGreaterThan(40); for (const p of plans) { expect(p.name, label(p)).not.toBe(''); expect(p.ways.length, label(p)).toBeGreaterThan(0); expect(p.storeys.length, label(p)).toBeGreaterThan(0); } });
  it('se entra andando y se llega a cada piso', () => {
    for (const p of plans) { const w = p.ways[0], out: Step = { x: w.x + w.nx * (w.far + 0.6), y: w.y, z: w.z + w.nz * (w.far + 0.6), r: 0.3 }; p.storeys.forEach((s, f) => {
      // a spot drawn at random may fall in the gap behind a bed: most of them have to be within reach
      let ok = 0; for (let i = 0; i < 12; i++) { const q = ways.spot(p, f, 400); if (q && ways.route(out.x, out.y, out.z, q.x, s.y, q.z)) ok++; } expect(ok, `${label(p)}, piso ${f}`).toBeGreaterThan(6);
    }); }
  });
  it('a cada asiento, cama y puesto se llega desde la puerta', () => {
    const bad: string[] = []; for (const p of plans) { const w = p.ways[0]; for (const q of p.perches) { const seat = q.k === 'seat' || q.k === 'bed', y = p.storeys[p.floor(q.y + 0.1)].y, r = ways.route(w.x + w.nx * (w.far + 0.6), w.y, w.z + w.nz * (w.far + 0.6), q.x, y, q.z), e = r?.[r.length - 1]; if (!e || Math.hypot(e.x - q.x, e.z - q.z) > (seat ? 1.6 : 0.9)) bad.push(`${label(p)}: ${q.k} ${e ? Math.hypot(e.x - q.x, e.z - q.z).toFixed(2) : 'sin camino'}`); } }
    expect(bad).toEqual([]);
  });
  it('lo que hay en los pueblos encuentra su sitio', () => { expect(homeless).toEqual([]); });
  it('en los bancos de la calle cabe quien se sienta', () => { for (const [id, l] of yards) for (const q of l) if (q.k === 'seat') { const y = S.floor(q.x + Math.sin(q.yaw) * 0.45, q.z + Math.cos(q.yaw) * 0.45, q.y - 0.3, 0.05); expect(q.y - y, id).toBeGreaterThan(0.25); expect(q.y - y, id).toBeLessThan(0.8); } });
});

describe('los encargos', () => {
  const folk = new Set([...Object.values(SOULS).flat().map((s) => s.name), ...Object.keys(PEOPLE)]);
  it('los pide y los espera gente que existe', () => { for (const e of ERRANDS) { expect(folk.has(e.who), e.who).toBe(true); for (const s of e.stages) if (s.k === 'tell' || s.k === 'give') expect(folk.has(s.who), s.who).toBe(true); } });
  it('lo que hay que buscar está en una casa que existe', () => { for (const e of ERRANDS) for (const s of e.stages) if (s.k === 'look') { const p = plans.filter((q) => q.name === s.in); expect(p.length, s.in).toBeGreaterThan(0); expect(p[0].things.filter((t) => t.k === s.kind).length, `${e.id}: ${s.kind} en ${s.in}`).toBeGreaterThan(s.i); } });
  it('cada papel está en su casa y cabe en la página', () => { const names = new Set(plans.map((p) => p.name)); for (const [k, l] of Object.entries(PAPERS)) { expect(names.has(k) || plans.some((p) => p.kind === k), k).toBe(true); for (const p of l) { expect(p.title.length, p.title).toBeLessThanOrEqual(48); expect(p.text.length, p.title).toBeLessThanOrEqual(620); } } });
  it('cada vecino tiene ropa y algo que decir', () => { for (const s of Object.values(SOULS).flat()) { expect(s.kid || WEAR[s.look], s.name).toBeTruthy(); expect(s.says.length, s.name).toBeGreaterThan(1); } });
});
