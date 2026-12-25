import type { Game } from './game.js';
import { phrase, type Mood, type Note } from './score.js';
import type { Throat } from './speech.js';
import { falls, type Unit } from './unit.js';
import { WOMEN } from './wear.js';
import { SHOUTS, Voice, type Shout, type Speech } from './voice.js';

type Data = Float32Array<ArrayBuffer>;
type P3 = { x: number; y: number; z: number };
const FAR = new Set(['horn', 'roar', 'boomG', 'portal', 'slam', 'gate']);
/** Notes at which each instrument was sampled. */
const BASE: Partial<Record<Note['inst'], number[]>> = { laud: [110, 220, 440], flauta: [440, 880], cuerda: [82.41, 164.81] };
const SR = 22050;

/** Every sound is synthesised once into a short buffer, then played in space. Speech is made to order. */
export class Audio {
  private ctx: AudioContext | null = null; private master!: GainNode; private sfx!: GainNode; private bed!: GainNode; private talk!: GainNode; private wet!: GainNode; private score!: GainNode;
  private readonly buf = new Map<string, AudioBuffer[]>(); private readonly last = new Map<string, number>(); private live = 0; private worker: Worker | null = null; private windG: GainNode | null = null; private surfG: GainNode | null = null; private leafG: GainNode | null = null; private rainG: GainNode | null = null; private dripG: GainNode | null = null;
  private birdT = 3; private fireT = 0; private bugT = 1; private airT = 0; private musicT = 1.5; private tune = 0; private mood: Mood | null = null; private part: GainNode | null = null; private heat = 0; private held = false; private readonly vis: () => void;
  // speech
  /** 1 under a solid roof: the weather stays outside. */ private den = 0;
  private asked = 0; private readonly waiting = new Map<number, (d: Data) => void>(); private readonly said = new Map<string, AudioBuffer>(); private barkT = 0; private readonly barkAt = new Map<string, number>(); private line: { s: AudioBufferSourceNode; t: number; env: Float32Array } | null = null;
  readonly voice: Voice;
  constructor(private readonly g: Game) { this.voice = new Voice(this, () => g.settings); this.vis = () => this.pause(document.hidden || this.held); document.addEventListener('visibilitychange', this.vis); window.addEventListener('pagehide', this.vis); }

  start() {
    if (this.ctx) { void this.ctx.resume(); return; } let c: AudioContext; try { c = new AudioContext({ latencyHint: 'interactive' }); } catch { return; } this.ctx = c;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.knee.value = 10; lim.ratio.value = 10; lim.attack.value = 0.003; lim.release.value = 0.18; const gain = () => c.createGain(); this.master = gain(); this.sfx = gain(); this.bed = gain(); this.talk = gain(); this.score = gain(); this.wet = gain(); this.wet.gain.value = 0.08;
    // one room for everybody: how much of it is heard depends on the place
    const room = c.createConvolver(), send = gain(); send.gain.value = 1; for (const n of [this.sfx, this.talk]) { n.connect(this.master); n.connect(send); } this.bed.connect(this.master); this.score.connect(this.bed); const far = gain(); far.gain.value = 0.9; this.score.connect(far); far.connect(send); send.connect(room); room.connect(this.wet); this.wet.connect(this.master); this.master.connect(lim); lim.connect(c.destination);
    const w = (this.worker = new Worker(new URL('./synth.worker.ts', import.meta.url), { type: 'module' })), wrap = (d: Data, sr = c.sampleRate) => { const b = c.createBuffer(1, d.length, sr); b.copyToChannel(d, 0); return b; };
    w.onmessage = (e: MessageEvent<[string | number, Data[]]>) => { if (c.state === 'closed') return; const [n, list] = e.data; if (typeof n === 'number') { this.waiting.get(n)?.(list[0]); this.waiting.delete(n); } else if (n === 'bed') this.beds(wrap(list[0])); else if (n === 'sala') { const b = c.createBuffer(2, list[0].length, c.sampleRate); b.copyToChannel(list[0], 0); b.copyToChannel(list[1], 1); room.buffer = b; } else this.buf.set(n, list.map((d) => wrap(d))); }; w.postMessage(c.sampleRate); this.levels();
  }
  private beds(b: AudioBuffer) { const c = this.ctx!, mk = (type: BiquadFilterType, f: number, q: number, rate: number) => { const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopEnd = 6 - 4000 / c.sampleRate; s.playbackRate.value = rate; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k); k.connect(g); g.connect(this.bed); s.start(0, Math.random() * 4); return g; }; this.windG = mk('bandpass', 420, 0.35, 1); this.surfG = mk('bandpass', 900, 0.35, 0.83); this.leafG = mk('highpass', 2600, 0.4, 1.31); this.rainG = mk('highpass', 1700, 0.3, 1.73); this.dripG = mk('bandpass', 620, 0.5, 1.12); }
  /** Thunder comes from its own side of the sky, and loses its edge on the way. */
  thunder(x: number, z: number, d: number) { const e = this.g.eye, C = this.g.engine.view.camera.matrixWorld.elements, l = Math.hypot(x - e.x, z - e.z) || 1; this.go(d < 60 ? 'trallazo' : 'tronido', d < 60 ? 1.5 : Math.max(0.45, 1.35 - d / 800), (((x - e.x) * C[0] + (z - e.z) * C[2]) / l) * 0.6, 1 - d / 1100); }
  levels() { if (!this.ctx) return; const s = this.g.settings, t = this.ctx.currentTime; this.master.gain.setTargetAtTime(s.mute ? 0 : s.master, t, 0.05); this.sfx.gain.setTargetAtTime(s.effects, t, 0.05); this.talk.gain.setTargetAtTime(s.speech, t, 0.05); this.bed.gain.setTargetAtTime(s.music, t, 0.05); if (s.voices === 'off' || s.mute) this.voice.stop(); }
  hold(on: boolean) { this.held = on; this.pause(on || document.hidden); }
  private pause(p: boolean) { if (p) this.voice.stop(); if (!this.ctx) return; if (p) void this.ctx.suspend(); else void this.ctx.resume(); }

  // ---- sounds ---------------------------------------------------------------------------------------------------
  play(n: string, v = 1, pitch = 1) { this.go(n, v, 0, 1, pitch); }
  at(n: string, x: number, y: number, z: number, v = 1, pitch = 1, key = n) { const p = this.place(x, y, z, FAR.has(n) ? 180 : 60); if (p) this.go(n, v * p.k, p.pan, p.open, pitch, key); }
  private place(x: number, y: number, z: number, far: number) { const e = this.g.eye, d = Math.hypot(x - e.x, y - e.y, z - e.z); if (d > far) return null; const C = this.g.engine.view.camera.matrixWorld.elements, dx = (x - e.x) / (d + 0.6), dz = (z - e.z) / (d + 0.6); return { k: Math.pow(1 - d / far, 2) / (1 + d * 0.035), pan: (dx * C[0] + dz * C[2]) * Math.min(1, d / 4), open: 1 - d / (far * 1.25) }; }
  private chain(b: AudioBuffer, v: number, pan: number, open: number, rate: number, out: AudioNode) { const c = this.ctx!, s = c.createBufferSource(), g = c.createGain(), q = c.createBiquadFilter(), p = c.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; q.type = 'lowpass'; q.frequency.value = 900 + 15000 * Math.max(0, open) ** 1.5; g.gain.value = v; p.pan.value = Math.max(-0.85, Math.min(0.85, pan)); s.connect(q); q.connect(g); g.connect(p); p.connect(out); this.live++; s.onended = () => { this.live--; p.disconnect(); }; s.start(); return s; }
  private go(n: string, v: number, pan: number, open: number, pitch = 1, key = n) {
    const c = this.ctx; if (!c || c.state !== 'running' || v < 0.012 || this.live > 24) return; const list = this.buf.get(n); if (!list) return; const t = c.currentTime, gap = n.startsWith('step') || n === 'hoof' ? 0.09 : n === 'horn' ? 3 : n === 'voz' ? 0.045 : 0.07; if (t - (this.last.get(key) ?? -9) < gap) return; this.last.set(key, t); this.chain(list[Math.floor(Math.random() * list.length)], v * 0.75, pan, open, (0.93 + Math.random() * 0.14) * pitch, this.sfx);
  }

  // ---- speech ------------------------------------------------------------------------------------------------------
  private make(text: string, o: Throat): Promise<Data> { const id = ++this.asked; return new Promise((ok) => { if (!this.worker) return; this.waiting.set(id, ok); this.worker.postMessage({ id, text, throat: o }); }); }
  /** Says something out loud, at a spot or right here. `still` lets a late answer be dropped. */
  async speech(text: string, o: Throat, at: P3 | null, v: number, _wet = 0, still: () => boolean = () => true) {
    const c = this.ctx; if (!c || c.state !== 'running' || this.g.settings.voices === 'off') return; const key = at ? `${text}|${Math.round(o.f0)}|${o.tract.toFixed(2)}|${+!!o.shout}` : ''; let b = key ? this.said.get(key) : undefined, d: Data | null = null;
    if (!b) { d = await this.make(text, o); if (c.state !== 'running' || !still()) return; b = c.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); if (key) { if (this.said.size > 70) this.said.delete(this.said.keys().next().value!); this.said.set(key, b); } }
    if (at) { const p = this.place(at.x, at.y, at.z, 55); if (p) this.chain(b, v * p.k * 1.1, p.pan, p.open, 0.98 + Math.random() * 0.04, this.talk); return; }
    const env = new Float32Array(Math.ceil(b.length / 441)); for (let i = 0; i < env.length; i++) { let m = 0; for (let k = i * 441; k < Math.min(b.length, (i + 1) * 441); k += 3) m += Math.abs(d![k]); env[i] = Math.min(1, m / 147 / 0.24); } const s = this.chain(b, v, 0, 1, 1, this.talk); this.line = { s, t: c.currentTime, env };
  }
  /** The browser wants a click or a key before it lets anything sound. */
  get asleep() { return !!this.ctx && this.ctx.state === 'suspended' && !this.g.settings.mute; }
  hush() { if (this.line) { try { this.line.s.stop(); } catch { /* already over */ } this.line = null; } }
  get saying() { return !!this.line && !!this.ctx && this.ctx.currentTime - this.line.t < this.line.env.length * 0.02; }
  mouth() { const l = this.line; if (!l || !this.ctx) return 0; const i = Math.floor((this.ctx.currentTime - l.t) * 50); return l.env[i] ?? 0; }
  /** The same person always sounds the same. */
  private throat(u: Unit, shout: boolean): Throat { const n = u.id * 7.13, r = (k: number) => { const s = Math.sin(n + k * 12.9) * 43758.5; return s - Math.floor(s); }, P = u.fig?.parts ?? [], woman = P.some((p) => WOMEN.has(p)), kid = P.includes('@folk11') || P.includes('@folk12'), foe = u.side === 1, step = (x: number, q: number) => Math.round(x / q) * q; if (kid) return { f0: step(252 + r(1) * 46, 8), tract: 1.24 + r(2) * 0.06, breath: 0.16, rate: 1.1, range: 1.3, shout }; return { f0: step((woman ? 178 : foe ? 84 : 98) + r(1) * (woman ? 50 : 46), 8) * (shout ? 1.28 : 1), tract: step((woman ? 1.12 : foe ? 0.9 : 0.96) + r(2) * 0.09, 0.03), rough: foe ? 0.55 : r(3) > 0.7 ? 0.25 : 0, breath: 0.1 + r(4) * 0.12, rate: 1.02 + r(5) * 0.12, range: 1.1, shout }; }
  /** The same throat, for a conversation face to face. */
  voiceOf(u: Unit): Speech { const o = this.throat(u, false), f = o.f0 >= 170; return { ...o, sex: f ? 'f' : 'm', lift: f ? Math.min(1.5, o.f0 / 190) : Math.max(0.6, o.f0 / 112) }; }
  /** Words of someone the hero has stopped to talk to. */
  utter(u: Unit, text: string) { const c = this.ctx; if (!c || c.state !== 'running' || this.g.settings.voices === 'off') return; this.barkT = c.currentTime + 1.5; void this.speech(text, this.throat(u, false), { x: u.x, y: u.y + 1.5 * u.spec.scale, z: u.z }, 1); }
  /** A short answer or a cry from someone out there; false when it is not the moment. */
  bark(u: Unit | undefined, kind: Shout): boolean {
    const c = this.ctx; if (!u || !c || c.state !== 'running' || this.g.settings.voices === 'off' || this.g.mode === 'talk') return false; const t = c.currentTime, own = kind === 'yes' && (u as Unit & { spec: { id: string } }).spec.id === 'peasant' ? 'hands' : kind, wait = { hello: 9, yes: 0.7, hands: 0.7, work: 0.7, fight: 2, hire: 0.5, spot: 2.5, cold: 5, done: 14, horn: 1, rout: 3, flee: 5, day: 12, night: 16 }[own]; if (t < this.barkT || t - (this.barkAt.get(own) ?? -99) < wait) return false; this.barkT = t + 0.5; this.barkAt.set(own, t);
    const l = SHOUTS[own], text = l[Math.floor(Math.random() * l.length)], near = this.g.mode === 'command' && (own === 'yes' || own === 'hands' || own === 'work' || own === 'fight'), e = this.g.eye, loud = text.includes('!');
    // seen from above, whoever answers is heard as if the camera were lower
    const at = near ? { x: e.x + (u.x - e.x) * 0.25, y: e.y + (u.y - e.y) * 0.25, z: e.z + (u.z - e.z) * 0.25 } : { x: u.x, y: u.y + 1.6, z: u.z }; u.voiceT = 0.3 + text.length * 0.05; void this.speech(text, this.throat(u, loud), at, loud ? 1 : 0.85); return true;
  }

  // ---- the place ------------------------------------------------------------------------------------------------------
  update(real: number) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const g = this.g, h = g.hero, t = c.currentTime, e = g.eye, night = g.engine.sky.isNight, deep = g.rift.on;
    if ((this.airT -= real) < 0) {
      this.airT = 0.25; const wood = deep ? 0 : Math.min(1, g.ground.forest(h.x, h.z)), yard = deep ? 0 : g.ground.yard(h.x, h.z), v = Math.hypot(h.vx, h.vz); this.wet.gain.setTargetAtTime(deep ? 0.5 : 0.08 + wood * 0.07 + yard * 0.14, t, 0.6); this.score.gain.setTargetAtTime(this.voice.on ? 0.4 : 1, t, 0.35);
      const W = g.weather, wet = deep ? 0 : W.rain, blow = deep ? 1 : W.wind, den = this.den = !deep && g.engine.roof ? 1 : 0, hush = 1 - 0.72 * den; if (this.rainG) { const roof = (1 - 0.3 * wood) * (1 - 0.86 * den); this.rainG.gain.setTargetAtTime(wet * 0.62 * roof, t, 0.8); this.dripG!.gain.setTargetAtTime(wet * (0.1 + 0.16 * wood + 0.34 * den), t, 0.8); }
      if (this.windG) { if (deep) { this.windG.gain.setTargetAtTime(0.13 + Math.min(0.14, v * 0.009) + 0.05 * Math.sin(g.time * 0.43), t, 0.5); this.surfG!.gain.setTargetAtTime(0.03 + 0.03 * Math.sin(g.time * 1.9), t, 0.5); this.leafG!.gain.setTargetAtTime(0, t, 0.5); } else { const gust = 0.5 + 0.5 * Math.sin(g.time * 0.31) * Math.sin(g.time * 0.13 + 1); this.windG.gain.setTargetAtTime(hush * (0.04 + Math.min(0.12, Math.max(0, e.y) * 0.0011) + Math.min(0.13, v * 0.008) + 0.04 * gust + Math.max(0, blow - 1) * (0.07 + 0.09 * gust)), t, 0.6); this.leafG!.gain.setTargetAtTime(hush * wood * (0.05 + 0.13 * gust) * Math.min(2, blow), t, 0.9); const sea = Math.max(0, 1 - Math.max(0, e.y) / 26) * (Math.hypot(e.x, e.z) > 700 ? 1 : 0.15); this.surfG!.gain.setTargetAtTime(hush * sea * (0.12 + 0.08 * Math.sin(g.time * 0.7)) * Math.min(2, 0.6 + blow * 0.4), t, 0.8); } }
    }
    if (!deep) {
      if ((this.birdT -= real) < 0) { this.birdT = 2.5 + Math.random() * 6; const a = Math.random() * 6.28, r = 12 + Math.random() * 14, coast = h.y < 9 && Math.hypot(h.x, h.z) > 700; if (g.calm > 5 && g.weather.rain < 0.2 && (coast || g.ground.forest(h.x, h.z) + g.ground.forest(h.x + 30, h.z) > 0.15)) this.at(night ? 'owl' : coast && Math.random() < 0.7 ? 'gaviota' : 'bird', h.x + Math.sin(a) * r, h.y + (coast ? 14 : 7), h.z + Math.cos(a) * r, (night ? 0.35 : 0.3) * (1 - 0.7 * this.den)); }
      if (night && g.weather.rain < 0.1 && (this.bugT -= real) < 0) { this.bugT = 0.5 + Math.random() * 1.6; const a = Math.random() * 6.28, r = 6 + Math.random() * 14; this.at('grillo', h.x + Math.sin(a) * r, h.y + 0.3, h.z + Math.cos(a) * r, 0.16, 0.9 + Math.random() * 0.25); }
      if ((this.fireT -= real) < 0) { this.fireT = 0.16 + Math.random() * 0.4; let b: (typeof g.war.fires)[number] | null = null, s = 15; for (const l of [g.war.fires, g.rooms.flames]) for (const f of l) { if (f.low) continue; const d = Math.hypot(f.x - e.x, (f.y - e.y) * 2, f.z - e.z); if (d < s) { s = d; b = f; } } if (b) this.at('lumbre', b.x, b.y, b.z, 0.5, 0.8 + Math.random() * 0.5); }
    }
    // whoever walks nearby is heard walking
    const heel = (m: Unit) => { if (!m.alive || m.dist > 15 || m.hidden || !falls(m, real)) return; this.at(m.beast ? 'stepG' : m.room && !m.room.open ? g.rooms.tread(m) : g.ground.yard(m.x, m.z) > 0.6 ? 'stepS' : g.ground.road(m.x, m.z) > 0.4 ? 'stepD' : 'stepG', m.x, m.y, m.z, (m.spec.scale > 1.3 ? 0.7 : 0.34) * Math.min(1, 0.35 + Math.hypot(m.vx, m.vz) * 0.28), 1 / Math.sqrt(m.spec.scale), 'tread'); }; for (const m of g.mobs) heel(m); if (!g.beyond) { for (const f of g.war.folk) heel(f); g.story.each(heel); }
    this.music(real, deep);
  }

  // ---- music ---------------------------------------------------------------------------------------------------------------
  private music(real: number, deep: boolean) {
    const g = this.g, c = this.ctx!, war = g.mode !== 'talk' && !g.hero.dead && (deep ? g.rift.phaseNow === 'wave' : g.calm < 4), foes = war ? g.mobs.reduce((n, m) => n + +(m.side === 1 && m.alive && m.alert > 0 && m.dist < 60) * (m.spec.boss ? 4 : 1), 0) : 0; this.heat += (Math.min(1, foes / 7) - this.heat) * Math.min(1, real * 0.6);
    const mood: Mood = deep ? (war ? 'deepfight' : 'deep') : war ? 'fight' : g.engine.sky.isNight ? 'night' : 'day', fighting = (m: Mood | null) => m === 'fight' || m === 'deepfight';
    if (mood !== this.mood) { const cut = this.mood === null || fighting(mood) !== fighting(this.mood) || (mood === 'deep') !== (this.mood === 'deep'); if (cut) { const old = this.part, t = c.currentTime; if (old) { old.gain.setTargetAtTime(0, t, fighting(mood) ? 0.25 : 0.9); setTimeout(() => old.disconnect(), 6000); } this.part = c.createGain(); this.part.connect(this.score); this.musicT = this.mood === null ? 2 : fighting(mood) ? 0.1 : 3.5; } this.mood = mood; }
    if ((this.musicT -= real) > 0 || !this.part || !this.buf.has('sonaja') || g.hero.dead) return; const p = phrase(mood, this.tune++, this.heat), t = c.currentTime + 0.06; for (const n of p.notes) this.note(n, t + n.at); this.musicT = p.secs + p.gap - (this.musicT < -0.1 ? 0 : -this.musicT);
  }
  private note(n: Note, when: number) {
    const c = this.ctx!, list = this.buf.get(n.inst); if (!list) return; const base = BASE[n.inst]; let k = Math.floor(Math.random() * list.length), rate = n.f; if (base) { k = 0; for (let i = 1; i < base.length; i++) if (Math.abs(Math.log(n.f / base[i])) < Math.abs(Math.log(n.f / base[k]))) k = i; rate = n.f / base[k]; }
    const s = c.createBufferSource(), a = c.createGain(), q = c.createStereoPanner(), slow = n.inst === 'cuerda' ? 0.5 : n.inst === 'flauta' ? 0.05 : 0.002, end = when + n.len; s.buffer = list[k]; s.playbackRate.value = rate; q.pan.value = { laud: -0.22, flauta: 0.24, cuerda: 0.05, drum: 0, pandero: 0.3, sonaja: -0.35 }[n.inst]; const loud = n.v * (n.inst === 'laud' || n.inst === 'flauta' ? 0.85 + Math.random() * 0.3 : 1); a.gain.setValueAtTime(0, when); a.gain.linearRampToValueAtTime(loud, when + slow); a.gain.setValueAtTime(loud, Math.max(when + slow, end - 0.1)); a.gain.setTargetAtTime(0, Math.max(when + slow, end - 0.1), n.inst === 'cuerda' ? 0.35 : 0.08); s.connect(a); a.connect(q); q.connect(this.part!); s.onended = () => q.disconnect(); s.start(when); s.stop(end + (n.inst === 'cuerda' ? 1.6 : 0.5));
  }
  dispose() { document.removeEventListener('visibilitychange', this.vis); window.removeEventListener('pagehide', this.vis); this.voice.dispose(); this.worker?.terminate(); void this.ctx?.close(); }
}
