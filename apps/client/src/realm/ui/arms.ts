import './arms.css';
import type { Game } from '../game/game.js';
import { GUN_IDS, GUNS, TEMPER, type GunId } from '../game/guns.js';
import { COARSE } from '../game/input.js';
import { caps } from '../game/pad.js';
import { bare } from '../game/prose.js';
import type { ArmsItem } from './panels.js';
import { art, gun, shell, WEAPON } from './art.js';

const el = (cls: string, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; return e; }, svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const css = (c: number[], k = 1) => { const m = Math.max(...c); return `rgb(${c.map((v) => Math.round((0.36 + (v / m) * 0.64) * 255 * k)).join(',')})`; };
const HOOK = { name: 'Garra', text: COARSE ? 'Mira un muro, un árbol o a un enemigo y toca el gancho. Salta para soltarte.' : 'Mira un muro, un árbol o a un enemigo y pulsa E. Salta para soltarte.', icon: 'M4 4l9 9M13 13c4 0 6 2 6 5M13 13c0 4 2 6 5 6M9 9l3-1' };

/** Focus in hand, reticle, reload, long sight, waves and voices in passing. */
export class ArmsHud {
  private readonly gun = el('a-gun off', '<div class="pic"></div><div class="n"><span></span><small></small></div><b></b><div class="shells"></div><div class="a-row"></div>'); private readonly ret = el('a-ret', '<i></i><i></i><i></i><i></i>'); private readonly load = el('a-load off', '<s></s><i></i>'); private readonly pips = el('a-hook off'); private readonly scope = el('a-scope off'); private readonly words = el('a-say', '<b></b><span></span>'); private readonly wave = el('a-wave off', '<h3></h3><p></p><div class="s"><span></span><span class="m"></span></div><div class="c"><i></i></div>');
  private sayT = 0; private readonly last: Record<string, string> = {}; private cells: HTMLElement[] = []; private card: HTMLElement | null = null; private readonly news: Array<GunId | 'garra'> = []; private newT = 0; private shown = 0;
  constructor(private readonly root: HTMLElement, private readonly g: Game) { this.words.setAttribute('aria-live', 'polite'); root.append(this.scope, this.ret, this.load, this.pips, this.gun, this.words, this.wave); }
  private put(k: string, v: string, f: () => void) { if (this.last[k] !== v) { this.last[k] = v; f(); } }
  whisper(name: string, text: string, tone: string, secs = 0) { this.words.style.setProperty('--tone', tone); this.words.children[0].textContent = name; this.words.children[1].textContent = bare(text); this.words.classList.add('on'); this.sayT = secs || Math.max(3.6, 1.8 + text.length * 0.055); }
  /** Shows off a new piece. */
  fresh(id: GunId | 'garra') { this.news.push(id); }

  update(real: number) {
    const g = this.g, h = g.hero, A = h.arms, id = A.cur, D = id ? GUNS[id] : null, live = g.mode === 'fight' && !h.dead && !h.riding; if (this.sayT > 0 && (this.sayT -= real) <= 0) this.words.classList.remove('on');
    if (this.card && (this.newT -= real) <= 0) { this.card.remove(); this.card = null; } if (!this.card && this.news.length && g.mode === 'fight' && !g.hud.titled) { const n = this.news.shift()!, d = n === 'garra' ? HOOK : GUNS[n], c = n === 'garra' ? [1.2, 0.95, 0.6] : GUNS[n].c; this.card = el('a-new', `${n === 'garra' ? svg(d.icon) : gun(n)}<div><b></b><p></p></div>`); this.card.style.setProperty('--tone', css(c)); this.card.querySelector('b')!.textContent = d.name; this.card.querySelector('p')!.textContent = g.input.pad ? d.text.replace('pulsa E', `toca ${caps('LB', g.input.ps)}`) : d.text; this.root.append(this.card); this.newT = 4.6; }
    this.put('deep', String(g.rift.on), () => this.root.classList.toggle('deep', g.rift.on)); this.put('gun', String(!!id && live), () => { this.root.classList.toggle('gun', !!id && live); });
    // reticle
    const scoped = live && h.scoped && h.firstEye, ret = !!D && live && !h.scoped && h.rig.reticle; this.put('scope', String(scoped), () => this.scope.classList.toggle('off', !scoped)); this.put('ret', String(ret), () => this.ret.classList.toggle('off', !ret)); if (ret) { this.put('gap', A.gap.toFixed(1), () => this.ret.style.setProperty('--g', `${A.gap.toFixed(1)}px`)); this.put('eye', String(h.firstEye && h.aiming > 0.6), () => this.ret.classList.toggle('eye', h.firstEye && h.aiming > 0.6)); this.put('foe', String(!!h.aimUnit), () => this.ret.classList.toggle('foe', !!h.aimUnit)); }
    const L = live ? A.load : 0; this.put('ld', String(L > 0), () => this.load.classList.toggle('off', !(L > 0))); if (L > 0) { (this.load.children[1] as HTMLElement).style.left = `${(L * 100).toFixed(1)}%`; this.put('sw', A.sweet.join(), () => Object.assign((this.load.children[0] as HTMLElement).style, { left: `${A.sweet[0] * 100}%`, right: `${100 - A.sweet[1] * 100}%` })); this.put('ms', String(A.fumbled), () => this.load.classList.toggle('miss', A.fumbled)); }
    const rest = h.agile.rest, hk = live && h.agile.can.hook && rest > 0; this.put('hk', String(hk), () => { this.pips.classList.toggle('off', !hk); if (!this.pips.firstChild) this.pips.append(document.createElement('i')); }); if (hk) (this.pips.firstChild as HTMLElement).style.setProperty('--k', (1 - rest).toFixed(2));
    // focus panel
    const panel = !h.riding && (!COARSE || A.own.size > 0); this.put('pn', String(panel), () => this.gun.classList.toggle('off', !panel)); if (panel) this.focus(id);
    if ((this.shown -= real) > 0) return; this.shown = 0.08; this.run();
  }
  private focus(id: GunId | null) {
    const A = this.g.hero.arms, own = GUN_IDS.filter((k) => A.own.has(k)), key = own.join(), num = this.gun.children[1] as HTMLElement, belt = this.gun.children[3] as HTMLElement; this.put('own', key, () => { this.cells = (own.length ? [null, ...own] : []).map((k) => { const c = document.createElement('span'); c.innerHTML = k ? `${gun(k)}<u>${(GUN_IDS.indexOf(k) + 5) % 10}</u>` : `${art(WEAPON[this.g.hero.def.id])}<u>4</u>`; if (k) c.style.setProperty('--tone', css(GUNS[k].c)); return c; }); this.gun.children[4].replaceChildren(...this.cells); this.last.cur = ''; });
    this.put('cur', String(id), () => { this.cells.forEach((c, i) => c.classList.toggle('on', (i ? own[i - 1] : null) === id)); this.gun.firstElementChild!.innerHTML = id ? gun(id) : art(WEAPON[this.g.hero.def.id]); this.gun.children[2].textContent = id ? GUNS[id].name : 'Acero'; belt.classList.toggle('off', !id); if (id) belt.style.setProperty('--s', String(shell(id))); this.gun.style.setProperty('--tone', id ? css(GUNS[id].c) : 'var(--dim)'); num.classList.toggle('off', !id); }); if (!id) return; const n = A.ammo.get(id) ?? 0, max = A.size(id); this.put('am', `${n}/${max}`, () => { num.children[0].textContent = String(n); num.children[1].textContent = String(max); num.classList.toggle('low', n <= max * 0.25); /* a big magazine shows one round for every few */ const all = Math.min(20, max), left = Math.ceil((n / max) * all); while (belt.children.length > all) belt.lastChild!.remove(); while (belt.children.length < all) belt.append(document.createElement('i')); for (let i = 0; i < all; i++) belt.children[i].classList.toggle('on', i >= all - left); });
  }
  private run() {
    const r = this.g.rift; this.put('rf', String(r.on), () => this.wave.classList.toggle('off', !r.on)); if (!r.on) return; const w = this.wave.children, p = r.plan!, ready = r.phaseNow === 'ready'; this.put('wt', `${r.wave}`, () => (w[0].textContent = p.waves ? `Oleada ${r.wave} de ${p.waves}` : `Oleada ${r.wave}`)); const left = r.left; this.put('wl', `${left}${ready}`, () => (w[1].textContent = ready ? 'Prepárate' : left === 1 ? 'Queda uno' : left ? `Quedan ${left}` : ''));
    this.put('sc', String(r.score), () => (w[2].children[0].textContent = r.score.toLocaleString('es-ES'))); this.put('mu', String(r.mult), () => (w[2].children[1].textContent = r.mult > 1 ? `×${String(r.mult).replace('.', ',')}` : '')); const k = r.streak ? Math.max(0, r.streakT / 4.5) : 0; (w[3].firstChild as HTMLElement).style.transform = `scaleX(${k.toFixed(2)})`;
  }
}

/** Data of the focus cabinet. */
export function shelf(g: Game): ArmsItem[] {
  const A = g.hero.arms, top = { dmg: 190, rate: 12, mag: 60, range: 130 }; return GUN_IDS.map((id) => { const D = GUNS[id], own = A.own.has(id), lv = A.level(id) || 1, max = lv >= 5, shot = (l: number) => (A.power(id, l) * D.pellets), bar = (label: string, now: number, next: number, of: number, shown: string) => ({ label, now: Math.min(1, now / of), next: Math.min(1, next / of), shown }), num = (v: number) => v.toLocaleString('es-ES', { maximumFractionDigits: 1 });
    return { id, name: D.name, text: D.text, icon: D.icon, owned: own, equipped: A.cur === id, level: lv, max: 5, cost: own && !max ? TEMPER[lv] : 0, stats: [bar('Daño', shot(lv), own && !max ? shot(lv + 1) : shot(lv), top.dmg, num(shot(lv))), bar('Cadencia', D.rate, D.rate, top.rate, `${num(D.rate)} por segundo`), bar('Cargador', A.size(id), A.size(id), top.mag, String(A.size(id))), bar('Alcance', D.range, D.range, top.range, `${D.range} m`)], traits: D.traits.map((t, i) => ({ text: t, level: i ? 5 : 3, on: own && lv >= (i ? 5 : 3) })), where: D.where }; });
}
