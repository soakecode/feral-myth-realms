import { speak, type Throat } from './speech.js';
import { hall, sounds } from './synth.js';

/** Cooks the sounds away from the thread that draws, then stays to read sentences aloud. */
const post = self as unknown as Worker;
self.onmessage = (e: MessageEvent<number | { id: number; text: string; throat: Throat }>) => {
  const m = e.data; if (typeof m === 'object') { const d = speak(m.text, m.throat); post.postMessage([m.id, [d]], [d.buffer]); return; }
  const room = hall(m); post.postMessage(['sala', room], room.map((d) => d.buffer));
  // a sentence asked for meanwhile should not wait for the whole batch
  const all = sounds(m), next = () => { const r = all.next(); if (r.done) return; const [name, list] = r.value; post.postMessage([name, list], list.map((d) => d.buffer)); setTimeout(next, 0); }; next();
};
