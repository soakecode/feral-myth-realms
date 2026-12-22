import * as T from 'three';
import { CastData, CastRenderer } from './gfx/cast.js';
import { Forest, Scatter } from './gfx/flora.js';
import { U } from './gfx/glsl.js';
import { Grass } from './gfx/grass.js';
import { Sky } from './gfx/sky.js';
import { Terrain, uploadWorld, Water } from './gfx/terrain.js';
import { SurfaceArrays, uploadPatterns } from './gfx/textures.js';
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
  readonly forest: Forest;
  readonly scatter: Scatter;
  readonly cast: CastRenderer;
  readonly arrays: SurfaceArrays;
  time = 0;

  constructor(canvas: HTMLCanvasElement, tier: Tier, world: WorldData, patterns: { detail: Uint8Array; noise: Uint8Array }, cast: CastData, gl?: T.WebGLRenderer) {
    this.view = new View(canvas, tier, gl);
    this.arrays = new SurfaceArrays(this.view.gl);
    uploadWorld(world);
    uploadPatterns(patterns.detail, patterns.noise);
    this.ground = new Ground(world);
    this.sky = this.view.both(() => new Sky(this.view));
    this.terrain = new Terrain(this.view);
    new Water(this.view);
    this.grass = new Grass(this.view);
    this.forest = new Forest(this.view, this.ground);
    this.scatter = new Scatter(this.view, this.ground);
    this.cast = this.view.both(() => new CastRenderer(this.view, cast));
  }

  /** Call after gameplay has moved the camera and pushed its figures. */
  frame(dt: number, focus: T.Vector3) {
    this.time += dt;
    const cam = this.view.camera;
    U.uTime.value = this.time;
    U.uFocus.value.copy(focus);
    cam.updateMatrixWorld();
    if (!this.view.beyond) {
      this.terrain.update(cam);
      this.grass.update(cam, (x, z) => this.ground.y(x, z));
      this.forest.update(cam);
      this.scatter.update(cam);
    }
    this.view.render(dt);
  }
}
