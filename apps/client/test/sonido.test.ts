import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sounds } from '../src/realm/game/synth';

const root = join(__dirname, '../src/realm'), code = ['game', 'gfx', 'ui', '.'].flatMap((d) => readdirSync(join(root, d)).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(join(root, d, f), 'utf8'))).join('\n');
const cooked = new Map(sounds(44100));

describe('los sonidos', () => {
  it('todos suenan y ninguno se rompe', () => { for (const [name, list] of cooked) for (const d of list) { let peak = 0; for (const x of d) { if (!Number.isFinite(x)) throw new Error(name); peak = Math.max(peak, Math.abs(x)); } expect(peak, name).toBeGreaterThan(0.05); if (name !== 'bed') expect(peak, name).toBeLessThanOrEqual(1); } });
  it('el juego solo pide sonidos que existen', () => { const asked = new Set([...code.matchAll(/audio\.(?:play|at)\('([\w]+)'/g)].map((m) => m[1])); expect(asked.size).toBeGreaterThan(25); expect([...asked].filter((n) => !cooked.has(n))).toEqual([]); });
});
