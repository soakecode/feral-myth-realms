import { RATE, onset } from './echo.js';
import { hall, sounds } from './synth.js';

/** Cooks the sounds away from the thread that draws. Asked with 0 to begin, with -1 to go easy, and with the rate of the loudspeakers for the room everything is heard in. */
const post = self as unknown as Worker; let easy = false;
type Takes = Float32Array<ArrayBuffer>[];
const hand = (name: string, list: Takes) => post.postMessage([name, list], list.map((d) => d.buffer));

// They take seconds to make and are the same every time: they are kept beside the island, under the name of this very build.
const TAG = 'sonidos ', KEY = `${TAG}${import.meta.url.split('/').pop()} `, DEV = !!import.meta.env?.DEV;
const open = (mode: IDBTransactionMode, use: (s: IDBObjectStore) => void, end: () => void) => {
  try { const r = indexedDB.open('fmr-realm', 1); r.onupgradeneeded = () => r.result.createObjectStore('world'); r.onerror = end; r.onsuccess = () => { try { const t = r.result.transaction('world', mode); t.oncomplete = t.onabort = () => { r.result.close(); end(); }; use(t.objectStore('world')); } catch { end(); } }; } catch { end(); }
};
/** Hands over those of an earlier visit, and says which. */
const recall = () => new Promise<Set<string>>((ok) => {
  const have = new Set<string>(); if (DEV) { ok(have); return; } setTimeout(() => ok(have), 3000);
  open('readonly', (s) => { const r = s.openCursor(IDBKeyRange.bound(KEY, `${KEY}\uffff`)); r.onsuccess = () => { const c = r.result; if (!c) return; const n = String(c.key).slice(KEY.length); have.add(n); hand(n, (c.value as Int16Array[]).map((a) => { const d = new Float32Array(a.length); for (let i = 0; i < d.length; i++) d[i] = a[i] / 32767; return d; })); c.continue(); }; }, () => ok(have));
});
const keep = (made: Map<string, Int16Array[]>) => { if (made.size && !DEV) open('readwrite', (s) => { for (const [n, l] of made) s.put(l, KEY + n); const r = s.getAllKeys(); r.onsuccess = () => { for (const k of r.result) if (typeof k === 'string' && k.startsWith(TAG) && !k.startsWith(KEY)) s.delete(k); }; }, () => undefined); };

self.onmessage = async (e: MessageEvent<number>) => {
  const m = e.data; if (m < 0) { easy = true; return; }
  if (m) { hand('sala', [onset(hall(m)[0], m)]); return; }
  // a pause after each one lets other messages in, and while somebody plays leaves the processor to the game most of the time
  const have = await recall(), made = new Map<string, Int16Array[]>(), all = sounds(RATE, have), next = () => {
    const t = performance.now(), r = all.next(); if (r.done) { keep(made); return; } const [name, list] = r.value; if (name !== 'bed') made.set(name, list.map((d) => Int16Array.from(d, (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767)))); hand(name, list); setTimeout(next, easy ? (performance.now() - t) * 2 : 0);
  }; next();
};
