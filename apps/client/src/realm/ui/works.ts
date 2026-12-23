import './works.css';
import type { Game } from '../game/game.js';
import { PIECES, type PieceId, type Works } from '../game/works.js';

const IDS = Object.keys(PIECES) as PieceId[];
const RES = [['gold', 'o', 'Oro'], ['wood', 'w', 'Madera'], ['iron', 'f', 'Hierro']] as const;
const el = (cls: string, html = '') => { const e = document.createElement('div'); e.className = cls; if (html) e.innerHTML = html; return e; };

/** Build-mode bar and keys. */
export class WorksBar {
  private readonly root = el('works');
  private readonly title = document.createElement('b');
  private readonly text = document.createElement('p');
  private readonly why = document.createElement('em');
  private readonly cells: HTMLElement[] = [];
  private readonly costs: Array<Array<{ e: HTMLElement; key: 'gold' | 'wood' | 'iron'; n: number }>> = [];
  private last: PieceId = 'wall';
  private shown: PieceId | null = null;
  private shownWhy = '';
  private readonly have = { gold: -1, wood: -1, iron: -1 };

  constructor(root: HTMLElement, private readonly g: Game, private readonly works: Works) {
    const info = el('works-info'), row = el('works-row');
    info.append(this.title, this.text, this.why);
    IDS.forEach((id, i) => {
      const d = PIECES[id], cell = el('works-cell', `<u>${i + 1}</u><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d.icon}"/></svg><span></span>`), list = cell.lastChild as HTMLElement;
      cell.title = d.name; cell.addEventListener('pointerdown', () => { if (works.pick) works.choose(id); });
      this.costs.push(RES.filter(([key]) => d.cost[key]).map(([key, dot, label]) => {
        const e = document.createElement('s'); e.title = label; e.innerHTML = `<i class="${dot}"></i>${d.cost[key]}`; list.append(e); return { e, key, n: d.cost[key] };
      }));
      this.cells.push(cell); row.append(cell);
    });
    this.root.append(info, row, el('works-keys pk', '<span><kbd>A</kbd>colocar</span><span><kbd>X</kbd>desmontar</span><span><kbd>← →</kbd>girar</span><span><kbd>LB RB</kbd>cambiar de pieza</span><span><kbd>B</kbd>salir</span>'), el('works-keys kk', '<span><kbd>Clic</kbd>colocar</span><span><kbd>Clic der.</kbd>desmontar</span><span><kbd>Rueda</kbd>girar</span><span><kbd>Z</kbd>salir</span>'));
    this.root.hidden = true; root.append(this.root);
  }

  /** Handles build-mode keys and refreshes the bar. Returns true while build mode is on. Called once per frame when no panel is open. */
  update(): boolean {
    const g = this.g, I = g.input, w = this.works, able = g.mode === 'fight' && !g.hero.dead && !g.rift.on;
    if (w.pick) {
      if (!able || I.hit('KeyZ') || I.hit('KeyV')) w.choose(null);
      else {
        for (let i = 0; i < IDS.length; i++) if (I.hit('Digit' + (i + 1))) w.choose(IDS[i]);
        if (I.wheel) w.spin(Math.sign(I.wheel));
        if (I.hit('M0')) w.place();
        if (I.hit('M2')) w.salvage();
      }
    } else if (able && I.hit('KeyZ')) {
      if (g.war.near?.owner === 0) w.choose(this.last); else g.hud.toast('Solo puedes construir en un lugar tuyo');
    }
    this.draw();
    return w.pick !== null;
  }

  private draw() {
    const id = this.works.pick;
    if (id !== this.shown) {
      this.root.hidden = !id;
      if (this.shown) this.cells[IDS.indexOf(this.shown)].classList.remove('on');
      if (id) { this.last = id; this.cells[IDS.indexOf(id)].classList.add('on'); this.title.textContent = PIECES[id].name; this.text.textContent = PIECES[id].text; }
      this.shown = id;
    }
    if (!id) return;
    if (this.works.why !== this.shownWhy) this.why.textContent = this.shownWhy = this.works.why;
    const res = this.g.war.res, gold = Math.floor(res.gold), wood = Math.floor(res.wood), iron = Math.floor(res.iron), have = this.have;
    if (gold === have.gold && wood === have.wood && iron === have.iron) return;
    have.gold = gold; have.wood = wood; have.iron = iron;
    for (const list of this.costs) for (const c of list) c.e.classList.toggle('no', have[c.key] < c.n);
  }
}
