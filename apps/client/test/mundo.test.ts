import { describe, expect, it } from 'vitest';
import { ACTS, CHAT, ECHOES, ENDINGS, ORDER, PEOPLE, SCENES, STEPS, WHISPER, type Line } from '../src/realm/game/tale';
import { AWARD, bossOf, budget, compose, deal, GIFTS, multiplier, type GiftId } from '../src/realm/game/waves';

const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const every = (l: Line[]): Line[] => l.flatMap((o) => [o, ...(o.pick ?? []).flatMap((p) => every(p.then ?? []))]);
const spoken = [...Object.values(SCENES), ...Object.values(CHAT).flatMap((c) => c!.map((x) => x[1]))].flatMap(every);

describe('la historia', () => {
  it('solo habla gente que existe', () => { for (const l of spoken) expect(l.who === 'bestia' || l.who in PEOPLE, l.who).toBe(true); for (const [who] of Object.values(WHISPER)) expect(who === 'bestia' || who in PEOPLE).toBe(true); });
  it('cada elección ofrece al menos dos respuestas distintas', () => { for (const l of spoken) if (l.pick) { expect(l.pick.length).toBeGreaterThan(1); expect(new Set(l.pick.map((p) => p.text)).size).toBe(l.pick.length); } });
  it('una decisión que cuenta deja marca en todas sus salidas', () => { for (const l of spoken) if (l.pick?.some((p) => p.set)) expect(l.pick.every((p) => p.set), l.text).toBe(true); });
  it('las frases caben en el cuadro de diálogo', () => { for (const l of spoken) { expect(l.text.length, l.text).toBeLessThanOrEqual(290); for (const p of l.pick ?? []) expect(p.text.length, p.text).toBeLessThanOrEqual(48); } });
  it('los pasos avanzan acto a acto y todos tienen texto', () => { let act = 0; for (const s of ORDER) { const d = STEPS[s]; expect(d.act === act || d.act === act + 1, s).toBe(true); act = d.act; expect(d.note.length).toBeGreaterThan(8); if (s !== 'libre') expect(d.title && d.hint, s).toBeTruthy(); } expect(act).toBe(ACTS.length - 1); });
  it('hay escena para cada encuentro obligado', () => { for (const s of ['maren', 'maren2', 'oria', 'berta', 'berta2', 'ysolde', 'corvo', 'tello', 'noche', 'hroald', 'hroald2', 'hroald3', 'aldric', 'final']) expect(SCENES[s]?.length, s).toBeGreaterThan(1); });
  it('el final se decide y cada salida tiene su epílogo', () => { const last = SCENES.final[SCENES.final.length - 1]; expect(last.pick!.map((p) => p.set).sort()).toEqual(Object.keys(ENDINGS).sort()); });
  it('la charla de cada personaje sigue el orden de la historia', () => { for (const c of Object.values(CHAT)) { const at = c!.map((x) => ORDER.indexOf(x[0] as (typeof ORDER)[number])); expect(at.every((v) => v >= 0)).toBe(true); expect([...at].sort((a, b) => a - b)).toEqual(at); } });
  it('hay doce ecos, cada uno en su sitio', () => { expect(ECHOES).toHaveLength(12); expect(new Set(ECHOES.map((e) => e.place)).size).toBe(12); });
});

describe('el Umbral', () => {
  it('cada oleada pesa más que la anterior y nunca desborda', () => { for (let n = 1; n < 60; n++) { expect(budget(n + 1)).toBeGreaterThan(budget(n)); const w = compose(n, seeded(n * 7 + 3)); expect(w.length).toBeGreaterThan(3); expect(w.length).toBeLessThanOrEqual(44); } });
  it('las criaturas duras esperan su oleada', () => { for (let s = 1; s < 40; s++) { expect(compose(1, seeded(s)).every((c) => c === 'husk')).toBe(true); expect(compose(3, seeded(s))).not.toContain('sniper'); expect(compose(4, seeded(s))).not.toContain('warden'); } });
  it('hay jefe cada cinco oleadas', () => { expect([1, 4, 5, 10, 15, 20].map(bossOf)).toEqual([null, null, 'hound', 'echo', 'ena', 'hound']); });
  it('reparte tres dones distintos y respeta los topes', () => { for (let s = 1; s < 200; s++) { const d = deal({ jump: GIFTS.jump.max, dash: GIFTS.dash.max }, seeded(s)); expect(new Set(d).size).toBe(3); expect(d).not.toContain('jump'); expect(d).not.toContain('dash'); } const full = Object.fromEntries(Object.entries(GIFTS).map(([k, v]) => [k, v.max])) as Record<GiftId, number>; expect(deal(full)).toEqual([]); });
  it('los focos se entregan una vez cada uno', () => { const l = Object.values(AWARD); expect(new Set(l).size).toBe(l.length); expect(l).toHaveLength(5); });
  it('la racha multiplica hasta cinco', () => { expect([0, 3, 4, 8, 500].map(multiplier)).toEqual([1, 1, 1.5, 2, 5]); });
});
