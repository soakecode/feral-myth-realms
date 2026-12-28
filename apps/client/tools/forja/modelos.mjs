// Hands the shapes of the game to the photographer of icons: weapons and defences, as the game itself builds them.
//   node tools/forja/modelos.mjs <folder>
import { writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { createServer } from 'vite';
const out = process.argv[2], root = join(import.meta.dirname, '../..'), v = await createServer({ root, configFile: false, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const put = (name, o) => writeFileSync(join(out, `${name}.json`), JSON.stringify(o)), R = (a) => Array.from(a, (x) => Math.round(x * 1e5) / 1e5);
const F = await v.ssrLoadModule('/src/realm/gfx/foci.ts');
for (const id of Object.keys(F.SHAPES)) { const k = new F.Kit(); F.SHAPES[id].build(k); const run = k.bake(); let r; do r = run.next(); while (!r.done); const g = r.value, P = g.getAttribute('position').array, C = g.getAttribute('aC').array, S = g.getAttribute('aS').array, t = P.length / 9, keep = []; for (let i = 0; i < t; i++) if (S[i * 12 + 2] !== F.PART.flash) keep.push(i); put(id, { pos: R(keep.flatMap((i) => Array.from(P.slice(i * 9, i * 9 + 9)))), col: keep.map((i) => [C[i * 12] / 255, C[i * 12 + 1] / 255, C[i * 12 + 2] / 255, C[i * 12 + 3] / 60, S[i * 12] / 255, S[i * 12 + 1] / 255].map((x) => Math.round(x * 1000) / 1000)) }); }
const W = await v.ssrLoadModule('/src/realm/game/works.ts');
for (const id of Object.keys(W.PIECES)) { const b = W.whole(id), n = b.p.length; put(id, { pos: R(b.p.a.slice(0, n)), idx: Array.from(b.i.a.slice(0, b.i.length)), layer: Array.from(b.l.a.slice(0, b.l.length)), tint: R(b.c.a.slice(0, b.c.length)) }); }
await v.close();
