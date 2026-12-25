import * as T from 'three';
import { CastData } from './gfx/cast.js';
import { Figure } from './gfx/figure.js';
import { Builder, DAY } from './gfx/build.js';
import { Fx } from './gfx/fx.js';
import { U } from './gfx/glsl.js';
import { leaves } from './gfx/textures.js';
import { LADDER, type Tier } from './gfx/view.js';
import { Engine } from './engine.js';
import { Game, SETTINGS, type Save } from './game/game.js';
import { HEROES, type HeroId } from './game/defs.js';
import { Pad } from './game/pad.js';
import { Hud } from './ui/hud.js';
import { RES, type WorldData } from './world/layout.js';

export interface Parts { world: WorldData; detail: Uint8Array; noise: Uint8Array }
/** Menu view: eye, target, lens. */
export const HOME = [176, 86, -628, 122, 100, -850, 48];
const ORDER: HeroId[] = ['guardian', 'berserker', 'arcanist'];

function guess(): Tier {
  if (matchMedia('(pointer: coarse)').matches) return 'low';
  try { const gl = document.createElement('canvas').getContext('webgl2'), x = gl?.getExtension('WEBGL_debug_renderer_info'), n = x ? String(gl!.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); return /RTX|GTX 1[06]|Radeon RX|Apple M\d|Arc/i.test(n) ? 'high' : 'medium'; } catch { return 'medium'; }
}

const EMPTY = (): WorldData => ({ height: new Float32Array(RES * RES), normal: new Uint8Array(RES * RES * 4), splat: new Uint8Array(RES * RES), trees: new Float32Array(0), rocks: new Float32Array(0), roads: [], levels: {} });

export async function stage(canvas: HTMLCanvasElement, wait: Promise<Parts>) {
  try { Object.assign(SETTINGS, JSON.parse(localStorage.getItem('fmr-realm-set') ?? '{}')); } catch { /* defaults stay */ }
  const quality = () => (SETTINGS.quality === 'auto' ? guess() : SETTINGS.quality), tier = quality(), [cast, plants] = await Promise.all([CastData.load('/realm/cast.bin'), leaves(tier === 'low' ? 1024 : 2048)]);
  // a first visit spends seconds raising the island: meanwhile the driver compiles the shaders against an empty one
  let gl: T.WebGLRenderer | undefined, raised = false;
  if (!localStorage.getItem('fmr-isla')) { const E = new Engine(canvas, tier, EMPTY(), { detail: new Uint8Array(128 * 128 * 9 * 4), noise: new Uint8Array(256 * 256 * 4) }, cast, plants), own = { value: new T.Vector3() }; new Fx(E.view, () => 0); new Builder(null, 0, 0, 0, 0, 1, 1).mesh(E.view, own); new Builder(null, 0, 0, 0, 0, 1, 1).mesh(E.view, own, { uGrow: { value: new T.Vector2() } }); E.view.later.push(E.arrays.prime()); gl = E.view.gl; E.view.resize(320, 240); void E.view.warm().then(() => E.view.rest).then(() => { if (!raised) E.view.prime(); E.view.release(); }); }
  const parts = await wait; raised = true; const E = new Engine(canvas, tier, parts.world, parts, cast, plants, gl), V = E.view, C = V.camera; await Promise.all([E.arrays.load(0), E.wear()]);
  const fit = () => V.resize(innerWidth, innerHeight); fit(); addEventListener('resize', fit); E.sky.hour = 7.75; E.sky.update(0); const game = new Game(E, canvas), focus = new T.Vector3();
  // the three heroes wait by the fire while the menu is open
  const spot: [number, number] = [22, 921], figs = ORDER.map((id, i) => { const f = new Figure(E.cast, [...HEROES[id].parts], HEROES[id].tint); f.x = spot[0] - (i - 1) * 2.5; f.z = spot[1] + Math.abs(i - 1) * 0.4; f.y = E.ground.y(f.x, f.z); f.yaw = Math.PI - 0.25; f.play('Stand', 0); return f; });
  let near = false, who: HeroId | null = null, live = false, hud: Hud | null = null, last = performance.now(), t = 0, tired = 0, cut = true, frames = 0, sum = 0, skip = 0, settled = false, idle = 0; const at = new T.Vector3(), aim = new T.Vector3(), atW = new T.Vector3(), aimW = new T.Vector3();
  const pad = new Pad(game.input, game, () => live && !!hud);
  const attract = (dt: number) => {
    t += dt; E.cast.begin(); if (who) { const i = ORDER.indexOf(who), f = figs[i], wide = innerWidth > innerHeight; atW.set(f.x + Math.sin(t * 0.25) * 0.22 + (wide ? 0.95 : 0), f.y + 1.45, f.z - 3.7); aimW.set(f.x + (wide ? 0.95 : 0), f.y + (wide ? 1.05 : 0.65), f.z); }
    else { const s = Math.sin(t * 0.05); atW.set(HOME[0] + s * 7, HOME[1] + s * 1.2, HOME[2]); aimW.set(HOME[3], HOME[4], HOME[5]); }
    if (near !== !!who) { near = !!who; cut = true; }
    const k = cut ? 1 : 1 - Math.exp(-dt * 2.6); cut = false; at.lerp(atW, k); aim.lerp(aimW, k); C.position.copy(at); C.lookAt(aim); C.fov = who ? 38 : HOME[6]; for (const f of figs) { f.update(dt, 3, true, E.time); f.submit(who ? 0 : 1); } E.cast.end();
    DAY.value = 0.35; game.fx.fires = game.war.fires; game.fx.update(dt, C.position); focus.copy(who ? aim : at).lerp(aim, who ? 1 : 0.06); focus.y = E.ground.y(focus.x, focus.z); E.frame(dt, focus);
  };
  const tick = (now: number) => {
    requestAnimationFrame(tick); const raw = Math.min(0.1, (now - last) / 1000), dt = Math.min(0.05, raw); last = now; frames++; sum += raw; if (sum > 0.5) { if (hud) hud.stats = `${Math.round(frames / sum)} fps · ${V.internal.join('×')} · ${V.calls} llamadas · ${Math.round(V.tris / 1000)}k triángulos`; frames = 0; sum = 0; }
    pad.update(raw); if (!live) { attract(dt); if (settled && ++idle % 12 === 0) game.foci.idle() || E.cast.idle() || E.cast.data.rehearse(); return; }
    if (++idle % 40 === 0 && game.calm > 4) E.cast.data.rehearse(); // movements nobody has made yet
    if (!game.paused) game.update(dt); hud!.update(dt); game.input.flush(); if (game.paused && ++skip % 2) return; E.frame(game.paused ? 0.0001 : raw, game.focus);
    if (SETTINGS.quality === 'auto' && !game.paused) { tired = V.frameMs > 25 && V.scale <= V.spec.minScale + 0.02 ? tired + raw : 0; if (tired > 5) { tired = 0; const i = LADDER.indexOf(V.tier); if (i > 0) V.setTier(LADDER[i - 1]); } }
  };
  await V.warm(); settled = true; last = performance.now(); attract(0.001); requestAnimationFrame(tick); void V.rest.then(() => E.terrain.refine(V)); void E.arrays.load(1).then(() => E.wardrobe!.rest());
  const dress = (id: HeroId) => { E.wardrobe!.hurry(HEROES[id].parts.map((p) => cast.sheet[p])); void E.wardrobe!.arms(id); };
  return {
    show(id: HeroId | null) { who = id; if (id && settled) dress(id); E.sky.hour = id ? 7.6 : 7.75; E.sky.update(0); },
    cheer(id: HeroId) { figs[ORDER.indexOf(id)].action(id === 'arcanist' ? 'Spellcast_Raise' : 'Cheer', 1.1, true); },
    begin(id: HeroId, save: Save | null, arcade = false) {
      game.arcade = arcade; figs.forEach((f) => f.dispose()); figs.length = 0; game.begin(id, save); dress(id); hud = game.hud = new Hud(game); document.body.append(hud.root); hud.onExit = () => location.reload(); hud.onQuality = () => { V.setTier(quality()); }; live = true; game.input.enabled = true; game.audio.start(); game.input.lock(); hud.fade(); if (arcade) game.plunge();
      addEventListener('pagehide', () => { if (game.hero.alive) game.store(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && game.hero.alive) game.store(); });
    },
    game, U, HOME,
  };
}
