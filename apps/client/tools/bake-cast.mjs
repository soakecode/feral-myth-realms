// Bakes bodies, weapons, beasts and animation clips into public/realm/cast.bin
//   node tools/bake-cast.mjs [only,these,models]
import { deflateRawSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import * as T from 'three';
import { bake } from './sdf.mjs';
import * as cast from './cast.mjs';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const HUMAN = ['hips', 'spine', 'chest', 'head', 'upperarmL', 'lowerarmL', 'handL', 'slotL', 'upperarmR', 'lowerarmR', 'handR', 'slotR', 'upperlegL', 'lowerlegL', 'footL', 'toesL', 'upperlegR', 'lowerlegR', 'footR', 'toesR', 'cape0', 'cape1', 'cape2'];
const PARENT = [-1, 0, 1, 2, 2, 4, 5, 6, 2, 8, 9, 10, 0, 12, 13, 14, 0, 16, 17, 18, 2, 20, 21];
const JOINT = { hips: [0, 0.93, 0], spine: [0, 1.05, 0], chest: [0, 1.22, 0], head: [0, 1.56, 0], upperarm: [0.185, 1.47, -0.01], lowerarm: [0.465, 1.47, -0.01], hand: [0.735, 1.47, 0], slot: [0.8, 1.434, 0], upperleg: [0.095, 0.94, 0], lowerleg: [0.1, 0.5, 0.01], foot: [0.1, 0.095, -0.02], toes: [0.105, 0.03, 0.115], cape0: [0, 1.5, -0.13], cape1: [0, 1.14, -0.17], cape2: [0, 0.78, -0.2] };
const joint = (b) => { const s = b.endsWith('R') ? -1 : 1, j = JOINT[b] ?? JOINT[b.slice(0, -1)]; return [j[0] * s, j[1], j[2]]; };
const BEAST = ['body', 'rump', 'neck1', 'neck2', 'headQ', 'tail1', 'tail2', 'upperlegFL', 'lowerlegFL', 'footFL', 'upperlegFR', 'lowerlegFR', 'footFR', 'upperlegBL', 'lowerlegBL', 'footBL', 'upperlegBR', 'lowerlegBR', 'footBR'];

const body = { min: [-0.95, -0.02, -0.34], max: [0.95, 1.72, 0.34], cell: 0.0085 }, head = { min: [-0.24, 1.42, -0.24], max: [0.24, 2.14, 0.28], cell: 0.0048 };
const RECIPES = {
  guardian: { ...body, tris: 9000, lod: 1500 }, berserker: { ...body, tris: 9000, lod: 1500 }, arcanist: { ...body, tris: 8000, lod: 1400 }, soldier: { ...body, tris: 6000, lod: 1200 },
  colossus: { ...body, min: [-1, -0.03, -0.42], max: [1, 1.86, 0.42], tris: 6000, lod: 1500 },
  wolfHelm: { ...head, tris: 2600, lod: 350 }, bearHood: { ...head, tris: 3200, lod: 350 }, wizardHat: { ...head, tris: 3000, lod: 350 }, kettleHat: { ...head, tris: 2000, lod: 280 }, skullMask: { ...head, tris: 2400, lod: 320 }, ironCrown: { ...head, tris: 2400, lod: 320 },
  sword: { min: [-0.84, 1.33, -0.14], max: [-0.68, 1.54, 0.99], cell: 0.0042, tris: 420, lod: 60 }, axe: { min: [-1.04, 1.38, -0.2], max: [-0.7, 1.49, 0.7], cell: 0.0045, tris: 700, lod: 90 }, axeL: { min: [0.56, 1.38, -0.2], max: [0.9, 1.49, 0.7], cell: 0.0045, tris: 700, lod: 90 },
  maul: { min: [-1.02, 1.31, -0.5], max: [-0.58, 1.56, 1.1], cell: 0.0075, tris: 800, lod: 120 }, spear: { min: [-0.86, 1.38, -0.84], max: [-0.74, 1.49, 1.45], cell: 0.0055, tris: 400, lod: 60 }, staff: { min: [-0.9, 1.33, -0.9], max: [-0.7, 1.54, 1.08], cell: 0.0055, tris: 1100, lod: 110 },
  bow: { min: [0.6, 1.39, -0.8], max: [1.02, 1.48, 0.8], cell: 0.0045, tris: 700, lod: 120 }, shield: { min: [0.22, 1.46, -0.42], max: [1.1, 1.64, 0.46], cell: 0.0065, tris: 1500, lod: 220 },
  horse: { min: [-0.46, -0.02, -1.2], max: [0.46, 2.26, 1.55], cell: 0.0125, tris: 8000, lod: 1500, beast: true }, wolf: { min: [-0.22, -0.02, -0.86], max: [0.22, 1.04, 0.88], cell: 0.0075, tris: 3600, lod: 700, beast: true },
  arrow: { min: [-0.035, -0.035, -0.4], max: [0.035, 0.035, 0.44], cell: 0.0034, tris: 160, lod: 40, plain: true },
};

function cape() { // a cloth grid hung from the shoulders, three simulated bones long
  const W = 11, H = 13, pos = [], nor = [], col = [], mat = [], bi = [], bw = [], idx = [];
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const u = i / W - 0.5, v = j / H, half = 0.19 + v * 0.2, fold = Math.sin(u * 21) * (0.006 + v * 0.03);
    const wrap = Math.pow(Math.abs(u) * 2, 2.2) * (1 - v * 0.75) * 0.09;
    pos.push(u * 2 * half, 1.53 - v * 1.12 - wrap * 0.35 + (v === 1 ? Math.sin(i * 2.7) * 0.02 : 0), -0.135 - v * 0.09 + fold + wrap);
    const s = Math.cos(u * 21) * (0.006 + v * 0.03) * 21 / (2 * half), l = Math.hypot(s, 0.1, 1);
    nor.push(s / l, 0.1 / l, -1 / l);
    const c = 0.8 + 0.2 * Math.cos(u * 21) - (v > 0.93 ? 0.35 : 0); col.push(...[0.72 * c, 0.72 * c, 0.72 * c].map((q) => Math.round(Math.sqrt(q) * 255)), 255);
    mat.push(0, Math.round((0.72 + 0.28 * Math.min(1, v * 2 + 0.3)) * 255));
    const y = v * 3, a = Math.min(2, Math.floor(y)), f = y - a, B = HUMAN.indexOf('cape0');
    const top = Math.max(0, 1 - v * 7), w = [Math.round(255 * top), 0, 0, 0];
    const smoothF = Math.max(0, (f - 0.5)) * 1, k = a < 2 ? smoothF : 0;
    w[1] = Math.round(255 * (1 - top) * (1 - k)); w[2] = 255 - w[0] - w[1];
    bi.push(2, B + a, B + Math.min(2, a + 1), 0); bw.push(...w);
  }
  const at = (i, j) => j * (W + 1) + i;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) idx.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
  return { n: pos.length / 3, idx: new Uint32Array(idx), low: new Uint32Array(idx), pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Uint8Array(col), mat: new Uint8Array(mat), bi: new Uint8Array(bi), bw: new Uint8Array(bw) };
}

if (!isMainThread) {
  parentPort.on('message', async (name) => {
    const r = RECIPES[name], t = Date.now(), model = name === 'axeL' ? cast.axe(1) : cast[name]();
    const o = await bake(model, r, r.beast ? BEAST : r.plain ? ['root'] : HUMAN);
    parentPort.postMessage({ name, o, ms: Date.now() - t });
  });
} else {
  const cacheDir = here('./.cache/'); mkdirSync(cacheDir, { recursive: true });
  const only = process.argv[2]?.split(','), names = Object.keys(RECIPES), todo = names.filter((n) => (only ? only.includes(n) : true) || !existsSync(cacheDir + n + '.json'));
  const pack = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, ArrayBuffer.isView(v) ? { t: v.constructor.name, b: Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64') } : v])));
  const unpack = (s) => Object.fromEntries(Object.entries(JSON.parse(s)).map(([k, v]) => { if (!v?.t) return [k, v]; const b = Buffer.from(v.b, 'base64'); return [k, new globalThis[v.t](b.buffer.slice(b.byteOffset, b.byteOffset + b.length))]; }));
  await new Promise((done) => {
    let left = todo.length; if (!left) return done();
    const nW = Math.min(3, cpus().length - 1, left);
    for (let i = 0; i < nW; i++) {
      const w = new Worker(fileURLToPath(import.meta.url)); const next = () => (todo.length ? w.postMessage(todo.shift()) : w.terminate());
      w.on('error', (e) => { console.error(e); process.exit(1); });
      w.on('message', ({ name, o, ms }) => { writeFileSync(cacheDir + name + '.json', pack(o)); console.log(name.padEnd(11), 'verts', o.n, 'tris', o.idx.length / 3, '/', o.low.length / 3, ms + 'ms'); if (!--left) done(); next(); });
      next();
    }
  });

  // ---- skeleton and clips from the CC0 KayKit rig -----------------------------
  const glb = readFileSync(here('../public-clasico/models/Knight.glb')), jl = glb.readUInt32LE(12), J = JSON.parse(glb.slice(20, 20 + jl)), bin = glb.slice(28 + jl);
  const acc = (i) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return new Float32Array(bin.buffer.slice(bin.byteOffset + o, bin.byteOffset + o + a.count * n * 4)); };
  const byName = Object.fromEntries(J.nodes.map((n, i) => [n.name, i]));
  const src = (b) => (/[LR]$/.test(b) ? b.slice(0, -1).replace('slot', 'handslot') + '.' + b.slice(-1).toLowerCase() : b);
  const Q = (a) => new T.Quaternion(...(a ?? [0, 0, 0, 1]));
  const restLocal = HUMAN.map((b) => { if (b.startsWith('cape')) return new T.Quaternion(); const n = Q(J.nodes[byName[src(b)]].rotation); return b.startsWith('hand') ? Q(J.nodes[byName['wrist.' + b.slice(-1).toLowerCase()]].rotation).multiply(n) : n; });
  const restWorld = []; HUMAN.forEach((b, i) => { restWorld[i] = PARENT[i] < 0 ? restLocal[i].clone() : restWorld[PARENT[i]].clone().multiply(restLocal[i]); });
  const offset = HUMAN.map((b, i) => { const p = new T.Vector3(...joint(b)); if (PARENT[i] < 0) return p; return p.sub(new T.Vector3(...joint(HUMAN[PARENT[i]]))).applyQuaternion(restWorld[PARENT[i]].clone().invert()); });
  const CLIPS = ['Idle', '2H_Melee_Idle', 'Unarmed_Idle', 'Walking_A', 'Walking_Backwards', 'Running_A', 'Running_B', 'Running_Strafe_Left', 'Running_Strafe_Right', 'Jump_Start', 'Jump_Idle', 'Jump_Land', 'Dodge_Forward', 'Dodge_Backward', 'Dodge_Left', 'Dodge_Right', '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Stab', '2H_Melee_Attack_Chop', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Spin', '2H_Melee_Attack_Spinning', '2H_Melee_Attack_Stab', 'Dualwield_Melee_Attack_Chop', 'Dualwield_Melee_Attack_Slice', 'Dualwield_Melee_Attack_Stab', 'Blocking', 'Block_Hit', 'Block_Attack', 'Hit_A', 'Hit_B', 'Death_A', 'Death_B', 'Spellcast_Shoot', 'Spellcast_Raise', 'Spellcast_Long', 'Spellcasting', '2H_Ranged_Aiming', '2H_Ranged_Shoot', 'Throw', 'Cheer', 'Interact', 'Use_Item', 'Sit_Floor_Idle', 'Sit_Chair_Idle', 'Unarmed_Melee_Attack_Kick'];
  const LOOP = /Idle|Walking|Running|Blocking|Spinning|Spellcasting|Aiming/, FPS = 20, NB = 20, clips = [], frames = [];
  for (const name of CLIPS) {
    const a = J.animations.find((x) => x.name === name); if (!a) throw new Error(name);
    const tr = {}; let dur = 0;
    for (const c of a.channels) { const s = a.samplers[c.sampler], t = acc(s.input); dur = Math.max(dur, t[t.length - 1]); tr[c.target.node + c.target.path] = { t, v: acc(s.output), step: s.interpolation === 'STEP' }; }
    const val = (node, path, t, w) => {
      const k = tr[node + path]; if (!k) return J.nodes[node][path] ?? (w === 4 ? [0, 0, 0, 1] : [0, 0, 0]);
      let i = 0; while (i < k.t.length - 2 && k.t[i + 1] <= t) i++;
      const f = k.t.length < 2 ? 0 : Math.min(1, Math.max(0, (t - k.t[i]) / (k.t[i + 1] - k.t[i]))), A = k.v.subarray(i * w, i * w + w), B = k.t.length < 2 ? A : k.v.subarray(i * w + w, i * w + 2 * w);
      return w === 4 ? Q(A).slerp(Q(B), f).toArray() : [0, 1, 2].map((q) => A[q] + (B[q] - A[q]) * f);
    };
    const n = Math.max(2, Math.round(dur * FPS) + 1);
    clips.push({ name, dur: +dur.toFixed(3), n, loop: LOOP.test(name) ? 1 : 0 });
    for (let f = 0; f < n; f++) {
      const t = (f / (n - 1)) * dur, rq = Q(val(byName.root, 'rotation', t, 4)), rp = new T.Vector3(...val(byName.root, 'translation', t, 3)), hp = new T.Vector3(...val(byName.hips, 'translation', t, 3)).applyQuaternion(rq).add(rp);
      const fr = [hp.x * 1.55, 0.93 + (hp.y - 0.406) * 1.83, hp.z * 1.55];
      for (let b = 0; b < NB; b++) { let q = Q(val(byName[src(HUMAN[b])], 'rotation', t, 4)); if (b === 0) q = rq.clone().multiply(q); if (HUMAN[b].startsWith('hand')) q = Q(val(byName['wrist.' + HUMAN[b].slice(-1).toLowerCase()], 'rotation', t, 4)).multiply(q); if (/^upperarm/.test(HUMAN[b]) && !/^2H|Bow|Ranged|Long|Raise/.test(name)) { // realistic shoulders: hanging arms fall closer to the body
          const L = HUMAN[b].endsWith('L'), d = new T.Vector3(0, 1, 0).applyQuaternion(q), out = Math.max(0, d.x * (L ? 1 : -1)), k = Math.min(1, Math.max(0, -d.y * 1.8 + 0.15)), full = /Idle|Walk|Run|Jump|Block|Hit|Death|Interact|Item|Sit/.test(name) || L ? 0.95 : 0.4;
          q.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), (L ? -1 : 1) * Math.min(0.62, out * full) * k)); }
        q.normalize(); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); fr.push(q.x, q.y, q.z); }
      frames.push(fr);
    }
  }

  // ---- container ---------------------------------------------------------------
  const chunks = [], meta = { human: { bones: HUMAN, parent: PARENT, rest: restLocal.map((q) => q.toArray().map((v) => +v.toFixed(6))), offset: offset.map((v) => v.toArray().map((x) => +x.toFixed(5))), animated: NB }, beast: BEAST, clips, frames: frames.length, meshes: {} };
  /** 16-bit delta stream split into low and high bytes: deflates far better. */
  const put16 = (get, count, stride) => { const lo = Buffer.alloc(count * stride), hi = Buffer.alloc(count * stride); for (let c = 0; c < stride; c++) { let p = 0; for (let i = 0; i < count; i++) { const v = get(i, c), d = (v - p) & 0xffff, z = ((d << 1) ^ (d & 0x8000 ? 0xffff : 0)) & 0xffff; lo[c * count + i] = z & 255; hi[c * count + i] = z >> 8; p = v; } } chunks.push(lo, hi); };
  const put8 = (a, count, stride) => { const o = Buffer.alloc(count * stride); for (let c = 0; c < stride; c++) { let p = 0; for (let i = 0; i < count; i++) { const v = a[i * stride + c]; o[c * count + i] = (v - p) & 255; p = v; } } chunks.push(o); };
  put16((i, c) => (c < 3 ? Math.round(frames[i][c] * 8192) : Math.round(frames[i][c] * 32767)) & 0xffff, frames.length, 3 + NB * 3);
  const all = { ...Object.fromEntries(names.map((n) => [n, unpack(readFileSync(cacheDir + n + '.json', 'utf8'))])), cape: cape() };
  for (const [name, o] of Object.entries(all)) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < o.n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], o.pos[i]); hi[i % 3] = Math.max(hi[i % 3], o.pos[i]); }
    const s = Math.max(...hi.map((v, i) => v - lo[i])) / 65535;
    meta.meshes[name] = { n: o.n, i: o.idx.length, l: o.low.length, o: lo.map((v) => +v.toFixed(5)), s };
    put16((i, c) => Math.round((o.pos[i * 3 + c] - lo[c]) / s), o.n, 3);
    const nn = new Uint8Array(o.n * 2); for (let i = 0; i < o.n; i++) { let [x, y, z] = o.nor.subarray(i * 3, i * 3 + 3); const l = Math.abs(x) + Math.abs(y) + Math.abs(z); x /= l; y /= l; if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; nn[i * 2] = Math.round((x * 0.5 + 0.5) * 255); nn[i * 2 + 1] = Math.round((y * 0.5 + 0.5) * 255); }
    put8(nn, o.n, 2); put8(o.col, o.n, 4); put8(o.mat, o.n, 2); put8(o.bi, o.n, 4); put8(o.bw, o.n, 4);
    put16((i) => o.idx[i], o.idx.length, 1); put16((i) => o.low[i], o.low.length, 1);
  }
  const head = Buffer.from(JSON.stringify(meta)), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  const raw = Buffer.concat([len, head, ...chunks]), z = deflateRawSync(raw, { level: 9 });
  mkdirSync(here('../public/realm/'), { recursive: true }); writeFileSync(here('../public/realm/cast.bin'), z);
  console.log('cast.bin', (z.length / 1024).toFixed(0) + ' KB (raw ' + (raw.length / 1024).toFixed(0) + ' KB)', clips.length + ' clips', frames.length + ' frames');
}
