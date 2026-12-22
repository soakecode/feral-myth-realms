import { generate } from './gen.js';
import type { WorldData } from './layout.js';
import { makeDetail, makeNoise } from './patterns.js';

/** Bump whenever the generator changes: older islands are then discarded. */
const KEY = 'isla-4';
const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);
type Kept = { world: WorldData; detail: Uint8Array; noise: Uint8Array };
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('fmr-realm', 1); r.onupgradeneeded = () => r.result.createObjectStore('world'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const send = (k: Kept) => { const w = k.world; post({ detail: k.detail, noise: k.noise, world: w }, [k.detail.buffer, k.noise.buffer, w.height.buffer, w.normal.buffer, w.splat.buffer, w.trees.buffer, w.rocks.buffer] as ArrayBuffer[]); };

async function run() {
  const kept = await db().then((d) => new Promise<Kept | undefined>((ok) => { const r = d.transaction('world').objectStore('world').get(KEY); r.onsuccess = () => ok(r.result as Kept | undefined); r.onerror = () => ok(undefined); })).catch(() => undefined);
  if (kept) { send(kept); post({ stored: true }); return; }
  const detail = makeDetail(), noise = makeNoise(), world = generate((p) => post({ progress: p })), all = { world, detail, noise };
  // put() clones the arrays at once, so they can be handed over while the copy is still being written
  let written: Promise<void> = Promise.resolve();
  await db().then((d) => { const t = d.transaction('world', 'readwrite'), s = t.objectStore('world'); written = new Promise((ok) => { t.oncomplete = t.onabort = t.onerror = () => ok(); }); s.clear(); s.put(all, KEY); }).catch(() => undefined);
  send(all); await written; post({ stored: true });
}
void run();
