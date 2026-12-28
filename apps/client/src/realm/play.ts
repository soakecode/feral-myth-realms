import * as T from 'three';
import { CastData } from './gfx/cast.js';
import { Figure, FURS } from './gfx/figure.js';
import { keep, recall } from './gfx/kept.js';
import { Builder, DAY } from './gfx/build.js';
import { Fx } from './gfx/fx.js';
import { Heads } from './gfx/heads.js';
import { U } from './gfx/glsl.js';
import { settle, settled as chosen } from './gfx/pace.js';
import { expect, leaves } from './gfx/textures.js';
import { LADDER, type Tier, type View } from './gfx/view.js';
import { Engine } from './engine.js';
import { Game, SETTINGS, type Save, type Settings } from './game/game.js';
import { HEROES, type HeroId } from './game/defs.js';
import { angle } from './game/unit.js';
import { Pad } from './game/pad.js';
import { Hud } from './ui/hud.js';
import { Chart } from './ui/map.js';
import { RES, type WorldData } from './world/layout.js';

export interface Parts { world: WorldData; detail: Uint8Array; noise: Uint8Array }
/** Menu view: where the lens stands and how high over the grass, what it looks at, how wide it opens and the hour. */
export const HOME = [236, 1.42, -742, 162, 85.6, -790, 46, 8.5];
/** The three before the gate: metres ahead of the lens and how each stands to the castle. */
const BAND = [[6.9, 0.1], [6.1, -0.12], [5.2, -0.32]];
const ORDER: HeroId[] = ['guardian', 'berserker', 'arcanist'];

function guess(): Tier {
  if (matchMedia('(pointer: coarse)').matches) return 'low';
  try { const gl = document.createElement('canvas').getContext('webgl2'), x = gl?.getExtension('WEBGL_debug_renderer_info'), n = x ? String(gl!.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); return /RTX|GTX 1[06]|Radeon RX|Apple M\d|Arc/i.test(n) ? 'high' : 'medium'; } catch { return 'medium'; }
}

const EMPTY = (): WorldData => ({ height: new Float32Array(RES * RES), normal: new Uint8Array(RES * RES * 4), splat: new Uint8Array(RES * RES), trees: new Float32Array(0), rocks: new Float32Array(0), roads: [], levels: {} });

/** Buildings of no bricks: enough for the driver to get their shaders ready before there is a house to draw. `works`: also those of one that is going up. */
const sample = (V: View, owner: { value: T.Vector3 }, works = false) => (works ? [undefined, { uGrow: { value: new T.Vector2() } }] : [undefined]).map((u) => new Builder(null, 0, 0, 0, 0, 1, 1).mesh(V, owner, u));

export async function stage(canvas: HTMLCanvasElement, wait: Promise<Parts>) {
  expect('/realm/mat0.webp', '/realm/hgt0.webp', '/realm/skins.webp');
  try { const { voices, ...set } = JSON.parse(localStorage.getItem('fmr-realm-set') ?? '{}') as Partial<Settings> & { voices?: string }; if (voices === 'off') SETTINGS.speaks = 'off'; Object.assign(SETTINGS, set); } catch { /* defaults stay */ }
  const quality = (): Tier => { if (SETTINGS.quality !== 'auto') return SETTINGS.quality; const k = chosen() as Tier; return LADDER.includes(k) ? k : guess(); }, top = matchMedia('(pointer: coarse)').matches ? 0 : 2, tier = quality(), worn = ORDER.flatMap((id) => HEROES[id].parts).flatMap((k) => (k[0] === '@' ? k : (FURS[k] ?? []))).concat('+string'), [cast, plants, kept] = await Promise.all([CastData.load('/realm/cast.bin', Heads.load('/realm/heads.bin')), leaves(tier === 'low' ? 1024 : 2048), recall(worn)]);
  // the heroes' heads and pelts are sculpted while the island arrives, one at a time so that the menu keeps answering
  cast.kept = kept; void (async () => { for (const p of worn) { if (!kept[p]) await new Promise((r) => setTimeout(r, 30)); cast.carve(p); } })();
  // a first visit spends seconds raising the island: meanwhile the driver compiles the shaders against an empty one
  let gl: T.WebGLRenderer | undefined, raised = false;
  if (!localStorage.getItem('fmr-isla')) { const E = new Engine(canvas, tier, EMPTY(), { detail: new Uint8Array(128 * 128 * 9 * 4), noise: new Uint8Array(256 * 256 * 4) }, cast, plants), own = { value: new T.Vector3() }; new Fx(E.view, () => 0); sample(E.view, own); gl = E.view.gl; E.view.resize(320, 240); void E.view.warm().then(() => { if (!raised) E.view.prime(); E.view.release(); }); }
  const parts = await wait; raised = true; const E = new Engine(canvas, tier, parts.world, parts, cast, plants, gl), V = E.view, C = V.camera, walls = sample(V, { value: new T.Vector3() }, true);
  // from here on the page raises buildings and the driver prepares shaders, both at once
  V.order(); E.send(); const laid = Promise.all([E.arrays.load(0), E.wear()]); laid.then(() => E.likeness!.rest(E.likeness!.want(worn.filter((k) => k[0] === '@').map((k) => k.slice(1)))), () => undefined);
  // a driver that starts over or a laptop back from sleep takes everything drawn with it: the page begins again from the last save
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (live && game.hero.alive) game.store(); try { if (Date.now() - +(sessionStorage.getItem('fmr-grafica') ?? 0) < 30000) return; sessionStorage.setItem('fmr-grafica', String(Date.now())); } catch { return; } location.reload(); });
  const fit = () => V.resize(innerWidth, innerHeight); fit(); addEventListener('resize', fit); E.sky.hour = HOME[7]; E.sky.update(0); const game = new Game(E, canvas), chart = new Chart(E.ground), focus = new T.Vector3();
  // the three heroes stand before the castle while the menu is open; whoever is chosen turns round
  const figs = ORDER.map((id) => { const f = new Figure(E.cast, [...HEROES[id].parts], HEROES[id].tint); f.floor = game.sole; f.play('Stand', 0); return f; }), wide = () => Math.min(1, Math.max(0, innerWidth / innerHeight - 0.7) / 1.1);
  const way = () => Math.atan2(HOME[3] + (1 - wide()) * 34 - HOME[0], HOME[5] - HOME[2]), spin = [0, 0, 0], line = () => { const a = way(), s = Math.sin(a), c = Math.cos(a), w = wide(), half = Math.tan((HOME[6] * Math.PI) / 360) * (innerWidth / innerHeight); figs.forEach((f, i) => { const [d, y] = BAND[i], q = d * half * (0.58 * w + (i - 1) * (0.6 - 0.335 * w)); f.x = HOME[0] + s * d - c * q; f.z = HOME[2] + c * d + s * q; f.y = E.ground.y(f.x, f.z); back[i] = Math.atan2(190 - f.x, -788 - f.z) + y; if (cut) f.yaw = back[i]; E.grass.press[i].set(f.x, f.z, 0.95); }); }, back = [0, 0, 0];
  /** Turns on the spot, stepping round. */
  const turn = (f: Figure, i: number, to: number, dt: number) => { const a = angle(f.yaw - to), w = 5.2, e = Math.exp(-w * dt), b = spin[i] + w * a, r = Math.abs((spin[i] = (spin[i] - w * b * dt) * e)); f.yaw += (a + b * dt) * e - a; if (r > 0.6) f.gait('Shift', 'Stroll', 0.2, Math.min(1.5, Math.max(0.7, r * 0.36)), 0.16); else f.play('Stand', 0.3); };
  addEventListener('resize', () => { if (!live) line(); }); let who: HeroId | null = null, live = false, hud: Hud | null = null, last = performance.now(), t = 0, tired = 0, fresh = 0, moved = false, cut = true, frames = 0, sum = 0, skip = 0, settled = false, idle = 0; const at = new T.Vector3(), aim = new T.Vector3(), atW = new T.Vector3(), aimW = new T.Vector3();
  const pad = new Pad(game.input, game, () => live && !!hud);
  const attract = (dt: number) => {
    t += dt; E.cast.begin(); if (cut) line(); figs.forEach((f, i) => { const on = ORDER[i] === who; turn(f, i, on ? way() + Math.PI - 0.5 : back[i], dt); f.headYaw += ((on ? 0 : Math.sin(t * 0.31 + i * 2.2) ** 3 * 0.5) - f.headYaw) * (1 - Math.exp(-dt * 4)); });
    if (who) { const f = figs[ORDER.indexOf(who)], a = way() - 0.4, s = Math.sin(a), c = Math.cos(a), o = innerWidth > innerHeight ? 0.95 : 0, m = o ? 3.7 : 4.7, q = Math.sin(t * 0.25) * (o ? 0.22 : 0.1) - o; atW.set(f.x - s * m - c * q, f.y + 1.45, f.z - c * m + s * q); aimW.set(f.x + c * o, f.y + (o ? 1.05 : 0.74), f.z - s * o); E.grass.press[3].set(f.x - s * 1.3, f.z - c * 1.3, 1.3); }
    else { E.grass.press[3].z = 0; const w = wide(), s = Math.sin(t * 0.11) * (0.2 + 0.8 * w), x = HOME[0] + s * 0.3, z = HOME[2] - s * 0.46; atW.set(x, E.ground.y(HOME[0], HOME[2]) + HOME[1] + 0.05 * Math.sin(t * 0.19), z); aimW.set(HOME[3] + (1 - w) * 34, HOME[4] - (1 - w) * 13, HOME[5]).sub(atW).setLength(5).add(atW); }
    const k = cut ? 1 : 1 - Math.exp(-dt * 2.6); if (cut) C.fov = HOME[6]; cut = false; at.lerp(atW, k); aim.lerp(aimW, k); C.position.copy(at); C.lookAt(aim); C.fov += ((who ? 38 : HOME[6]) - C.fov) * k; for (const f of figs) { f.update(dt, 3, true, E.time); f.submit(400); } E.cast.end();
    V.lens.focus = who ? at.distanceTo(aim) : 6; V.lens.near = who ? 0 : 0.4; V.lens.far = who ? 0.3 : 0; DAY.value = 0.35; game.fx.fires = game.war.fires; game.fx.update(dt, C.position); focus.copy(aim); focus.y = E.ground.y(focus.x, focus.z); E.frame(dt, focus);
  };
  const tick = (now: number) => {
    requestAnimationFrame(tick); const raw = Math.min(0.1, (now - last) / 1000), dt = Math.min(0.05, raw); last = now; frames++; sum += raw; if (sum > 0.5) { if (hud) hud.stats = `${Math.round(frames / sum)} fps · ${V.internal.join('×')} · ${V.calls} llamadas · ${Math.round(V.tris / 1000)}k triángulos`; frames = 0; sum = 0; }
    pad.update(raw); if (!live) {
      // the menu is up: a little of what is still to be done goes into each frame
      attract(dt); if (settled && !chart.ready) chart.paint(3); if (!settled || (++idle % 6 === 0 && game.war.dressed())) return; if ((idle % 2 || !game.foci.idle()) && idle % 12 === 0 && full && !E.cast.idle()) { keep(cast.parts, kept); cast.rehearse(); } return;
    }
    if (++idle % 40 === 0 && game.calm > 4) { cast.rehearse(); if (idle % 2400 === 0) keep(cast.parts, kept); } else if (idle % 3 === 1 && game.calm > 4 && raw < 0.019) game.foci.idle(); // movements nobody has made yet, and foci nobody has held: only while frames come on time
    if (!chart.ready) { chart.from = game.hero.z; chart.paint(4); } if (!game.paused) game.update(dt); hud!.update(dt); game.input.flush(); if (game.paused && ++skip % 2) return; if (game.paused && game.posing) game.pose(Math.min(0.05, raw * 2)); E.frame(game.paused ? 0.0001 : raw, game.focus);
    if (SETTINGS.quality === 'auto' && !game.paused) { tired = V.strained ? tired + raw : 0; fresh = V.rested && !moved && game.calm > 4 ? fresh + raw : 0; const at = LADDER.indexOf(V.tier), to = tired > 5 ? at - 1 : fresh > 20 ? Math.max(at, Math.min(at + 1, top)) : at;
      // up only once a visit, so that it does not come and go; and what a busy processor made it give up is not remembered
      if (to !== at && to >= 0) { if (to > at || V.clock.ms > V.spec.room * 0.8) settle(LADDER[to]); tired = fresh = 0; moved = true; void V.setTier(LADDER[to]); } }
  };
  await Promise.all([laid, V.warm()]); let full = false; void recall().then((r) => { Object.assign(kept, r); full = true; setTimeout(() => keep(cast.parts, kept), 1500); /* the heroes' pelts take seconds to sculpt: whoever leaves early finds them made all the same */ }); for (const m of walls) { V.uncast(m); m.removeFromParent(); } settled = true; game.audio.cook(); last = performance.now(); attract(0.001); requestAnimationFrame(tick); void V.rest().then(() => E.terrain.refine(V)); void E.arrays.load(1).then(() => E.wardrobe!.rest(true)).then(() => E.likeness!.rest()).then(() => E.wardrobe!.rest()); // what is in the hero's own hands, then the faces of others, then what they wear
  const dress = (id: HeroId) => { E.wardrobe!.hurry(HEROES[id].parts.map((p) => cast.sheet[p]).reverse()); void E.wardrobe!.arms(id); };
  return {
    show(id: HeroId | null) { who = id; if (id && settled) dress(id); if (id) setTimeout(() => game.audio.start(), 1500); /* opening the sound takes the browser a moment, better spent here than on setting sail */ },
    cheer(id: HeroId) { figs[ORDER.indexOf(id)].action(id === 'arcanist' ? 'Spellcast_Raise' : 'Cheer', 1.1, true); },
    begin(id: HeroId, save: Save | null, arcade = false) {
      game.arcade = arcade; figs.forEach((f) => f.dispose()); figs.length = 0; for (const p of E.grass.press) p.set(0, 0, 0); game.begin(id, save); dress(id); hud = game.hud = new Hud(game, chart); document.body.append(hud.root); hud.onExit = () => location.reload(); hud.onQuality = () => { void V.setTier(quality()); }; live = true; game.input.enabled = true; game.audio.start(); game.audio.ease(); game.input.lock(); hud.fade(); if (arcade) game.plunge();
      addEventListener('pagehide', () => { if (game.hero.alive) game.store(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && game.hero.alive) game.store(); });
    },
    game, U, HOME,
  };
}
