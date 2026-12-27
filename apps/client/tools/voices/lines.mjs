// Writes down everything that has to be recorded: node tools/voices/lines.mjs
import { build } from 'esbuild'; import { mkdirSync, writeFileSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), out = process.env.VOICES ?? join(here, '../.cache/voices'); mkdirSync(out, { recursive: true });
const { outputFiles } = await build({ entryPoints: [join(here, 'script.ts')], bundle: true, format: 'esm', platform: 'node', target: 'es2022', write: false, loader: { '.json': 'json' } });
const { script } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`), jobs = script(), n = new Map(); for (const j of jobs) n.set(j.voice, (n.get(j.voice) ?? 0) + j.text.length);
writeFileSync(join(out, 'script.json'), JSON.stringify(jobs)); console.log(`${jobs.length} lines, ${n.size} voices, ${new Set(jobs.map((j) => j.pack)).size} packs, ${([...n.values()].reduce((a, b) => a + b, 0) / 900).toFixed(0)} min`);
