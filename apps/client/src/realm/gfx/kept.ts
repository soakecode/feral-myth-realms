import * as T from 'three';
import type { Part } from './cast.js';

/** What has been sculpted on one visit is kept for the next, beside the island and under the name of this very build: another build sculpts its own. */
const TAG = 'tallas ', KEY = `${TAG}${import.meta.url.split('/').pop()} `, DEV = !!import.meta.env?.DEV;
const SETS: Array<[name: string, size: number, share: boolean]> = [['position', 3, false], ['aN', 2, true], ['aCol', 4, true], ['aMat', 2, true], ['aB', 4, true], ['aW', 4, true]];
export interface Raw { sets: T.TypedArray[]; full: Uint16Array; low: Uint16Array }

const open = (mode: IDBTransactionMode, use: (s: IDBObjectStore) => void, no: () => void) => {
  try { const r = indexedDB.open('fmr-realm', 1); r.onupgradeneeded = () => r.result.createObjectStore('world'); r.onerror = no; r.onsuccess = () => { try { const t = r.result.transaction('world', mode); t.oncomplete = t.onabort = () => r.result.close(); use(t.objectStore('world')); } catch { no(); } }; } catch { no(); }
};
/** What earlier visits left: these pieces, or all of them. Nothing at all is as good an answer as any. */
export const recall = (names?: string[]) => new Promise<Record<string, Raw>>((ok) => {
  const got: Record<string, Raw> = {}, done = () => ok(got); if (DEV) { done(); return; } setTimeout(done, 2000); // a browser that never answers does not hold the menu
  open('readonly', (s) => {
    s.transaction.addEventListener('complete', done); s.transaction.addEventListener('abort', done);
    if (names) for (const n of names) { const r = s.get(KEY + n); r.onsuccess = () => { if (r.result) got[n] = r.result as Raw; }; }
    else { const r = s.openCursor(IDBKeyRange.bound(KEY, `${KEY}\uffff`)); r.onsuccess = () => { const c = r.result; if (c) { got[String(c.key).slice(KEY.length)] = c.value as Raw; c.continue(); } }; }
  }, done);
});
/** Leaves for the next visit whatever this one has sculpted, and throws away what other builds left. */
export function keep(parts: Record<string, Part>, kept: Record<string, Raw>) {
  const more = DEV ? [] : Object.keys(parts).filter((k) => k[0] === '+' && !kept[k]); if (!more.length) return;
  for (const k of more) { const { full, low } = parts[k]; kept[k] = { sets: SETS.map(([n]) => full.getAttribute(n).array), full: full.index!.array as Uint16Array, low: low.index!.array as Uint16Array }; }
  open('readwrite', (s) => { for (const k of more) s.put(kept[k], KEY + k); const r = s.getAllKeys(); r.onsuccess = () => { for (const k of r.result) if (typeof k === 'string' && k.startsWith(TAG) && !k.startsWith(KEY)) s.delete(k); }; }, () => undefined);
}
/** Back into something that can be drawn. */
export function raise(r: Raw): Part {
  const sets = r.sets.map((a, i) => new T.BufferAttribute(a, SETS[i][1], SETS[i][2]));
  const make = (ix: Uint16Array) => { const g = new T.InstancedBufferGeometry(); sets.forEach((a, i) => g.setAttribute(SETS[i][0], a)); g.setIndex(new T.BufferAttribute(ix, 1)); g.instanceCount = 0; g.userData = { o: [0, 0, 0], s: 1 }; return g; };
  return { full: make(r.full), low: make(r.low) };
}
