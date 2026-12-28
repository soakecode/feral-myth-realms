import type { HeroId } from './game/defs.js';
import type { Save } from './game/game.js';
import type { Parts, stage as Stage } from './play.js';
import { wide } from './ui/wide.js';

// The island is raised in the background while the menu is already usable.
const $ = <E extends HTMLElement>(q: string) => document.querySelector(q) as E, body = document.body, worker = new Worker(new URL('./world/worker.ts', import.meta.url), { type: 'module' });
try { sessionStorage.removeItem('fmrTry'); } catch { /* storage blocked */ }
let pct = 0; const got: Partial<Parts> = {}, bar = (p: number) => { pct = Math.max(pct, p); $('#load i').style.transform = `scaleX(${pct})`; };
const parts = new Promise<Parts>((ok, no) => { worker.onmessage = (e: MessageEvent<Partial<Parts> & { progress?: number; stored?: boolean }>) => { if (e.data.stored) { try { localStorage.setItem('fmr-isla', '1'); } catch { /* private mode */ } worker.terminate(); return; } if (e.data.progress !== undefined) bar(e.data.progress * 0.8); Object.assign(got, e.data); if (got.world && got.detail) { bar(0.85); ok(got as Parts); } }; worker.onerror = () => no(new Error('worker')); });
type Show = Awaited<ReturnType<typeof Stage>>; let show: Show | null = null;
const fail = (t: string) => { $('#fail').textContent = t; $('#fail').hidden = false; };
// starting the engine keeps the graphics driver busy, so the menu gets on screen first (a hidden tab never paints: hence the limit)
const painted = new Promise<void>((ok) => { setTimeout(ok, document.hidden ? 0 : 3000); try { new PerformanceObserver((l) => { if (l.getEntriesByName('first-contentful-paint').length) ok(); }).observe({ type: 'paint', buffered: true }); } catch { ok(); } });
const ready: Promise<Show | null> = Promise.all([import('./play.js'), painted]).then(([m]) => m.stage($('#c'), parts)).then((s) => { show = s; bar(1); body.classList.add('live'); if (body.classList.contains('pick')) s.show(hero); return s; }).catch((e: unknown) => { console.error(e); fail(document.createElement('canvas').getContext('webgl2') ? 'No se ha podido preparar la isla. Recarga la página para volver a intentarlo.' : 'Tu navegador tiene desactivada la aceleración gráfica (WebGL 2). Actívala en sus ajustes y recarga la página.'); return null; });

let save: Save | null = null; try { save = JSON.parse(localStorage.getItem('fmr-realm') ?? 'null') as Save | null; if (save?.v !== 1) save = null; } catch { save = null; }
let hero: HeroId = 'guardian', going = false; const NAME: Record<HeroId, string> = { guardian: 'Guardián', berserker: 'Berserker', arcanist: 'Arcanista' };
if (save) { const b = $('#cont'); b.hidden = false; b.querySelector('span')!.textContent = `${NAME[save.hero]}, nivel ${save.level}`; $('#new').classList.remove('go'); }
let dark = false; const enter = async (id: HeroId, s: Save | null, arcade = false) => { if (going) return; going = true; if (matchMedia('(pointer: coarse)').matches && document.fullscreenEnabled) void wide(); body.classList.add('wait'); const st = show ?? (await ready); if (!st) { going = false; body.classList.remove('wait'); return; } body.classList.add('in'); st.begin(id, s, arcade); body.classList.remove('wait'); setTimeout(() => $('#menu').remove(), 900); };
const pick = (id: HeroId) => { hero = id; document.querySelectorAll<HTMLElement>('[data-h]').forEach((e) => { const on = e.dataset.h === id; e.setAttribute('aria-pressed', String(on)); }); document.querySelectorAll<HTMLElement>('[data-d]').forEach((e) => (e.hidden = e.dataset.d !== id)); if (body.classList.contains('pick')) { show?.show(id); } };
$('#cont').onclick = () => void enter(save!.hero, save); const choose = (d: boolean) => { dark = d; $('#sail').textContent = d ? 'Entrar en el Umbral' : 'Desembarcar'; body.classList.add('pick'); pick(hero); $<HTMLButtonElement>('#sail').focus(); }; $('#new').onclick = () => choose(false); $('#dark').onclick = () => choose(true);
try { const r = JSON.parse(localStorage.getItem('fmr-umbral') ?? 'null') as { wave: number; score: number } | null; if (r?.wave) $('#dark span').textContent = `Tu récord: oleada ${r.wave}, ${r.score.toLocaleString('es-ES')} puntos`; } catch { /* no record yet */ }
 $('#back').onclick = () => { body.classList.remove('pick'); show?.show(null); };
document.querySelectorAll<HTMLElement>('[data-h]').forEach((e) => (e.onclick = () => { pick(e.dataset.h as HeroId); show?.cheer(hero); })); $('#sail').onclick = () => void enter(hero, null, dark);
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => setTimeout(() => void navigator.serviceWorker.register('/sw.js').catch(() => undefined), 3000));
Object.assign(window, { __fmr: () => show });
