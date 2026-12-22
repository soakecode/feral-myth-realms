// Plays the game in a clean, headless Chrome and reports what a new visitor gets.
//   npm run smoke                      → the local build (run `npm run build:client` first)
//   npm run smoke -- https://site/     → a published address
// Screenshots go to apps/client/tools/.cache/. Set CHROME if the browser is not in a usual place.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), out = join(root, 'tools/.cache'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
if (!chrome) { console.error('No encuentro Chrome: indica su ruta en la variable CHROME.'); process.exit(2); }
let url = process.argv[2], server = null;
if (!url) { const { preview } = await import('vite'); server = await preview({ root, configFile: false, preview: { port: 4179, strictPort: true }, logLevel: 'error' }); url = 'http://localhost:4179/'; }

mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'fmr-smoke-')), port = 9347;
const browser = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1280,720', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
let target; for (let i = 0; i < 80 && !target; i++) { target = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')?.webSocketDebuggerUrl).catch(() => undefined); if (!target) await sleep(150); }
const sock = new WebSocket(target); await new Promise((r) => (sock.onopen = r));
let id = 0, bytes = 0; const wait = new Map(), errors = new Set(), failed = [];
sock.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id) { wait.get(m.id)?.(m.result ?? {}); wait.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') errors.add(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.add(m.params.args.map((a) => a.value ?? a.description).join(' '));
  else if (m.method === 'Network.loadingFinished') bytes += m.params.encodedDataLength;
};
const cdp = (method, params = {}) => new Promise((r) => { wait.set(++id, r); sock.send(JSON.stringify({ id, method, params })); });
const js = async (expression) => (await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const live = async () => { for (let i = 0; i < 300; i++) { if (await js('!!document.body && document.body.classList.contains("live")')) return true; await sleep(120); } return false; };
const shot = async (name) => { const r = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); if (r.data) writeFileSync(join(out, `${name}.jpg`), Buffer.from(r.data, 'base64')); };
const check = (what, ok, detail = '') => { console.log(`${ok ? 'bien ' : 'FALLO'}  ${what}${detail ? `: ${detail}` : ''}`); if (!ok) failed.push(what); };

await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable');
await cdp('Page.navigate', { url }); await sleep(300);
check('primera visita', await live(), `lista a los ${await js('performance.now()|0')} ms, ${(bytes / 1024) | 0} KB`); await sleep(1500); await shot('1-menu');
await js('document.querySelector("#new").click()'); await sleep(700); await js('document.querySelector("#sail").click()'); await sleep(4000); await shot('2-partida');
await js('document.querySelector(".k-card")?.click()'); await sleep(700);
await js('g=__fmr().game;g.input.press("KeyW")'); const from = await js('g.hero.z'); await sleep(2000); await js('g.input.drop("KeyW")'); const walked = Math.abs((await js('g.hero.z')) - from);
check('el héroe camina', walked > 2, `${walked.toFixed(1)} m`);
await js('g.store()'); await sleep(2500); check('queda instalado para jugar sin conexión', await js('navigator.serviceWorker.getRegistration().then(r=>!!(r&&r.active))'));
bytes = 0; await cdp('Page.reload'); await sleep(300); check('segunda visita', await live(), `lista a los ${await js('performance.now()|0')} ms, ${(bytes / 1024) | 0} KB`);
check('ofrece continuar la partida', await js('!document.querySelector("#cont").hidden')); await js('document.querySelector("#cont").click()'); await sleep(2500); await shot('3-continuar');
await cdp('Page.reload'); await sleep(300); await live(); await js('document.querySelector("#dark").click()'); await sleep(500); await js('document.querySelector("#sail").click()'); await sleep(7000); await shot('4-umbral');
check('el Umbral se abre desde el menú', await js('__fmr().game.rift.on && __fmr().game.rift.wave === 1'));
check('sin errores en la página', !errors.size, [...errors].join('\n').slice(0, 1500));

await cdp('Browser.close').catch(() => undefined); await sleep(700); browser.kill(); server?.httpServer.close();
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* Chrome may still hold a file; the system clears its temporary folder */ }
console.log(failed.length ? `\n${failed.length} comprobaciones fallidas` : '\nTodo bien'); process.exit(failed.length ? 1 : 0);
