// The four PlayStation buttons as a tiny font, so that they look the same on every device.
//   node tools/glyphs.mjs   → src/realm/ui/pad.css
import { writeFileSync } from 'node:fs'; import { join } from 'node:path';

const EM = 1000, ASC = 900, DESC = -300, WIDE = 800, C = [400, 325], LINE = 96;
const on = (x, y) => [Math.round(x), Math.round(y), 1], off = (x, y) => [Math.round(x), Math.round(y), 0];
const poly = (...p) => p.map(([x, y]) => on(x, y));
/** Eight quadratic pieces are a circle to the eye. `way` is the winding: a hole goes the other way round. */
const ring = (r, way) => Array.from({ length: 16 }, (_, i) => { const a = (way * i * Math.PI) / 8, k = i % 2 ? r / Math.cos(Math.PI / 8) : r; return (i % 2 ? off : on)(C[0] + Math.sin(a) * k, C[1] + Math.cos(a) * k); });
const box = (h, way) => { const p = [[-h, -h], [-h, h], [h, h], [h, -h]].map(([x, y]) => [C[0] + x, C[1] + y]); return poly(...(way > 0 ? p : p.reverse())); };
/** Equal sides, by the distance from the middle to each of them. */
const tri = (d, way) => { const p = [0, 1, 2].map((i) => { const a = (way * i * 2 * Math.PI) / 3; return [C[0] + Math.sin(a) * d * 2, C[1] - 62 + Math.cos(a) * d * 2]; }); return poly(...p); };
const cross = () => { const l = 440, w = LINE / 2, q = Math.SQRT1_2; return poly(...[[-w, w], [-w, l], [w, l], [w, w], [l, w], [l, -w], [w, -w], [w, -l], [-w, -l], [-w, -w], [-l, -w], [-l, w]].map(([x, y]) => [C[0] + (x + y) * q, C[1] + (y - x) * q])); };
const GLYPHS = [[0x25a1, [box(318, 1), box(318 - LINE, -1)]], [0x25b3, [tri(222, 1), tri(222 - LINE, -1)]], [0x25cb, [ring(362, 1), ring(362 - LINE, -1)]], [0x2715, [cross()]]];

const bytes = (...f) => { const b = Buffer.alloc(f.reduce((n, [s]) => n + s, 0)); let o = 0; for (const [s, v] of f) { if (s === 8) b.writeBigInt64BE(BigInt(v), o); else if (v < 0) b.writeIntBE(v, o, s); else b.writeUIntBE(v, o, s); o += s; } return b; };
const u16 = (...v) => bytes(...v.map((x) => [2, x])), pad4 = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
const span = (cs) => { const p = cs.flat(), x = p.map((q) => q[0]), y = p.map((q) => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
const outline = (cs) => { let n = -1, px = 0, py = 0; const p = cs.flat(), xs = [], ys = []; for (const [x, y] of p) { xs.push(x - px); ys.push(y - py); px = x; py = y; } return pad4(Buffer.concat([u16(cs.length, ...span(cs)), u16(...cs.map((c) => (n += c.length)), 0), Buffer.from(p.map((q) => q[2])), u16(...xs), u16(...ys)])); };

const shapes = GLYPHS.map(([, c]) => outline(c)), n = GLYPHS.length + 1, spans = GLYPHS.map(([, c]) => span(c)), all = [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...spans.map((s) => s[i])));
const loca = [0, 0]; for (const s of shapes) loca.push(loca.at(-1) + s.length);
const codes = [...GLYPHS.map(([c]) => c), 0xffff], seg = codes.length, fit = 2 ** Math.floor(Math.log2(seg));
const map = u16(4, 16 + seg * 8, 0, seg * 2, fit * 2, Math.log2(fit), (seg - fit) * 2, ...codes, 0, ...codes, ...codes.map((c, i) => (i === seg - 1 ? 1 : (i + 1 - c) & 0xffff)), ...codes.map(() => 0));
const words = [[1, 'Mando'], [2, 'Regular'], [3, 'Mando 1'], [4, 'Mando'], [5, 'Version 1.000'], [6, 'Mando-Regular']].map(([id, t]) => [id, Buffer.from(t, 'utf16le').swap16()]); let at = 0;
const T = {
  'OS/2': Buffer.concat([u16(4, WIDE, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0), Buffer.alloc(10), bytes([4, 0], [4, 2], [4, 0], [4, 0]), Buffer.from('FMR '), u16(0x40, 0x25a1, 0x2715, ASC, DESC, 0, ASC, -DESC), bytes([4, 1], [4, 0]), u16(480, 650, 0, 32, 1)]),
  cmap: Buffer.concat([u16(0, 1, 3, 1), bytes([4, 12]), map]), glyf: Buffer.concat(shapes),
  head: bytes([4, 0x10000], [4, 0x10000], [4, 0], [4, 0x5f0f3cf5], [2, 3], [2, EM], [8, 0], [8, 0], ...all.map((v) => [2, v]), [2, 0], [2, 8], [2, 2], [2, 1], [2, 0]),
  hhea: Buffer.concat([bytes([4, 0x10000]), u16(ASC, DESC, 0, WIDE, all[0], WIDE - all[2], all[2], 1, 0, 0, 0, 0, 0, 0, 0, n)]),
  hmtx: u16(WIDE, 0, ...spans.flatMap((s) => [WIDE, s[0]])), loca: bytes(...loca.map((v) => [4, v])),
  maxp: Buffer.concat([bytes([4, 0x10000]), u16(n, Math.max(...GLYPHS.map(([, c]) => c.flat().length)), 2, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)]),
  name: Buffer.concat([u16(0, words.length, 6 + words.length * 12), ...words.map(([id, b]) => { const r = u16(3, 1, 0x409, id, b.length, at); at += b.length; return r; }), ...words.map(([, b]) => b)]),
  post: bytes([4, 0x30000], [4, 0], [2, -100], [2, 50], [4, 0], [4, 0], [4, 0], [4, 0], [4, 0]),
};
const sum = (b) => { const p = pad4(b); let s = 0; for (let i = 0; i < p.length; i += 4) s = (s + p.readUInt32BE(i)) >>> 0; return s; };
const names = Object.keys(T), k = names.length, near = 2 ** Math.floor(Math.log2(k)); let o = 12 + k * 16; const dir = [];
for (const t of names) { dir.push(Buffer.from(t), bytes([4, sum(T[t])], [4, o], [4, T[t].length])); o += pad4(T[t]).length; }
const start = 12 + k * 16 + names.slice(0, names.indexOf('head')).reduce((s, t) => s + pad4(T[t]).length, 0), font = Buffer.concat([bytes([4, 0x10000]), u16(k, near * 16, Math.log2(near), (k - near) * 16), ...dir, ...names.map((t) => pad4(T[t]))]);
font.writeUInt32BE((0xb1b0afba - sum(font)) >>> 0, start + 8);

writeFileSync(join(import.meta.dirname, '../src/realm/ui/pad.css'), `/* Drawn by tools/glyphs.mjs */\n@font-face{font-family:Mando;font-weight:100 900;font-display:block;src:url(data:font/ttf;base64,${font.toString('base64')}) format('truetype');unicode-range:U+25A1,U+25B3,U+25CB,U+2715}\n`);
console.log('pad.css', font.length, 'bytes');
