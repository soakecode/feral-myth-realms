import { sounds } from './synth.js';

/** Cooks the sounds away from the thread that draws. */
self.onmessage = (e: MessageEvent<number>) => { const post = self as unknown as Worker; for (const [name, list] of sounds(e.data)) post.postMessage([name, list], list.map((d) => d.buffer)); post.postMessage(null); };
