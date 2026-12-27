import * as T from 'three';
import { CastData, CastRenderer } from './gfx/cast.js';
import { Forest, Scatter } from './gfx/flora.js';
import { U } from './gfx/glsl.js';
import { Grass } from './gfx/grass.js';
import { Likeness } from './gfx/heads.js';
import { Plants } from './gfx/plants.js';
import { Motes } from './gfx/motes.js';
import { Rain } from './gfx/rain.js';
import { Sky } from './gfx/sky.js';
import { Terrain, uploadWorld, Water } from './gfx/terrain.js';
import { SurfaceArrays, uploadPatterns, Wardrobe } from './gfx/textures.js';
import { View, type Tier } from './gfx/view.js';
import { Ground } from './world/ground.js';
import type { WorldData } from './world/layout.js';

/** The rendered island, independent of any rules of play. */
export class Engine {
  readonly view: View;
  readonly sky: Sky;
  readonly ground: Ground;
  readonly terrain: Terrain;
  readonly grass: Grass;
  readonly plants: Plants;
  readonly forest: Forest;
  readonly scatter: Scatter;
  readonly cast: CastRenderer;
  readonly motes: Motes;
  readonly rain: Rain;
  readonly arrays: SurfaceArrays;
  time = 0;

  constructor(canvas: HTMLCanvasElement, tier: Tier, world: WorldData, patterns: { detail: Uint8Array; noise: Uint8Array }, cast: CastData, leaves: T.Texture, gl?: T.WebGLRenderer) {
    this.view = new View(canvas, tier, gl);
    this.arrays = new SurfaceArrays(this.view.gl);
    uploadWorld(world);
    uploadPatterns(patterns.detail, patterns.noise);
    this.ground = new Ground(world);
    this.sky = this.view.both(() => new Sky(this.view));
    this.terrain = new Terrain(this.view);
    new Water(this.view);
    this.grass = new Grass(this.view);
    this.plants = new Plants(this.view, leaves, this.grass.press);
    this.forest = new Forest(this.view, this.ground, leaves);
    this.scatter = new Scatter(this.view, this.ground);
    this.cast = this.view.both(() => new CastRenderer(this.view, cast));
    this.motes = this.view.both(() => new Motes(this.view));
    this.rain = new Rain(this.view);
    // the small shaders that lay pictures out go to the driver before the big ones: behind those, each would keep the page waiting its turn
    const s = new T.Scene(), q = new T.PlaneGeometry(2, 2); for (const m of [...SurfaceArrays.passes({}), ...Wardrobe.passes({}), ...Likeness.passes({})]) s.add(new T.Mesh(q, m)); this.view.early.push([s, new T.Camera()]);
  }
  /** Sends the maps of the island to the card while it has nothing to draw. */
  send() { for (const u of [U.uHeight, U.uNormalMap, U.uSplat, U.uDetail, U.uNoise]) if (u.value) this.view.gl.initTexture(u.value as T.Texture); }

  wardrobe: Wardrobe | null = null; likeness: Likeness | null = null;
  /** Hangs up the pictures of what people wear; blurred ones are ready when this resolves. */
  wear() { this.wardrobe = new Wardrobe(this.view.gl, this.cast.data.sheets, this.view.tier === 'low' ? 384 : 768); this.likeness = new Likeness(this.view.gl, this.cast.data.heads, this.view.tier === 'low'); return this.wardrobe.first(); }
  /** Call after gameplay has moved the camera and pushed its figures. */
  private shade = -1; private readonly was = new T.Vector3(); /** How far the eye opens under the roof overhead; 0 in the open. */ roof = 0; private den = 0; private wide = 1;
  /** The eye opens under the trees and closes again in the clearing. */
  private adapt(dt: number) {
    const V = this.view, p = V.camera.position, e = V.camera.matrixWorld.elements, G = this.ground; let s = 0;
    if (!V.beyond && p.y - G.y(p.x, p.z) < 11) s = 0.5 * G.forest(p.x, p.z) + 0.3 * G.forest(p.x - e[8] * 9, p.z - e[10] * 9) + 0.2 * G.forest(p.x - e[8] * 22, p.z - e[10] * 22);
    const jump = this.shade < 0 || this.was.distanceToSquared(p) > 900; if (jump) { this.den = this.roof ? 1 : 0; this.wide = this.roof || 1; }
    s = Math.min(1, Math.max(0, (s - 0.2) / 0.5)); this.shade = jump ? s : this.shade + (s - this.shade) * (1 - Math.exp(-dt * 1.4)); this.was.copy(p); const k = 1 - Math.exp(-dt * 2.2); if (this.roof) this.wide += (this.roof - this.wide) * (this.den < 0.05 ? 1 : k); this.den += ((this.roof ? 1 : 0) - this.den) * k; V.grade.shade = 0.5 - 0.34 * this.den; V.iris = (1 + 0.85 * this.shade) * (1 - this.den) + this.wide * this.den;
  }
  private readonly level = (x: number, z: number) => this.ground.y(x, z); private readonly tilled = (x: number, z: number) => this.ground.crop(x, z);
  frame(dt: number, focus: T.Vector3) {
    this.time += dt;
    const cam = this.view.camera;
    U.uTime.value = this.time;
    U.uFocus.value.copy(focus);
    cam.updateMatrixWorld();
    if (!this.view.beyond) {
      this.terrain.update(cam);
      this.grass.update(cam, this.level, this.tilled); this.plants.update(cam, this.level);
      this.forest.update(cam);
      this.scatter.update(cam);
    }
    this.adapt(dt); this.motes.update(dt, this.sky, this.den); this.rain.update();
    this.cast.settle(); this.view.render(dt);
  }
}
