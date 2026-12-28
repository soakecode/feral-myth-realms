// Photographs the opening scene: the picture seen while the game loads, wide and upright, and the card of a shared link.
//   npm run build:client && npm run portada             (npm run portada -- tarjeta takes only that one)
// Writes public/realm/portada.webp, public/realm/portada-v.webp and public/tarjeta.jpg. Set CHROME if the browser is not in a usual place.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url)), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
if (!chrome) { console.error('No encuentro Chrome: indica su ruta en la variable CHROME.'); process.exit(2); }
/** The lens sways: this long after the start it is back where it began, so the picture and the first live frame match. */
const SWAY = 28_500;
const BARE = `document.querySelector('#menu').style.visibility='hidden'`, TITLE = `document.querySelectorAll('.lead,.acts,#load').forEach((e)=>e.style.display='none');Object.assign(document.querySelector('#menu').style,{justifyContent:'center',paddingBottom:'150px',transition:'none'})`;
const SHOTS = [
  { file: 'realm/portada.webp', w: 1440, h: 720, tier: 'high', format: 'webp', quality: 40, page: BARE },
  { file: 'realm/portada-v.webp', w: 540, h: 1080, tier: 'low', format: 'webp', quality: 40, page: BARE },
  { file: 'tarjeta.jpg', w: 1200, h: 630, tier: 'high', format: 'jpeg', quality: 84, page: TITLE },
];

const server = await preview({ root, configFile: false, preview: { port: 4181, strictPort: true }, logLevel: 'error' }), profile = mkdtempSync(join(tmpdir(), 'fmr-portada-')), port = 9351;
const browser = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1440,900', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
let target; for (let i = 0; i < 80 && !target; i++) { target = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')?.webSocketDebuggerUrl).catch(() => undefined); if (!target) await sleep(150); }
const sock = new WebSocket(target); await new Promise((r) => (sock.onopen = r));
let id = 0; const wait = new Map(); sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m.result ?? {}); wait.delete(m.id); } };
const cdp = (method, params = {}) => new Promise((r) => { wait.set(++id, r); sock.send(JSON.stringify({ id, method, params })); });
const js = async (expression) => (await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;

await cdp('Page.enable'); await cdp('Runtime.enable'); let bad = 0;
for (const s of SHOTS.filter((s) => !process.argv[2] || s.file.includes(process.argv[2]))) {
  const { identifier } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('fmr-realm-set',JSON.stringify({quality:'${s.tier}',mute:true}))}catch{}` });
  await cdp('Emulation.setDeviceMetricsOverride', { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: false }); await cdp('Page.navigate', { url: 'http://localhost:4181/' }); await sleep(400);
  let live = false; for (let i = 0; i < 400 && !live; i++) { live = await js('!!document.body && document.body.classList.contains("live")'); if (!live) await sleep(150); }
  await js(`{const V=__fmr().game.engine.view;V.adapt=()=>{};V.cut={scale:1,wealth:1,lines:1};V.thin();V.resize(innerWidth,innerHeight);${s.page}}`); await sleep(SWAY);
  const { data } = await cdp('Page.captureScreenshot', { format: s.format, quality: s.quality }), out = Buffer.from(data ?? '', 'base64'); if (live && out.length > 9000) { writeFileSync(join(root, 'public', s.file), out); console.log(`${s.file}: ${s.w}×${s.h}, ${(out.length / 1024) | 0} KB`); } else { bad++; console.log(`FALLO  ${s.file}`); }
  await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
}
await cdp('Browser.close').catch(() => undefined); await sleep(700); browser.kill(); server.httpServer.close();
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* the system clears its temporary folder */ }
process.exit(bad ? 1 : 0);
