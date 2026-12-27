import { M, type Builder } from '../gfx/build.js';
import { HOMES, LINKS, PLACES, WORN, type Home, type PlaceKind } from './layout.js';
import { garden, hives, ruined, wattle } from './garden.js';
import { anchor, barrow, bench, boards, butt, casks, chopping, coil, coop, crate, creels, drying, graves, heap, nets, rack, rick, sack, scarecrow, signpost, trestle, trestles, trough, washing } from './props.js';
import type { Spots } from './sites.js';

/** Everything around the houses that says someone lives here. */
type P2 = [number, number];
type Draw = () => void;

/** Finds free ground in a place: clear of walls, lanes, lots kept for later and spots where somebody waits. */
class Yard {
  private readonly keep: Array<[number, number, number]> = []; /** What found no room, by name. */ readonly left: string[] = [];
  constructor(private readonly b: Builder, kind: PlaceKind, s: Spots, more: Array<[number, number, number]> = []) {
    const at = (x: number, z: number, r: number) => { const w = b.w([x, 0, z]); this.keep.push([w[0], w[2], r]); }; for (const [x, z] of s.plots) at(x, z, 8); for (const [x, z] of s.chests) at(x, z, 1.7); at(s.chief[0], s.chief[1], 7); for (const [x, z, r] of more) at(x, z, r); for (const [x, z, h] of WORN[kind]?.trees ?? []) at(x, z, 0.5 + h * 0.03);
  }
  /** Whether a `w` × `d` patch around the frame is free. */
  private free(w: number, d: number, worn: number, slope: number) {
    const b = this.b, S = b.solids, o = b.here(); if (!S) return false; const G = S.ground, nx = Math.max(1, Math.ceil(w / 0.7)), nz = Math.max(1, Math.ceil(d / 0.7)), R = Math.hypot(w, d) / 2; for (const [x, z, r] of this.keep) { const u = x - o.x, v = z - o.z, a = Math.abs(u * o.c - v * o.s) - w / 2, e = Math.abs(u * o.s + v * o.c) - d / 2; if (Math.hypot(Math.max(0, a), Math.max(0, e)) < r) return false; }
    let lo = 1e9, hi = -1e9; for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const p = b.w([(i / nx - 0.5) * w, 0, (j / nz - 0.5) * d]), y = G.y(p[0], p[2]); lo = Math.min(lo, y); hi = Math.max(hi, y); if (y < 0.7 || G.worn(p[0], p[2]) > worn || S.blocked(p[0], p[2], 0.32, y + 0.25, 1.9) || S.plots.blocked(p[0], p[2], 0.01, 0, 1)) return false; } return hi - lo < slope * Math.max(1.2, R);
  }
  put(name: string, x: number, z: number, yaw: number, w: number, d: number, draw: Draw, worn = 0.42, slope = 0.28): boolean { let ok = false; const b = this.b; b.in(x, b.ground(x, z), z, yaw, () => { if ((ok = this.free(w, d, worn, slope))) draw(); }); if (!ok) this.left.push(name); return ok; }
  /** Beside a house: `x` and `z` from its middle, in its own directions. Tries again a little farther along when something is in the way. */
  by(h: Home, name: string, x: number, z: number, turn: number, w: number, d: number, draw: Draw, worn = 0.42) { const c = Math.cos(h[2]), s = Math.sin(h[2]), n = this.left.length; for (const [i, j] of [[0, 0], [1.4, 0], [-1.4, 0], [0, -1.2], [2.6, -0.8], [-2.6, -0.8]]) { const u = x + i, v = z + (z < 0 ? j : -j); if (this.put(name, h[0] + u * c + v * s, h[1] - u * s + v * c, h[2] + turn, w, d, draw, worn)) { this.left.length = n; return true; } } this.left.length = n; this.left.push(name); return false; }
  /** Anywhere between two distances from the middle, looking inwards. */
  about(name: string, r0: number, r1: number, w: number, d: number, draw: Draw, worn = 0.7, around?: P2) { const n = this.left.length, b = this.b, [cx, cz] = around ?? [0, 0]; for (let k = 0; k < 60; k++) { const a = b.r() * Math.PI * 2, r = r0 + b.r() * (r1 - r0), x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; if (this.put(name, x, z, a + Math.PI, w, d, draw, worn)) { this.left.length = n; return true; } } this.left.length = n; this.left.push(name); return false; }
}

/** Which way the roads leave, from inside a place. */
function ways(kind: PlaceKind): number[] { const p = PLACES.find((q) => q.kind === kind)!, out: number[] = []; for (const [a, c] of LINKS) { const o = a === p.id ? c : c === p.id ? a : ''; if (!o) continue; const q = PLACES.find((k) => k.id === o), x = q ? q.x : 540, z = q ? q.z : 640; out.push(Math.atan2(x - p.x, z - p.z) - p.yaw); } return out; }

function village(b: Builder, Y: Yard) {
  const H = Object.fromEntries(HOMES.village.map((h) => [h[7] === 'home' ? h[8] : h[7], h])) as Record<string, Home>, back = (h: Home, d: number) => -(h[4] / 2 + 1 + d / 2), side = (h: Home, w: number, s: number) => s * (h[3] / 2 + 1.1 + w / 2);
  { const h = H.study; Y.by(h, 'huerto del concejo', 0, back(h, 4.4), Math.PI, 5.2, 4.6, () => garden(b, 5, 4.4, 0)); }
  { const h = H.healer; Y.by(h, 'huerto de las curas', 0.4, back(h, 4.6), Math.PI, 5.8, 4.8, () => garden(b, 5.6, 4.6, 1)); Y.by(h, 'colmenas', -4.6, back(h, 1), 0, 2.3, 1.3, () => hives(b, 3)); }
  { const h = H.store; Y.by(h, 'tendedero', -0.5, back(h, 1.6), 0, 5.4, 1.8, () => washing(b, 4.8)); Y.by(h, 'carretilla', side(h, 1, 1), 1.4, 0.5, 1.1, 2.4, () => barrow(b)); }
  { const h = H.tavern; for (const s of [-1, 1]) Y.by(h, 'mesa', s * 3.6, h[4] / 2 + 2.4, 0, 2.6, 2, () => trestle(b, 2.2, 4), 0.62); Y.by(h, 'toneles', -2.6, back(h, 1), 0, 2.4, 0.9, () => casks(b, 3)); Y.by(h, 'tendedero', 2, back(h, 2), 0.1, 5, 1.8, () => washing(b, 4.4)); }
  { const h = H.bakery; Y.by(h, 'tajo', 2.6, back(h, 2), 0, 2.8, 2.6, () => chopping(b)); Y.by(h, 'huerto de la tahona', -1.6, back(h, 3.8), Math.PI, 4.6, 4, () => garden(b, 4.4, 3.8, 2)); }
  { const h = H.smith; Y.by(h, 'carbón', -3, back(h, 2.2), 0, 2.4, 2.2, () => heap(b, 0.95, M.rock, 0.16, 12)); Y.by(h, 'abrevadero', side(h, 0.8, -1), 0.6, Math.PI / 2, 2.1, 0.9, () => trough(b, 1.8, true)); }
  { const h = H['Casa de Tello']; Y.by(h, 'huerto de Tello', -1.2, back(h, 5), Math.PI, 5, 5.2, () => garden(b, 4.8, 5, 3)); Y.by(h, 'gallinero', 3.2, back(h, 2), Math.PI, 1.7, 2.6, () => coop(b)); Y.by(h, 'tendedero', side(h, 1.4, 1), 0.4, Math.PI / 2, 4.6, 1.6, () => washing(b, 4)); }
  { const h = H.farm; Y.by(h, 'gallinero', 2.4, back(h, 2), Math.PI, 1.7, 2.6, () => coop(b)); Y.by(h, 'almiar', -3.4, back(h, 3.4), 0, 3.2, 3.2, () => rick(b, 1.35)); Y.by(h, 'huerto de la era', side(h, 4.6, 1), -0.4, Math.PI / 2, 4.8, 4.8, () => garden(b, 4.6, 4.6, 4)); Y.by(h, 'carretilla', side(h, 1.2, -1), 1.6, 0.9, 1.1, 2.4, () => barrow(b)); }
  { const h = H.chapel; Y.by(h, 'cementerio', 0, back(h, 8.6), 0, 8.4, 8.4, () => { b.in(0, 0, -2.4, 0, () => graves(b, 9, 4)); wattle(b, [[-4.1, 4.1], [-4.1, -4.1], [4.1, -4.1], [4.1, 4.1], [-4.1, 4.1]], 0.55, [3, 3.3, 4.9]); }); }
  { const h = H['Casa cerrada']; Y.by(h, 'huerto abandonado', side(h, 3.8, 1), 0, Math.PI / 2, 3.6, 4, () => ruined(b, 3.6, 3.8)); }
  for (const [x, z, , , t] of WORN.village!.fields!) Y.put('espantapájaros', x + 1.5, z - 0.6, t + 0.6, 0.5, 0.5, () => scarecrow(b), 1, 0.6);
  Y.put('poste', 6.8, 46.2, 0, 0.6, 0.6, () => signpost(b, ways('village')), 0.5); Y.put('abrevadero', 4, -3.4, 0.9, 2.2, 0.9, () => trough(b, 2, true), 1); Y.put('almiar', 48.6, -14, 0, 3, 3, () => rick(b, 1.25)); Y.put('almiar', -57.6, 9.4, 0, 3.2, 3.2, () => rick(b, 1.45));
  for (const [x, z, a] of [[-5.6, 6.6, 2.5], [6.4, 6, -2.4], [-7.4, -4.4, 1.05]] as const) Y.put('banco', x, z, a, 1.8, 0.6, () => bench(b), 1);
  for (let k = 0; k < 3; k++) Y.about('sacos', 9, 24, 1.3, 1, () => { sack(b, -0.3, b.ground(-0.3, 0), 0); sack(b, 0.24, b.ground(0.24, 0.1), 0.1, 0.9); }, 0.45);
}
function port(b: Builder, Y: Yard) {
  const H = Object.fromEntries(HOMES.port.map((h) => [h[8], h])) as Record<string, Home>, back = (h: Home, d: number) => -(h[4] / 2 + 1 + d / 2), nose = (h: Home, d: number) => h[4] / 2 + 1.4 + d / 2;
  { const h = H['Casa de redes']; Y.by(h, 'redes', -3.4, nose(h, 1.8), 0, 4, 1.6, () => nets(b, 3.4), 0.8); Y.by(h, 'secadero', 1, back(h, 1.8), 0, 3.2, 1.4, () => drying(b, 2.8), 0.8); Y.by(h, 'nasas', 4.4, nose(h, 1), 0, 1.5, 1.4, () => creels(b, 5), 0.8); }
  { const h = H['Casa de pescadores']; Y.by(h, 'redes', 0.4, back(h, 1.8), 0, 4, 1.6, () => nets(b, 3.4), 0.8); Y.by(h, 'secadero', -4.8, nose(h, 1.6), 0.3, 3, 1.4, () => drying(b, 2.6), 0.8); Y.by(h, 'nasas', 3.8, nose(h, 1), 0.2, 1.5, 1.4, () => creels(b, 4), 0.8); }
  { const h = H['Casa de la viuda Inés']; Y.by(h, 'huerto de Inés', -1, back(h, 4), Math.PI, 4.8, 4.2, () => garden(b, 4.6, 4, 1), 0.6); Y.by(h, 'tendedero', 4.6, back(h, 1.6), 0, 4.6, 1.6, () => washing(b, 4), 0.6); }
  { const h = H['Taberna El Ancla Seca']; for (const s of [-1, 1]) Y.by(h, 'mesa', s * 3.8, nose(h, 1.8), 0, 2.6, 2, () => trestle(b, 2.2, 4), 1); Y.by(h, 'toneles', 2, back(h, 1), 0, 3, 0.9, () => casks(b, 4), 0.8); Y.by(h, 'ancla', 6.9, nose(h, 0.4), -0.6, 1.2, 1.2, () => anchor(b), 1); }
  { const h = H.Lonja; Y.by(h, 'sacos', -5, nose(h, 0.6), 0, 1.4, 1, () => { sack(b, -0.3, b.ground(-0.3, 0), 0); sack(b, 0.28, b.ground(0.28, 0), 0.05); sack(b, 0, b.ground(0, 0) + 0.44, 0.02, 0.85); }, 1); Y.by(h, 'carretilla', 5.2, nose(h, 1.6), 2.2, 1.1, 2.2, () => barrow(b, false), 1); }
  { const h = H.Aduana; Y.by(h, 'tendedero', 0.4, back(h, 1.6), 0, 4.8, 1.6, () => washing(b, 4.2), 0.6); }
  for (const [x, z, r] of [[-4.6, 22, 0.34], [6, 21.4, 0.3], [17.6, 15.4, 0.36]] as const) Y.put('maroma', x, z, 0, 0.9, 0.9, () => coil(b, r), 1); Y.about('ancla', 8, 26, 1.3, 1.3, () => anchor(b), 1); for (let k = 0; k < 2; k++) Y.about('banco', 8, 24, 1.8, 0.7, () => bench(b), 1); Y.about('poste', 18, 40, 0.8, 0.8, () => signpost(b, ways('port')), 0.7);
}
/** Where soldiers sleep: weapons to hand, something to shoot at and wood to split. */
function soldiers(b: Builder, Y: Yard, r0: number, r1: number, many: number) {
  for (let k = 0; k < many; k++) Y.about('armero', r0, r1, 2.4, 1.3, () => rack(b), 0.8); for (let k = 0; k < Math.ceil(many / 2); k++) Y.about('blanco', r0, r1, 1.4, 3.6, () => butt(b), 0.8); Y.about('tajo', r0, r1, 2.8, 2.6, () => chopping(b), 0.8); Y.about('tendedero', r0, r1, 4.4, 1.6, () => washing(b, 3.8), 0.8); Y.about('mesa', r0, r1, 2.6, 2.2, () => trestle(b, 2.2, 5), 0.8); Y.about('abrevadero', r0, r1, 2.2, 0.9, () => trough(b, 2, false), 0.8);
}
const DRESS: Partial<Record<PlaceKind, (b: Builder, Y: Yard) => void>> = {
  village, port,
  camp(b, Y) { soldiers(b, Y, 9, 22, 2); Y.about('poste', 30, 40, 0.8, 0.8, () => signpost(b, ways('camp')), 0.7); },
  landing(b, Y) { soldiers(b, Y, 9, 24, 1); Y.about('sacos', 6, 18, 1.3, 1, () => { sack(b, -0.3, b.ground(-0.3, 0), 0); sack(b, 0.24, b.ground(0.24, 0.1), 0.1, 0.9); }, 0.9); Y.about('poste', 22, 36, 0.8, 0.8, () => signpost(b, ways('landing')), 0.7); },
  mill(b, Y) { for (let k = 0; k < 4; k++) Y.about('tablas', 8, 32, 1.8, 3.8, () => boards(b, 3.2, 4 + k), 0.95); for (let k = 0; k < 2; k++) Y.about('caballetes', 8, 28, 2.6, 3.4, () => trestles(b), 0.95); Y.about('serrín', 4, 18, 2.4, 2.4, () => heap(b, 0.95, M.dirt, [1.8, 1.42, 0.86], 0), 0.95); Y.about('tajo', 8, 28, 2.8, 2.6, () => chopping(b), 0.95); Y.about('tendedero', 14, 34, 4.4, 1.6, () => washing(b, 3.8), 0.95); Y.about('mesa', 8, 26, 2.6, 2.2, () => trestle(b, 2.2, 3), 0.95); Y.about('carretilla', 6, 24, 1.1, 2.4, () => barrow(b, false), 0.95); Y.about('poste', 26, 40, 0.8, 0.8, () => signpost(b, ways('mill')), 0.95); },
  mine(b, Y) { for (let k = 0; k < 4; k++) Y.about('mineral', 6, 28, 2.6, 2.6, () => heap(b, 0.8 + b.r() * 0.4, M.rock, [1.05, 0.55, 0.36], 12), 1); Y.about('carbón', 8, 28, 2.4, 2.4, () => heap(b, 0.9, M.rock, 0.16, 12), 1); for (let k = 0; k < 2; k++) Y.about('puntales', 8, 28, 1.8, 3.8, () => boards(b, 3, 3 + k), 1); for (let k = 0; k < 2; k++) Y.about('carretilla', 5, 24, 1.1, 2.4, () => barrow(b, false), 1); Y.about('abrevadero', 8, 30, 2.2, 0.9, () => trough(b, 2, false), 1); Y.about('tendedero', 12, 34, 4.4, 1.6, () => washing(b, 3.8), 1); Y.about('mesa', 8, 28, 2.6, 2.2, () => trestle(b, 2.2, 3), 1); Y.about('poste', 26, 42, 0.8, 0.8, () => signpost(b, ways('mine')), 1); },
  castle(b, Y) { soldiers(b, Y, 12, 44, 5); for (let k = 0; k < 2; k++) Y.about('almiar', 24, 52, 3.2, 3.2, () => rick(b, 1.3), 0.45); for (let k = 0; k < 3; k++) Y.about('sacos', 12, 46, 1.5, 1.2, () => { crate(b, -0.4, 0, 0.6); sack(b, 0.3, b.ground(0.3, 0), 0); sack(b, 0.1, b.ground(0.1, 0.5), 0.46, 0.9); }, 0.9); Y.about('huerto del castillo', 26, 54, 5.6, 4.8, () => garden(b, 5.4, 4.6, 0), 0.4); Y.about('tablas', 20, 50, 1.8, 3.8, () => boards(b, 3.2, 5), 0.7); },
};
/** Leaves a place as its people keep it, with the way in and the rails clear. Returns what found no room. */
export function dress(b: Builder, kind: PlaceKind, s: Spots): string[] { const f = DRESS[kind]; if (!f) return []; const Y = new Yard(b, kind, s, kind === 'landing' ? [[8, 1, 3], [4, 15, 7], [0, -14, 2]] : kind === 'mine' ? Array.from({ length: 16 }, (_, k): [number, number, number] => [0, -25 + k * 1.9, 1.3]) : []); b.as(true, () => f(b, Y)); return Y.left; }
