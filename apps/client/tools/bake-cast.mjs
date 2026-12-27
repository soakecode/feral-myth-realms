// Bakes bodies, weapons, beasts and animation clips into public/realm/cast.bin, and what they look like up close
// into public/realm/skin*.webp (needs Python with Pillow and numpy)
//   node tools/bake-cast.mjs [only,these,models]
// People come from `people/people.py`, which leaves them in .cache/people; the rest is sculpted here.
import { deflateRawSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as T from 'three';
import { bake, fbm, noise, smooth } from './sdf.mjs';
import { dress } from './atlas.mjs';
import { finish } from './people/finish.mjs';
import * as things from './cast.mjs';
import { BEAST, RIGS, deer, horse, wolf } from './beasts.mjs';

const cast = { ...things, horse, wolf, deer };

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
/** What hangs, and so lies on whatever is under it. */ const HANGS = [things.MAT.cloth, things.MAT.mail];
const HUMAN = ['hips', 'spine', 'chest', 'head', 'upperarmL', 'lowerarmL', 'handL', 'slotL', 'upperarmR', 'lowerarmR', 'handR', 'slotR', 'upperlegL', 'lowerlegL', 'footL', 'toesL', 'upperlegR', 'lowerlegR', 'footR', 'toesR', 'cape0', 'cape1', 'cape2'];
const PARENT = [-1, 0, 1, 2, 2, 4, 5, 6, 2, 8, 9, 10, 0, 12, 13, 14, 0, 16, 17, 18, 2, 20, 21];
const JOINT = { hips: [0, 0.93, 0], spine: [0, 1.05, 0], chest: [0, 1.22, 0], head: [0, 1.56, 0], upperarm: [0.185, 1.47, -0.01], lowerarm: [0.465, 1.47, -0.01], hand: [0.735, 1.47, 0], slot: [0.8, 1.434, 0], upperleg: [0.095, 0.94, 0], lowerleg: [0.1, 0.5, 0.01], foot: [0.1, 0.095, -0.02], toes: [0.105, 0.03, 0.115], cape0: [0, 1.5, -0.13], cape1: [0, 1.14, -0.17], cape2: [0, 0.78, -0.2] };
const joint = (b) => { const s = b.endsWith('R') ? -1 : 1, j = JOINT[b] ?? JOINT[b.slice(0, -1)]; return [j[0] * s, j[1], j[2]]; };

/** Pictures come in squares of this size; whatever is small takes a quarter of one. */
const SHEET = 768, HALF = SHEET / 2;
const head = { min: [-0.24, 1.42, -0.24], max: [0.24, 2.14, 0.28], cell: 0.0044, size: HALF, tris: 2600, mid: 1100, lod: 330 }, tool = { size: HALF };
/** Triangles of each person up close, across a yard and far away. */
const PEOPLE = { guardian: [10500, 3600, 1900], berserker: [10500, 3600, 1900], arcanist: [9500, 3400, 1800], soldier: [7800, 2900, 1700], tunic: [7600, 2900, 1700], dress: [7600, 2900, 1700], smith: [7600, 2900, 1700], coat: [7600, 2900, 1700], robe: [7600, 2900, 1700], /* what the hero sees of itself: only ever drawn up close, and only one of them at a time */ guardianArm: [13000, 3000, 900], berserkerArm: [11000, 3000, 900], arcanistArm: [11000, 3000, 900] };
const RECIPES = {
  colossus: { size: SHEET, cell: 0.0068, min: [-1, -0.03, -0.42], max: [1, 1.86, 0.42], tris: 7500, mid: 3600, lod: 1500 },
  wolfHelm: head, bearHood: { ...head, tris: 3200 }, wizardHat: head, kettleHat: { ...head, cell: 0.0036, tris: 3800, ride: 'soldier' }, skullMask: { ...head, tris: 3400, ride: 'soldier' }, ironCrown: head, sack: { ...head, tris: 1500, mid: 700, lod: 220 },
  sword: { ...tool, span: 0.24, mid: 420, min: [-0.915, 1.405, -0.16], max: [-0.685, 1.463, 0.985], cell: 0.0024, tris: 2400, lod: 80 }, axe: { ...tool, span: 0.24, mid: 460, min: [-0.975, 1.4, -0.3], max: [-0.735, 1.468, 0.54], cell: 0.0024, tris: 2800, lod: 110 }, axeL: { ...tool, span: 0.24, mid: 460, min: [0.735, 1.4, -0.3], max: [0.975, 1.468, 0.54], cell: 0.0024, tris: 2800, lod: 110 },
  maul: { ...tool, span: 0.3, mid: 380, min: [-0.96, 1.35, -0.5], max: [-0.64, 1.52, 1.12], cell: 0.0046, tris: 1500, lod: 120 }, spear: { ...tool, span: 0.3, mid: 220, min: [-0.86, 1.38, -0.84], max: [-0.74, 1.49, 1.45], cell: 0.0048, tris: 700, lod: 60 }, staff: { ...tool, span: 0.26, mid: 520, min: [-0.88, 1.354, -0.885], max: [-0.72, 1.514, 1.05], cell: 0.0032, tris: 3200, lod: 130 },
  bow: { ...tool, span: 0.3, mid: 320, min: [0.6, 1.39, -0.8], max: [0.86, 1.48, 0.8], cell: 0.004, tris: 1000, lod: 120 }, shield: { size: SHEET, mid: 900, min: [0.235, 1.39, -0.405], max: [1.085, 1.64, 0.445], cell: 0.0045, tris: 4600, lod: 240 },
  horse: { size: SHEET, mid: 4200, min: [-0.42, -0.02, -1.02], max: [0.42, 2.24, 1.55], cell: 0.0082, tris: 12500, lod: 1500, beast: true, fine: (x, y, z) => (z > 0.98 && y > 1.6 ? 1.7 : 1) }, wolf: { size: SHEET, mid: 2300, min: [-0.17, -0.015, -0.72], max: [0.17, 1.06, 0.84], cell: 0.0052, tris: 6400, lod: 750, beast: true, fine: (x, y, z) => (z > 0.52 && y > 0.78 ? 1.8 : 1) }, deer: { size: SHEET, mid: 2300, min: [-0.21, -0.015, -0.66], max: [0.21, 1.64, 0.96], cell: 0.0056, tris: 6400, lod: 750, beast: true, fine: (x, y, z) => (z > 0.6 && y > 1.25 ? 1.8 : 1) },
  arrow: { min: [-0.035, -0.035, -0.4], max: [0.035, 0.035, 0.44], cell: 0.0034, tris: 160, lod: 40, plain: true },
};

function cape() { // a cloth hung from the shoulders, three simulated bones long
  const W = 24, H = 30, B = HUMAN.indexOf('cape0'), pos = [], uv = [], quat = [], bi = [], bw = [], size = HALF, relief = new Uint8Array(size * size * 4), color = new Uint8Array(size * size * 4);
  const fold = (u, v) => (0.004 + v * 0.026) * (Math.sin(u * 19 + 0.8 + 0.9 * noise(u * 4, v * 2.2, 3)) + 0.42 * Math.sin(u * 37 + v * 2.4 + 2) * (0.6 + 0.4 * noise(u * 5, v * 3, 8))), wrinkle = (u, v) => 0.0024 * (1 - Math.abs(noise(u * 9 + v * 3, v * 26 - u * 7, 5))) ** 2 * smooth(0.0, 0.2, v);
  const at = (u, v, fine) => { const half = 0.19 + v * 0.2, wrap = Math.pow(Math.min(1.1, Math.abs(u) * 2), 2.2) * (1 - v * 0.75) * 0.09; return [u * 2 * half, 1.53 - v * 1.12 - wrap * 0.35 + v ** 12 * 0.016 * Math.sin(u * 61), -0.135 - v * 0.09 + fold(u, v) + wrap - (fine ? wrinkle(u, v) : 0)]; };
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const u = i / W - 0.5, v = j / H, y = v * 3, k = Math.min(2, Math.floor(y)), f = y - k, top = Math.max(0, 1 - v * 7), n = f < 0.5 ? k - 1 : k + 1, side = n < 0 || n > 2 ? 0 : Math.abs(f - 0.5), w = [Math.round(255 * top), 0, 0, 0];
    pos.push(...at(u, v)); uv.push(0.02 + (u + 0.5) * 0.96, 0.02 + v * 0.96); quat.push(127, 0, 0, 0); w[1] = Math.round(255 * (1 - top) * (1 - side)); w[2] = 255 - w[0] - w[1]; bi.push(2, B + k, B + Math.max(0, Math.min(2, n)), 0); bw.push(...w);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = Math.max(-0.5, Math.min(0.5, ((x + 0.5) / size - 0.02) / 0.96 - 0.5)), v = Math.max(0, Math.min(1, ((y + 0.5) / size - 0.02) / 0.96)), e = 0.002, A = at(u - e, v, 1), C = at(u + e, v, 1), E = at(u, v - e, 1), G = at(u, v + e, 1), p = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], q = [G[0] - E[0], G[1] - E[1], G[2] - E[2]];
    let n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; const l = Math.hypot(...n); n = n.map((c) => c / l); const o = (y * size + x) * 4, F0 = fold(u, v) / (0.004 + v * 0.026), ao = 0.62 + 0.38 * smooth(1.2, -0.9, F0), hem = Math.min(1 - v, (0.5 - Math.abs(u)) * 0.6), line = Math.abs(hem - 0.022) < 0.0028 || Math.abs(hem - 0.034) < 0.0018, mud = smooth(0.72, 1, v + 0.12 * fbm(u * 14, v * 14, 2)), wear = 1 + 0.12 * fbm(u * 9, v * 12, 4) + 0.06 * noise(u * 60, v * 60, 1);
    relief.set([Math.round((n[0] * 0.5 + 0.5) * 255), Math.round((-n[1] * 0.5 + 0.5) * 255), Math.round(ao * 255), Math.round((0.9 + 0.05 * noise(u * 40, v * 40, 7)) * 255)], o); const base = line ? [0.62, 0.5, 0.28] : [0.62, 0.62, 0.62], c = base.map((k, i) => (k * wear) * (1 - mud * 0.45) + [0.115, 0.083, 0.052][i] * mud * 0.45); color.set([...c.map((k) => Math.round(Math.sqrt(Math.min(1, k)) * 255)), Math.round((line ? 0.65 : 1 - 0.12 * mud) * 255)], o);
  }
  const grid = (s) => { const out = []; for (let j = 0; j < H; j += s) for (let i = 0; i < W; i += s) { const k = (x, y) => y * (W + 1) + x; out.push(k(i, j), k(i + s, j), k(i, j + s), k(i + s, j), k(i + s, j + s), k(i, j + s)); } return new Uint32Array(out); };
  return { n: pos.length / 3, idx: grid(1), mid: grid(2), low: grid(6), pos: new Float32Array(pos), quat: new Int8Array(quat), uv: new Float32Array(uv), mat: new Uint8Array(pos.length / 3), bi: new Uint8Array(bi), bw: new Uint8Array(bw), size, relief, color };
}

if (!isMainThread) {
  parentPort.on('message', async (name) => {
    const r = RECIPES[name], t = Date.now(), model = name === 'axeL' ? cast.axe(1) : cast[name]();
    const o = await (r.size ? dress : bake)(model, r, r.beast ? BEAST : r.plain ? ['root'] : HUMAN);
    parentPort.postMessage({ name, o, ms: Date.now() - t });
  });
} else {
  const cacheDir = here('./.cache/'), dressed = (n) => cacheDir + 'people/' + n + '.json'; mkdirSync(cacheDir, { recursive: true });
  const only = process.argv[2]?.split(','), names = Object.keys(RECIPES), todo = names.filter((n) => ((only ? only.includes(n) : true) || !existsSync(cacheDir + n + '.json'))); for (const n in PEOPLE) if (!existsSync(dressed(n))) throw new Error(`No ${dressed(n)}: paint it first with tools/people/people.py`);
  const pack = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, ArrayBuffer.isView(v) ? { t: v.constructor.name, b: Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64') } : v])));
  const unpack = (s) => Object.fromEntries(Object.entries(JSON.parse(s)).map(([k, v]) => { if (!v?.t) return [k, v]; const b = Buffer.from(v.b, 'base64'); return [k, new globalThis[v.t](b.buffer.slice(b.byteOffset, b.byteOffset + b.length))]; }));
  await new Promise((done) => {
    let left = todo.length; if (!left) return done();
    const nW = Math.min(3, cpus().length - 1, left);
    for (let i = 0; i < nW; i++) {
      const w = new Worker(fileURLToPath(import.meta.url)); const next = () => (todo.length ? w.postMessage(todo.shift()) : w.terminate());
      w.on('error', (e) => { console.error(e); process.exit(1); });
      w.on('message', ({ name, o, ms }) => { writeFileSync(cacheDir + name + '.json', pack(o)); console.log(name.padEnd(11), o.info ?? `${o.n} verts, ${o.idx.length / 3}/${o.low.length / 3} tris`, ms + 'ms'); if (!--left) done(); next(); });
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
  const CLIPS = ['Idle', '2H_Melee_Idle', 'Unarmed_Idle', 'Running_B', 'Running_Strafe_Left', 'Running_Strafe_Right', 'Jump_Idle', 'Dodge_Forward', 'Dodge_Backward', 'Dodge_Left', 'Dodge_Right', '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Stab', '2H_Melee_Attack_Chop', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Spin', '2H_Melee_Attack_Spinning', '2H_Melee_Attack_Stab', 'Dualwield_Melee_Attack_Chop', 'Dualwield_Melee_Attack_Slice', 'Dualwield_Melee_Attack_Stab', 'Blocking', 'Block_Hit', 'Block_Attack', 'Hit_A', 'Hit_B', 'Death_A', 'Death_B', 'Spellcast_Shoot', 'Spellcast_Raise', '2H_Ranged_Aiming', '2H_Ranged_Shoot', 'Throw', 'Cheer', 'Interact', 'Sit_Floor_Idle', 'Unarmed_Melee_Attack_Kick'];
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

  // ---- people caught on camera (CMU motion capture), fitted to this skeleton by people/moves.py
  const caught = cacheDir + 'moves.json'; if (!existsSync(caught)) throw new Error('No tools/.cache/moves.json: nobody would know how to stand or talk. Make it first with tools/people/moves.py');
  else for (const [name, m] of Object.entries(JSON.parse(readFileSync(caught, 'utf8')))) {
    clips.push({ name, dur: m.dur, n: m.n, loop: m.loop });
    m.hip.forEach((h, f) => { const G = m.turn[f].map(Q), fr = [...h]; for (let b = 0; b < NB; b++) { const a = PARENT[b], q = (a < 0 ? G[b].clone() : restWorld[a].clone().invert().multiply(G[a].clone().invert()).multiply(G[b])).multiply(restWorld[b]).normalize(); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); fr.push(q.x, q.y, q.z); } frames.push(fr); });
  }

  // ---- container ---------------------------------------------------------------
  const chunks = [], meta = { human: { bones: HUMAN, parent: PARENT, rest: restLocal.map((q) => q.toArray().map((v) => +v.toFixed(6))), offset: offset.map((v) => v.toArray().map((x) => +x.toFixed(5))), animated: NB }, beast: BEAST, rigs: RIGS, hand: Object.fromEntries(['guardian', 'berserker', 'arcanist'].map((n) => [n, JSON.parse(readFileSync(dressed(n + 'Arm'), 'utf8')).joints])), clips, frames: frames.length, meshes: {} };
  /** 16-bit delta stream split into low and high bytes: deflates far better. */
  const put16 = (get, count, stride) => { const lo = Buffer.alloc(count * stride), hi = Buffer.alloc(count * stride); for (let c = 0; c < stride; c++) { let p = 0; for (let i = 0; i < count; i++) { const v = get(i, c), d = (v - p) & 0xffff, z = ((d << 1) ^ (d & 0x8000 ? 0xffff : 0)) & 0xffff; lo[c * count + i] = z & 255; hi[c * count + i] = z >> 8; p = v; } } chunks.push(lo, hi); };
  const put8 = (a, count, stride) => { const o = Buffer.alloc(count * stride); for (let c = 0; c < stride; c++) { let p = 0; for (let i = 0; i < count; i++) { const v = a[i * stride + c]; o[c * count + i] = (v - p) & 255; p = v; } } chunks.push(o); };
  put16((i, c) => (c < 3 ? Math.round(frames[i][c] * 8192) : Math.round(frames[i][c] * 32767)) & 0xffff, frames.length, 3 + NB * 3);
  const all = { ...Object.fromEntries(names.map((n) => [n, unpack(readFileSync(cacheDir + n + '.json', 'utf8'))])), cape: cape() };
  for (const [n, [tris, mid, lod]] of Object.entries(PEOPLE)) { all[n] = await finish(JSON.parse(readFileSync(dressed(n), 'utf8')), { size: SHEET, tris, mid, lod }); console.log(n.padEnd(11), all[n].info); }
  // what hangs from a helmet over the shoulders goes with the clothes under it: at most three bones a point
  for (const [n, r] of Object.entries(RECIPES)) if (r.ride && all[r.ride]) {
    const o = all[n], u = all[r.ride], under = []; for (let i = 0; i < u.n; i++) if (u.pos[i * 3 + 1] > 1.34 && Math.abs(u.pos[i * 3]) < 0.32) under.push(i); let moved = 0;
    for (let i = 0; i < o.n; i++) {
      const x = o.pos[i * 3], y = o.pos[i * 3 + 1], z = o.pos[i * 3 + 2], k = smooth(1.645, 1.56, y); if (k <= 0 || !HANGS.includes(o.mat[i]) || Math.hypot(x, z + 0.01) < 0.094) continue; moved++;
      let near = [], far = 0.0025; while (near.length < 10) { near = []; for (const j of under) { const d = (u.pos[j * 3] - x) ** 2 + (u.pos[j * 3 + 1] - y) ** 2 + (u.pos[j * 3 + 2] - z) ** 2; if (d < far) near.push([d, j]); } far *= 3; } near = near.sort((a, b) => a[0] - b[0]).slice(0, 10); const w = new Map([[3, 1 - k]]), sum10 = near.reduce((s, [d]) => s + 1 / (d + 2e-4), 0);
      for (const [d, j] of near) for (let c = 0; c < 4; c++) { const v = u.bw[j * 4 + c]; if (v) w.set(u.bi[j * 4 + c], (w.get(u.bi[j * 4 + c]) ?? 0) + (k * v) / 255 / (d + 2e-4) / sum10); }
      const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 3), sum = top.reduce((s, [, v]) => s + v, 0), W = top.map(([, v]) => Math.round((v / sum) * 255)); W[0] += 255 - W.reduce((s, v) => s + v, 0); for (let c = 0; c < 4; c++) { o.bi[i * 4 + c] = top[c]?.[0] ?? 0; o.bw[i * 4 + c] = W[c] ?? 0; }
    }
    console.log(n.padEnd(11), moved + ' of ' + o.n + ' vertices ride on the shoulders of ' + r.ride);
  }
  // a sheet for each big picture, four small ones to a sheet
  const sheets = [], small = [], own = Object.keys(PEOPLE).filter((n) => n.endsWith('Arm')); for (const [name, o] of Object.entries(all)) if (o.size && !own.includes(name)) { const q = o.size === SHEET ? { sheet: sheets.push([]) - 1, x: 0, y: 0 } : null; if (q) { o.at = q; sheets[q.sheet].push(name); } else small.push(name); }
  small.forEach((name, i) => { if (i % 4 === 0) sheets.push([]); all[name].at = { sheet: sheets.length - 1, x: (i % 2) * HALF, y: ((i >> 1) % 2) * HALF }; sheets[sheets.length - 1].push(name); });
  for (const name of own) all[name].at = { sheet: sheets.length + own.indexOf(name), x: 0, y: 0 };
  const total = sheets.length + own.length, C = Buffer.alloc(total * SHEET * SHEET * 4), R = Buffer.alloc(total * SHEET * SHEET * 4, 128); for (const o of Object.values(all)) if (o.at) for (let y = 0; y < o.size; y++) { const to = ((o.at.sheet * SHEET + o.at.y + y) * SHEET + o.at.x) * 4, from = y * o.size * 4; Buffer.from(o.color.buffer, o.color.byteOffset + from, o.size * 4).copy(C, to); Buffer.from(o.relief.buffer, o.relief.byteOffset + from, o.size * 4).copy(R, to); }
  writeFileSync(cacheDir + 'sheets.raw', Buffer.concat([C, R])); const py = spawnSync('python', [here('./pack-skins.py'), cacheDir + 'sheets.raw', String(sheets.length), String(SHEET), here('../public/realm/'), ...own], { stdio: 'inherit' }); if (py.status) process.exit(1); meta.sheets = sheets.length;
  const box = (pos, n) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); } return [lo, Math.max(...hi.map((v, i) => v - lo[i])) / 65535]; };
  /** Thinning a piece out leaves a sliver facing inwards here and there: turn it round. */
  const outward = (o, ix) => {
    const N = (i) => { const [x, y, z, w] = o.quat.subarray(i * 4, i * 4 + 4), l = x * x + y * y + z * z + w * w || 1; return [(2 * (x * z + y * w)) / l, (2 * (y * z - x * w)) / l, 1 - (2 * (x * x + y * y)) / l]; }, P = (i, c) => o.pos[i * 3 + c]; let turned = 0;
    for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = ix.subarray(t, t + 3), u = [0, 1, 2].map((k) => P(b, k) - P(a, k)), v = [0, 1, 2].map((k) => P(c, k) - P(a, k)), g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], n = [N(a), N(b), N(c)]; if (g.reduce((s, q, k) => s + q * (n[0][k] + n[1][k] + n[2][k]), 0) < 0) { ix[t + 1] = c; ix[t + 2] = b; turned++; } }
    return turned;
  };
  for (const [name, o] of Object.entries(all)) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < o.n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], o.pos[i]); hi[i % 3] = Math.max(hi[i % 3], o.pos[i]); }
    const s = Math.max(...hi.map((v, i) => v - lo[i])) / 65535;
    meta.meshes[name] = { n: o.n, i: o.idx.length, l: o.low.length, o: lo.map((v) => +v.toFixed(5)), s, ...(o.at ? { d: o.mid.length, k: Math.min(o.at.sheet, sheets.length) } : {}), ...(own.includes(name) ? { v: 1 } : {}), ...(o.m ? { p: 1 } : {}) };
    put16((i, c) => Math.round((o.pos[i * 3 + c] - lo[c]) / s), o.n, 3);
    if (o.at) {
      outward(o, o.mid); outward(o, o.low); put8(o.quat, o.n, 4); put16((i, c) => Math.round(((o.uv[i * 2 + c] * o.size + (c ? o.at.y : o.at.x)) / SHEET) * 65535), o.n, 2); put8(o.mat, o.n, 1); put8(o.bi, o.n, 4); put8(o.bw, o.n, 4); put16((i) => o.idx[i], o.idx.length, 1); put16((i) => o.mid[i], o.mid.length, 1); put16((i) => o.low[i], o.low.length, 1);
      if (o.m) { // somebody dressed: how fine the pictures are, the closed hands, and the same clothes on other bodies
        put8(o.m, o.n, 1); if (o.fist) { const f = o.fist.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6); meta.meshes[name].f = +f.toFixed(5); put8(Int8Array.from(o.fist, (v) => Math.round((v / f) * 127)), o.n, 3); put8(o.fq, o.n, 4); }
        meta.meshes[name].a = Object.entries(o.alts).map(([k, v]) => { const [l, t] = box(v.pos, o.n); put16((i, c) => Math.round((v.pos[i * 3 + c] - l[c]) / t), o.n, 3); put8(v.quat, o.n, 4); return [k, l.map((q) => +q.toFixed(5)), t]; });
      }
      continue;
    }
    const nn = new Uint8Array(o.n * 2); for (let i = 0; i < o.n; i++) { let [x, y, z] = o.nor.subarray(i * 3, i * 3 + 3); const l = Math.abs(x) + Math.abs(y) + Math.abs(z); x /= l; y /= l; if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; nn[i * 2] = Math.round((x * 0.5 + 0.5) * 255); nn[i * 2 + 1] = Math.round((y * 0.5 + 0.5) * 255); }
    put8(nn, o.n, 2); put8(o.col, o.n, 4); put8(o.mat, o.n, 2); put8(o.bi, o.n, 4); put8(o.bw, o.n, 4);
    put16((i) => o.idx[i], o.idx.length, 1); put16((i) => o.low[i], o.low.length, 1);
  }
  const head = Buffer.from(JSON.stringify(meta)), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  const raw = Buffer.concat([len, head, ...chunks]), z = deflateRawSync(raw, { level: 9 });
  mkdirSync(here('../public/realm/'), { recursive: true }); writeFileSync(here('../public/realm/cast.bin'), z);
  console.log('cast.bin', (z.length / 1024).toFixed(0) + ' KB (raw ' + (raw.length / 1024).toFixed(0) + ' KB)', clips.length + ' clips', frames.length + ' frames');
}
