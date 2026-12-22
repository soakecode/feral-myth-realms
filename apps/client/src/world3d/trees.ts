import * as THREE from 'three';

/**
 * Procedural 3D trees: real branching skeletons (curved, tapered tubes over
 * three or four levels) with small leaf clusters at the twigs, photoscanned
 * bark and an alpha leaf atlas. A handful of variants is generated once and
 * drawn with chunked InstancedMeshes, so whole forests cost a few draw calls
 * and off-screen chunks are culled.
 *
 * Local units: a generated tree is ~10 units tall with its root at the origin.
 */

export type TreeKind = 'oak' | 'pine' | 'dead' | 'willow';

export interface TreeAsset {
  kind: TreeKind;
  height: number;
  bark: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry | null;
}

/** Shared wind clock; advance it once per frame (seconds). */
export const treeWind = { value: 0 };

type Rand = () => number;
function makeRand(seed: number): Rand {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

class Buf {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  toGeometry(withColor: boolean): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (withColor) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);

/** Tapered tube along a polyline with parallel-transport frames. */
function tube(b: Buf, pts: THREE.Vector3[], radii: number[], sides: number, vStart: number): void {
  const base = b.pos.length / 3;
  const t = new THREE.Vector3(), n = new THREE.Vector3(), bn = new THREE.Vector3(), off = new THREE.Vector3();
  let v = vStart;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (i < pts.length - 1) t.subVectors(pts[i + 1], p); else t.subVectors(p, pts[i - 1]);
    t.normalize();
    if (i === 0) {
      n.crossVectors(t, Math.abs(t.y) > 0.95 ? X : UP).normalize();
    } else {
      n.addScaledVector(t, -n.dot(t)).normalize();
      v += pts[i].distanceTo(pts[i - 1]) / (Math.PI * 2 * Math.max(radii[0], 0.05)) * 0.5;
    }
    bn.crossVectors(t, n);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      off.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(bn, Math.sin(a));
      b.pos.push(p.x + off.x * radii[i], p.y + off.y * radii[i], p.z + off.z * radii[i]);
      b.nor.push(off.x, off.y, off.z);
      b.uv.push(j / sides, v);
    }
  }
  const ring = sides + 1;
  for (let i = 0; i < pts.length - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = base + i * ring + j, c = a + ring;
      b.idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
}

interface Spec {
  levels: number;
  trunkLen: number;
  trunkRadius: number;
  children: number[];      // per level
  childLen: number[];      // length ratio per level
  pitch: [number, number]; // radians from parent direction
  bend: number;
  gravity: number;         // droop per segment (negative pulls down)
  startAt: number;         // first child position along parent
  leafFrom: number;        // level that carries leaves (>= levels => none)
  leafSize: number;
  leafPerBranch: number;
  leafTile: number;        // atlas tile
  conical?: boolean;       // pine: shorter branches toward the top
}

const SPECS: Record<TreeKind, Spec> = {
  oak: {
    levels: 3, trunkLen: 4.6, trunkRadius: 0.42, children: [6, 4, 3], childLen: [0.62, 0.55, 0.5],
    pitch: [0.55, 1.05], bend: 0.16, gravity: -0.02, startAt: 0.42, leafFrom: 2, leafSize: 1.35, leafPerBranch: 11, leafTile: 0,
  },
  willow: {
    levels: 3, trunkLen: 3.8, trunkRadius: 0.44, children: [5, 4, 3], childLen: [0.7, 0.6, 0.7],
    pitch: [0.7, 1.15], bend: 0.12, gravity: -0.16, startAt: 0.5, leafFrom: 2, leafSize: 1.15, leafPerBranch: 10, leafTile: 3,
  },
  pine: {
    levels: 2, trunkLen: 9.6, trunkRadius: 0.3, children: [30, 0], childLen: [0.36, 0.4],
    pitch: [1.6, 1.9], bend: 0.05, gravity: -0.05, startAt: 0.18, leafFrom: 1, leafSize: 1.1, leafPerBranch: 7, leafTile: 2, conical: true,
  },
  dead: {
    levels: 3, trunkLen: 4.2, trunkRadius: 0.36, children: [5, 3, 2], childLen: [0.6, 0.55, 0.5],
    pitch: [0.5, 1.0], bend: 0.3, gravity: -0.03, startAt: 0.35, leafFrom: 9, leafSize: 0, leafPerBranch: 0, leafTile: 0,
  },
};

const SIDES = [8, 6, 4, 3];
const SEGS = [9, 6, 4, 3];

function randomPerp(dir: THREE.Vector3, angle: number, out: THREE.Vector3): THREE.Vector3 {
  const n = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.95 ? X : UP).normalize();
  const bn = new THREE.Vector3().crossVectors(dir, n);
  return out.copy(n).multiplyScalar(Math.cos(angle)).addScaledVector(bn, Math.sin(angle)).normalize();
}

/** Build one tree variant. */
export function makeTreeAsset(kind: TreeKind, seed: number): TreeAsset {
  const spec = SPECS[kind];
  const r = makeRand(seed * 7919 + kind.length * 131);
  const bark = new Buf();
  const leaves = new Buf();
  const crownCenter = new THREE.Vector3(0, spec.trunkLen * (kind === 'pine' ? 0.55 : 1.0), 0);
  let maxY = 0;

  const grow = (origin: THREE.Vector3, dir: THREE.Vector3, len: number, radius: number, level: number) => {
    const segs = SEGS[level];
    const pts = [origin.clone()];
    const radii = [radius];
    const d = dir.clone();
    const p = origin.clone();
    const wobble = new THREE.Vector3();
    for (let i = 1; i <= segs; i++) {
      wobble.set(r() - 0.5, (r() - 0.5) * 0.5, r() - 0.5).multiplyScalar(spec.bend * (level === 0 ? 0.5 : 1));
      d.add(wobble);
      d.y += spec.gravity * (level + 1) * (kind === 'willow' && level >= 1 ? 2.2 : 1);
      if (level === 0 && kind !== 'dead') d.lerp(UP, 0.25);
      d.normalize();
      p.addScaledVector(d, len / segs);
      pts.push(p.clone());
      const k = i / segs;
      radii.push(radius * (1 - k * (level === 0 && kind === 'pine' ? 0.92 : 0.7)));
      maxY = Math.max(maxY, p.y);
    }
    // root flare
    if (level === 0) radii[0] *= 1.45;
    tube(bark, pts, radii, SIDES[level], r());

    const sample = (t: number, out: THREE.Vector3, outDir: THREE.Vector3) => {
      const f = t * segs;
      const i = Math.min(segs - 1, Math.floor(f));
      const k = f - i;
      out.lerpVectors(pts[i], pts[i + 1], k);
      outDir.subVectors(pts[i + 1], pts[i]).normalize();
      return radii[i] + (radii[i + 1] - radii[i]) * k;
    };

    if (level + 1 < spec.levels) {
      const n = spec.children[level];
      const golden = 2.39996;
      const phase = r() * Math.PI * 2;
      for (let c = 0; c < n; c++) {
        const t = spec.startAt + (1 - spec.startAt) * ((c + r() * 0.6) / n);
        const at = new THREE.Vector3(), pd = new THREE.Vector3();
        const pr = sample(Math.min(0.97, t), at, pd);
        const side = randomPerp(pd, phase + c * golden + (r() - 0.5) * 0.5, new THREE.Vector3());
        const pitch = spec.pitch[0] + r() * (spec.pitch[1] - spec.pitch[0]);
        const cd = pd.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(side, Math.sin(pitch)).normalize();
        let cl = len * spec.childLen[level] * (0.75 + r() * 0.5);
        if (spec.conical) cl = len * spec.childLen[level] * (1.15 - t) * (0.8 + r() * 0.35);
        grow(at, cd, cl, Math.max(0.025, pr * 0.62), level + 1);
      }
    }

    if (level >= spec.leafFrom && spec.leafPerBranch > 0) addLeaves(pts, level);
  };

  const q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4();
  const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];
  const addLeaves = (pts: THREE.Vector3[], level: number) => {
    const count = spec.leafPerBranch + (level > spec.leafFrom ? 0 : 2);
    const tile = spec.leafTile + (spec.leafTile === 0 && r() < 0.5 ? 1 : 0);
    const tu = (tile % 2) * 0.5, tv = (1-Math.floor(tile / 2)) * 0.5;
    for (let i = 0; i < count; i++) {
      const t = 0.3 + 0.7 * (i / count) + r() * 0.08;
      const f = Math.min(pts.length - 1.001, t * (pts.length - 1));
      const k = Math.floor(f);
      const at = new THREE.Vector3().lerpVectors(pts[k], pts[k + 1], f - k);
      const size = spec.leafSize * (0.75 + r() * 0.5);
      e.set(r() * Math.PI * 2, r() * Math.PI * 2, r() * Math.PI * 2);
      if (kind === 'willow') e.set((r() - 0.5) * 0.5, r() * Math.PI * 2, Math.PI + (r() - 0.5) * 0.5);
      q.setFromEuler(e);
      m.compose(at, q, new THREE.Vector3(size, size * (kind === 'willow' ? 1.8 : 1), size));
      // normals point away from the crown centre: soft, volumetric shading
      const nrm = at.clone().sub(crownCenter);
      nrm.y = Math.max(nrm.y, 0) + 0.35 * nrm.length();
      nrm.normalize();
      const shade = 0.8 + 0.25 * Math.min(1, Math.max(0, (at.y - crownCenter.y * 0.5) / (crownCenter.y + 2)));
      const hueJit = 0.9 + r() * 0.2;
      const base = leaves.pos.length / 3;
      for (const [cx, cy] of corners) {
        const v = new THREE.Vector3(cx, cy, 0).applyMatrix4(m);
        leaves.pos.push(v.x, v.y, v.z);
        leaves.nor.push(nrm.x, nrm.y, nrm.z);
        leaves.uv.push(tu + (cx + 0.5) * 0.5, tv + cy * 0.5);
        leaves.col.push(shade * hueJit, shade, shade * (0.95 + r() * 0.1));
      }
      leaves.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };

  grow(new THREE.Vector3(0, -0.3, 0), UP.clone(), spec.trunkLen, spec.trunkRadius, 0);
  const barkGeo = bark.toGeometry(false);
  const leafGeo = leaves.pos.length ? leaves.toGeometry(true) : null;
  // normalise to ~10 units tall
  const s = 10 / Math.max(1, maxY);
  barkGeo.scale(s, s, s);
  leafGeo?.scale(s, s, s);
  barkGeo.computeBoundingSphere();
  leafGeo?.computeBoundingSphere();
  return { kind, height: 10, bark: barkGeo, leaves: leafGeo };
}

// ---- materials -------------------------------------------------------------

let leafAtlas: THREE.CanvasTexture | null = null;

/** 2×2 atlas: broadleaf twig A, broadleaf twig B, needle tuft, willow strand. */
function getLeafAtlas(): THREE.CanvasTexture {
  if (leafAtlas) return leafAtlas;
  const S = 512, H = 256;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = makeRand(42);
  const leaf = (x: number, y: number, len: number, wid: number, ang: number, tone: number) => {
    g.save();
    g.translate(x, y); g.rotate(ang);
    const grad = g.createLinearGradient(-wid, 0, wid, 0);
    const a = Math.round(100 + tone * 60), b = Math.round(150 + tone * 70);
    grad.addColorStop(0, `rgb(${a * 0.55},${a},${a * 0.42})`);
    grad.addColorStop(0.5, `rgb(${b * 0.62},${b},${b * 0.46})`);
    grad.addColorStop(1, `rgb(${a * 0.5},${a * 0.92},${a * 0.4})`);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(wid, -len * 0.25, wid * 0.8, -len * 0.75, 0, -len);
    g.bezierCurveTo(-wid * 0.8, -len * 0.75, -wid, -len * 0.25, 0, 0);
    g.fill();
    g.strokeStyle = `rgba(40,55,25,.55)`; g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.92); g.stroke();
    g.lineWidth = 0.6;
    for (let i = 1; i < 5; i++) {
      const yy = -len * i / 5.5;
      g.beginPath(); g.moveTo(0, yy); g.lineTo(wid * 0.55, yy - len * 0.08); g.moveTo(0, yy); g.lineTo(-wid * 0.55, yy - len * 0.08); g.stroke();
    }
    g.restore();
  };
  // broadleaf twigs (tiles 0 and 1)
  for (let tile = 0; tile < 2; tile++) {
    const ox = tile * H, oy = 0;
    g.strokeStyle = 'rgb(70,55,40)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(ox + H / 2, oy + H - 4); g.quadraticCurveTo(ox + H / 2 + 14, oy + H / 2, ox + H / 2 - 6, oy + 18); g.stroke();
    const n = 15 + tile * 4;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const y = oy + H - 20 - t * (H - 50);
      const x = ox + H / 2 + Math.sin(t * 3) * 8;
      const side = i % 2 ? 1 : -1;
      leaf(x, y, 46 + r() * 30, 15 + r() * 9, side * (0.7 + r() * 0.6), r());
    }
  }
  // needle tuft (tile 2)
  {
    const ox = 0, oy = H;
    for (let i = 0; i < 9; i++) {
      const sx = ox + 30 + i * 24, sy = oy + H - 10;
      const ex = sx + (r() - 0.5) * 40, ey = oy + 20 + r() * 30;
      g.strokeStyle = 'rgb(60,48,36)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
      for (let k = 0; k < 40; k++) {
        const t = k / 40;
        const px = sx + (ex - sx) * t, py = sy + (ey - sy) * t;
        const tone = 60 + r() * 60;
        g.strokeStyle = `rgb(${tone * 0.5},${tone},${tone * 0.55})`; g.lineWidth = 1.4;
        for (const sd of [-1, 1]) {
          g.beginPath(); g.moveTo(px, py); g.lineTo(px + sd * (10 + r() * 8), py - 6 - r() * 6); g.stroke();
        }
      }
    }
  }
  // willow strand (tile 3)
  {
    const ox = H, oy = H;
    for (let s = 0; s < 6; s++) {
      const x0 = ox + 40 + s * 34;
      for (let i = 0; i < 12; i++) {
        leaf(x0 + Math.sin(i) * 4, oy + 14 + i * 19, 26 + r() * 10, 6 + r() * 3, Math.PI + (r() - 0.5) * 0.8, r());
      }
    }
  }
  leafAtlas = new THREE.CanvasTexture(c);
  leafAtlas.colorSpace = THREE.SRGBColorSpace;
  leafAtlas.anisotropy = 4;
  leafAtlas.generateMipmaps = true;
  return leafAtlas;
}

/** Inject a gentle, height-weighted sway into a material's vertex stage. */
function addWind(mat: THREE.Material, strength: number, flutter: boolean) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = treeWind;
    shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        float hgt = max(position.y - 2.0, 0.0);
        vec3 wp = vec3(0.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix[3].xyz;
        #endif
        float ph = wp.x * 0.013 + wp.z * 0.017;
        float sway = sin(uWindTime * 1.4 + ph) * 0.6 + sin(uWindTime * 2.9 + ph * 1.7) * 0.25;
        transformed.x += sway * hgt * ${(strength * 0.01).toFixed(4)};
        transformed.z += cos(uWindTime * 1.1 + ph) * hgt * ${(strength * 0.006).toFixed(4)};
        ${flutter ? `transformed += normal * sin(uWindTime * 5.0 + position.x * 3.0 + position.z * 2.0) * ${(strength * 0.012).toFixed(4)} * step(0.5, hgt);` : ''}
      }`
    );
  };
}

export interface TreeMaterials {
  bark: THREE.MeshStandardMaterial;
  leaves: THREE.MeshStandardMaterial;
  leafDepth: THREE.MeshDepthMaterial;
}

let shared: TreeMaterials | null = null;

export function getTreeMaterials(): TreeMaterials {
  if (shared) return shared;
  const tl = new THREE.TextureLoader();
  const load = (f: string, srgb: boolean) => {
    const t = tl.load('/textures/' + f + '.webp');
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 1);
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const bark = new THREE.MeshStandardMaterial({
    map: load('bark_brown_02_diff', true),
    normalMap: load('bark_brown_02_nor', false),
    color: 0xb4a898,
    roughness: 0.95,
  });
  addWind(bark, 0.35, false);
  const atlas = getLeafAtlas();
  const leaves = new THREE.MeshStandardMaterial({
    map: atlas,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.82,
  });
  addWind(leaves, 1, true);
  const leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas, alphaTest: 0.42 });
  shared = { bark, leaves, leafDepth };
  return shared;
}

// ---- forest instancing -------------------------------------------------------

interface Placement { v: number; m: THREE.Matrix4; c: THREE.Color; x: number; z: number }

/**
 * Collects tree placements and builds chunked InstancedMeshes (one per
 * variant per grid cell) so the renderer can frustum-cull whole groves.
 */
export class ForestBuilder {
  readonly variants: TreeAsset[] = [];
  private items: Placement[] = [];
  private chunks: THREE.InstancedMesh[] = [];
  private kindIndex = new Map<TreeKind, number[]>();

  constructor(kinds: TreeKind[], perKind = 2, seed = 1) {
    for (const k of kinds) {
      const ids: number[] = [];
      for (let i = 0; i < perKind; i++) {
        ids.push(this.variants.length);
        this.variants.push(makeTreeAsset(k, seed + i * 101));
      }
      this.kindIndex.set(k, ids);
    }
  }

  /** Place a tree with its base at (x,y,z), `height` world units tall. */
  add(kind: TreeKind, x: number, y: number, z: number, height: number, rotY: number, tint: THREE.Color, pick = Math.random()) {
    const ids = this.kindIndex.get(kind);
    if (!ids?.length) return;
    const v = ids[Math.floor(pick * ids.length) % ids.length];
    const s = height / this.variants[v].height;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(UP, rotY),
      new THREE.Vector3(s, s * (0.92 + ((pick * 7.3) % 1) * 0.16), s)
    );
    this.items.push({ v, m, c: tint.clone(), x, z });
  }

  get count() { return this.items.length; }

  build(cell: number, opts: { shadows: boolean }): THREE.Group {
    const mats = getTreeMaterials();
    const group = new THREE.Group();
    const buckets = new Map<string, Placement[]>();
    for (const it of this.items) {
      const key = it.v + ':' + Math.floor(it.x / cell) + ':' + Math.floor(it.z / cell);
      let b = buckets.get(key);
      if (!b) { b = []; buckets.set(key, b); }
      b.push(it);
    }
    for (const [key, list] of buckets) {
      const asset = this.variants[Number(key.split(':')[0])];
      const barkMesh = new THREE.InstancedMesh(asset.bark, mats.bark, list.length);
      barkMesh.castShadow = opts.shadows;
      barkMesh.receiveShadow = true;
      list.forEach((it, i) => barkMesh.setMatrixAt(i, it.m));
      barkMesh.computeBoundingSphere();
      group.add(barkMesh);
      this.chunks.push(barkMesh);
      if (asset.leaves) {
        const leafMesh = new THREE.InstancedMesh(asset.leaves, mats.leaves, list.length);
        leafMesh.customDepthMaterial = mats.leafDepth;
        leafMesh.castShadow = opts.shadows;
        leafMesh.receiveShadow = true;
        list.forEach((it, i) => { leafMesh.setMatrixAt(i, it.m); leafMesh.setColorAt(i, it.c); });
        leafMesh.computeBoundingSphere();
        group.add(leafMesh);
        this.chunks.push(leafMesh);
      }
    }
    return group;
  }

  /** Hide whole chunks beyond `maxDist` (they are lost in fog anyway). */
  cull(x: number, z: number, maxDist: number) {
    for (const m of this.chunks) {
      const bs = m.boundingSphere;
      if (!bs) continue;
      const d = Math.hypot(bs.center.x - x, bs.center.z - z) - bs.radius;
      m.visible = d < maxDist;
    }
  }

  /** Free the generated geometries (materials are shared and kept). */
  dispose() {
    for(const chunk of this.chunks)chunk.dispose();
    for (const v of this.variants) { v.bark.dispose(); v.leaves?.dispose(); }
  }
}
