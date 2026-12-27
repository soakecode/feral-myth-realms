import { rounded, type Cloth } from './round.js';

addEventListener('message', (e: MessageEvent<{ name: string; cloth: Cloth }>) => { const { name, cloth } = e.data, r = rounded(cloth); postMessage({ name, cloth: r }, { transfer: [r.index.buffer, ...Object.values(r.points).map((p) => p.a.buffer)] as ArrayBuffer[] }); });
