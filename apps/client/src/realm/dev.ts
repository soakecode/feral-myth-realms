// Visual test bench (not shipped: dev.html is not a build input).
import * as T from 'three';
import { CastData } from './gfx/cast.js';
import { leaves } from './gfx/textures.js';
import { Figure } from './gfx/figure.js';
import { Beast } from './gfx/beast.js';
import { Fx } from './gfx/fx.js';
import { Heads } from './gfx/heads.js';
import { Engine } from './engine.js';
import { Builder } from './gfx/build.js';
import { bridge } from './world/bridge.js';
import { SITE, type Spots } from './world/sites.js';
import { Solids } from './world/solids.js';
import { BRIDGE, PLACES } from './world/layout.js';
import type { Tier } from './gfx/view.js';
import type { WorldData } from './world/layout.js';

const q = new URLSearchParams(location.search), log: string[] = [];
const W = window as unknown as Record<string, unknown>;
W.__log = log;
const worker = new Worker(new URL('./world/worker.ts', import.meta.url), { type: 'module' });
const parts: { detail?: Uint8Array; noise?: Uint8Array; world?: WorldData } = {};
const t0 = performance.now(), stamp = (s: string) => log.push(`${Math.round(performance.now() - t0)} ${s}`);
const ready = new Promise<void>((ok) => { worker.onmessage = (e) => { Object.assign(parts, e.data); if (parts.world) { stamp('world'); ok(); } }; });
const [cast, plants] = await Promise.all([CastData.load('/realm/cast.bin', Heads.load('/realm/heads.bin')).then((c) => (stamp('cast'), c)), leaves(2048), ready]);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const E = new Engine(canvas, (q.get('tier') ?? 'medium') as Tier, parts.world!, { detail: parts.detail!, noise: parts.noise! }, cast, plants);
stamp('engine');
await Promise.all([E.arrays.load(0), E.wear()]); stamp('tex0'); await E.arrays.load(1); await E.likeness!.rest(); await E.wardrobe!.rest(); await E.terrain.refine(E.view); stamp('tex1');
E.view.resize(innerWidth, innerHeight);
E.sky.hour = Number(q.get('h') ?? 8); E.sky.update(0);
const allFires: import('./gfx/build.js').Fire[] = [];
{ const so = new Solids(E.ground), own = { value: new T.Vector3(0.15, 0.016, 0.014) }; let n = 0; const t = performance.now();
  for (const p of PLACES) { const b = new Builder(so, p.x, parts.world!.levels[p.id], p.z, p.yaw, ++n, n), s: Spots = { chests: [], posts: [], plots: [], chief: [0, 0] }; SITE[p.kind](b, s); allFires.push(...b.fires); b.mesh(E.view, own); log.push(`${p.id} ${b.tris}`); }
  const b = new Builder(so, BRIDGE.x, 0, BRIDGE.z, 0); bridge(b, BRIDGE.half, BRIDGE.width, BRIDGE.deck); allFires.push(...b.fires); b.mesh(E.view, own); stamp('sites ' + Math.round(performance.now() - t)); }
const C = E.view.camera, focus = new T.Vector3(), figs: Figure[] = [];
const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number, abs = false) => { C.position.set(x, abs ? y : E.ground.y(x, z) + y, z); C.lookAt(tx, abs ? ty : E.ground.y(tx, tz) + ty, tz); };
look(40, 1.8, 930, -60, 2, 700);
const F = (p: string[], x: number, z: number, yaw: number, clip = 'Idle', tint?: [number, number, number], scale = 1) => { const f = new Figure(E.cast, p, tint); f.x = x; f.z = z; f.y = E.ground.y(x, z); f.yaw = yaw; f.scale = scale; f.play(clip, 0); figs.push(f); return f; };
const fx = new Fx(E.view, (x, z) => E.ground.y(x, z)), beasts: Beast[] = [];
const B = (k: 'horse' | 'wolf', x: number, z: number, yaw: number, speed = 0) => { const b = new Beast(E.cast, k); b.x = x; b.z = z; b.y = E.ground.y(x, z); b.yaw = yaw; b.speed = speed; beasts.push(b); return b; };
Object.assign(W, { fx, B, FI: allFires, E, T, look, F, figs, C, focus });
let last = performance.now(), ft = 0, n = 0;
const tick = (now: number) => {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; ft += dt; n++;
  if (ft > 1) { W.__fps = `${(n / ft).toFixed(1)}fps ${E.view.calls}calls ${(E.view.tris / 1e3).toFixed(0)}k ${E.view.internal.join('x')} scale ${E.view.scale.toFixed(2)}`; ft = 0; n = 0; }
  E.cast.begin();
  for (const f of figs) { const d = C.position.distanceTo(new T.Vector3(f.x, f.y, f.z)); f.update(dt, d, true, E.time); f.submit(E.view.lines / d); }
  for (const b of beasts) { b.update(dt, true); b.submit(E.view.lines / C.position.distanceTo(new T.Vector3(b.x, b.y, b.z))); }
  E.cast.end(); fx.fires = allFires; fx.update(dt, C.position);
  if (!W.lockFocus) { C.getWorldDirection(focus); focus.multiplyScalar(14).add(C.position); focus.y = E.ground.y(focus.x, focus.z); }
  E.frame(dt, focus);
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
stamp('running');
W.__ready = true;
