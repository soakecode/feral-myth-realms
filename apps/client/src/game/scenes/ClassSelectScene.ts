import Phaser from 'phaser';
import { t, getLocale } from '../../i18n/index.js';
import type { I18nKeys } from '../../i18n/es.js';
import { CLASS_DEFINITIONS } from '@fmr/shared';
import type { PlayerClass } from '@fmr/shared';
import type { PlayerSession } from '../../auth/sessionStore.js';
import { saveSession } from '../../auth/sessionStore.js';
import { HeroStage } from '../../ui/heroStage.js';

const CLASS_ORDER: PlayerClass[] = ['stag_druid', 'raven_witch', 'wolf_guardian', 'fox_trickster'];

const CLASS_ROLE_KEYS: Record<PlayerClass, I18nKeys> = {
  stag_druid: 'class_role_support',
  raven_witch: 'class_role_mage',
  wolf_guardian: 'class_role_tank',
  fox_trickster: 'class_role_mobile',
};

const CLASS_NAME_KEYS: Record<PlayerClass, I18nKeys> = {
  stag_druid: 'class_stag_druid',
  raven_witch: 'class_raven_witch',
  wolf_guardian: 'class_wolf_guardian',
  fox_trickster: 'class_fox_trickster',
};

const CLASS_LORE_ES: Record<PlayerClass, string> = {
  stag_druid: 'Guardián de los bosques antiguos. Cierra heridas, enreda al enemigo entre raíces y sostiene la línea cuando todo cae.',
  raven_witch: 'Bruja de la tormenta y el ala negra. Castiga desde lejos con fuego arcano antes de que la horda llegue a tocarla.',
  wolf_guardian: 'Acero de la manada. Aguanta la carga tras su escudo y devuelve cada golpe en el momento justo.',
  fox_trickster: 'Una sombra con dagas. Entra, hiere y desaparece antes de que el enemigo entienda qué le ha alcanzado.',
};

const CLASS_LORE_EN: Record<PlayerClass, string> = {
  stag_druid: 'Warden of the old woods. Mends wounds, binds foes in roots and holds the line when all else falls.',
  raven_witch: 'Witch of storm and black wing. Punishes from afar with arcane fire before the horde can reach her.',
  wolf_guardian: 'Steel of the pack. Takes the charge behind the shield and returns every blow at the right moment.',
  fox_trickster: 'A shadow with daggers. Strikes, wounds and is gone before the enemy knows what hit it.',
};

export class ClassSelectScene extends Phaser.Scene {
  private session!: PlayerSession;
  private selected: PlayerClass = 'stag_druid';
  private stage: HeroStage | null = null;
  private onPopState = () => this.scene.start('MainMenuScene');

  constructor() {
    super({ key: 'ClassSelectScene' });
  }

  init(data: { session: PlayerSession }) {
    this.session = data.session;
    this.selected = data.session.classKey ?? 'stag_druid';
  }

  create() {
    const overlay = document.getElementById('ui-overlay')!;
    overlay.innerHTML = '';
    this.stage?.dispose();
    this.stage = null;
    this.events.once('shutdown', () => {
      this.stage?.dispose();
      this.stage = null;
      window.removeEventListener('popstate', this.onPopState);
    });
    this.pushNavigationState();
    this.render(overlay);
  }

  private pushNavigationState() {
    try {
      window.history.pushState({ fmrScene: 'class-select' }, '', window.location.href);
    } catch {
      // Embedded browsers can block history updates.
    }
    window.addEventListener('popstate', this.onPopState);
  }

  private render(overlay: HTMLElement) {
    const es = getLocale() === 'es';
    const listHtml = CLASS_ORDER.map((key) => `
      <button class="cls ${key === this.selected ? 'on' : ''}" data-class="${key}">
        <span class="nm">${t(CLASS_NAME_KEYS[key])}</span>
        <span class="rl">${t(CLASS_ROLE_KEYS[key])}</span>
      </button>`).join('');

    overlay.innerHTML = `
      <style>
        #class-select{position:absolute;inset:0;overflow:hidden;background:#06080b;color:#e9e2d4;
          font-family:'Cormorant Garamond','Cinzel',Georgia,serif}
        #class-select .stage3d{position:absolute;inset:0}
        #class-select .shade{position:absolute;inset:0;pointer-events:none;background:
          linear-gradient(90deg,rgba(5,7,10,.9) 0%,rgba(5,7,10,.35) 28%,rgba(5,7,10,0) 45%,rgba(5,7,10,0) 58%,rgba(5,7,10,.4) 72%,rgba(5,7,10,.92) 100%),
          linear-gradient(0deg,rgba(5,7,10,.85) 0%,rgba(5,7,10,0) 26%)}
        #class-select .left{position:absolute;left:clamp(20px,5vw,80px);top:50%;transform:translateY(-50%);z-index:2}
        #class-select .eyebrow{font-family:'Cinzel',serif;font-size:11px;letter-spacing:6px;color:#9c8f78;text-transform:uppercase;margin-bottom:22px}
        #class-select .cls{display:flex;flex-direction:column;align-items:flex-start;background:none;border:0;cursor:pointer;
          padding:12px 0 12px 22px;position:relative;text-align:left;transition:padding-left .25s cubic-bezier(.2,.8,.2,1)}
        #class-select .cls::before{content:"";position:absolute;left:0;top:50%;width:12px;height:1px;background:#b9a77f;opacity:.35;transition:width .25s,opacity .25s}
        #class-select .cls .nm{font-family:'Cinzel',serif;font-size:clamp(17px,1.8vw,22px);letter-spacing:.14em;text-transform:uppercase;color:#8c8272;transition:color .2s}
        #class-select .cls .rl{font-size:14px;font-style:italic;color:#6f675b;margin-top:2px}
        #class-select .cls:hover .nm{color:#cfc3a9}
        #class-select .cls.on{padding-left:32px}
        #class-select .cls.on::before{width:22px;opacity:1}
        #class-select .cls.on .nm{color:#f3ead7}
        #class-select .cls.on .rl{color:#b9a77f}
        #class-select .right{position:absolute;right:clamp(20px,5vw,80px);top:50%;transform:translateY(-50%);width:min(330px,34vw);z-index:2}
        #class-select .right h2{margin:0;font-family:'Cinzel',serif;font-weight:700;font-size:clamp(24px,2.6vw,34px);letter-spacing:.08em;color:#f0e6cf}
        #class-select .right .role{font-style:italic;color:#b9a77f;font-size:16px;margin:4px 0 16px}
        #class-select .right p{font-size:17px;line-height:1.5;color:#c4baa8;margin:0 0 22px}
        #class-select .stat{display:grid;grid-template-columns:88px 1fr 34px;align-items:center;gap:10px;margin:8px 0;
          font-family:'Cinzel',serif;font-size:11px;letter-spacing:2px;color:#9c8f78;text-transform:uppercase}
        #class-select .stat i{display:block;height:2px;background:rgba(233,226,212,.12);position:relative}
        #class-select .stat i b{position:absolute;inset:0 auto 0 0;background:#cdb88a;transition:width .5s cubic-bezier(.2,.8,.2,1)}
        #class-select .stat em{font-style:normal;color:#d8cdb6;text-align:right;letter-spacing:0;font-size:12px}
        #class-select .abil{margin-top:22px;border-top:1px solid rgba(185,167,127,.25);padding-top:14px}
        #class-select .abil div{display:flex;gap:12px;align-items:baseline;margin:7px 0;font-size:16px;color:#d6cbb4}
        #class-select .abil kbd{font-family:'Cinzel',serif;font-size:11px;color:#b9a77f;border:1px solid rgba(185,167,127,.45);padding:1px 6px;min-width:12px;text-align:center}
        #class-select .bottom{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 26px);
          display:flex;align-items:center;gap:22px;z-index:2}
        #class-select .go{font-family:'Cinzel',serif;font-size:14px;letter-spacing:.3em;text-transform:uppercase;cursor:pointer;
          color:#f3ead7;background:rgba(10,12,16,.55);border:1px solid #b9a77f;padding:14px 38px;backdrop-filter:blur(3px);
          transition:background .2s,color .2s}
        #class-select .go:hover{background:#d9c79c;color:#14110b}
        #class-select .back{font-family:'Cinzel',serif;font-size:11px;letter-spacing:.3em;text-transform:uppercase;cursor:pointer;
          color:#8c8272;background:none;border:0;padding:8px}
        #class-select .back:hover{color:#d8cdb6}
        #class-select .hint{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 86px);
          font-size:13px;font-style:italic;color:#6f675b;z-index:2;white-space:nowrap}
        @media (max-width:820px){
          #class-select .shade{background:linear-gradient(0deg,rgba(5,7,10,.96) 0%,rgba(5,7,10,.82) 44%,rgba(5,7,10,0) 66%),
            linear-gradient(180deg,rgba(5,7,10,.85) 0%,rgba(5,7,10,0) 18%)}
          #class-select .left{top:calc(env(safe-area-inset-top,0px) + 12px);left:0;right:0;transform:none;display:flex;overflow-x:auto;gap:4px;padding:0 12px}
          #class-select .eyebrow{display:none}
          #class-select .cls{padding:8px 10px;flex:0 0 auto}
          #class-select .cls::before{display:none}
          #class-select .cls.on{padding-left:10px;border-bottom:1px solid #b9a77f}
          #class-select .cls .nm{font-size:13px}
          #class-select .cls .rl{display:none}
          #class-select .right{top:auto;bottom:calc(env(safe-area-inset-bottom,0px) + 84px);left:20px;right:20px;width:auto;transform:none}
          #class-select .right p{font-size:15px;margin-bottom:12px}
          #class-select .abil{display:none}
          #class-select .hint{display:none}
        }
      </style>
      <div id="class-select">
        <div class="stage3d" id="class-stage"></div>
        <div class="shade"></div>
        <div class="left">
          <div class="eyebrow">${es ? 'Elige tu héroe' : 'Choose your hero'}</div>
          ${listHtml}
        </div>
        <div class="right" id="class-info"></div>
        <div class="hint">${es ? 'Arrastra para girar al personaje' : 'Drag to turn the hero'}</div>
        <div class="bottom">
          <button class="back" id="btn-back">${t('auth_back')}</button>
          <button class="go" id="btn-confirm">${t('btn_confirm_class')}</button>
        </div>
      </div>
    `;

    const host = document.getElementById('class-stage');
    if (host) this.stage = new HeroStage(host, { classKey: this.selected, heroX: 0, dragRotate: true });
    this.renderInfo();

    overlay.querySelectorAll<HTMLElement>('.cls').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selected = btn.dataset.class as PlayerClass;
        overlay.querySelectorAll('.cls').forEach((c) => c.classList.toggle('on', c === btn));
        this.stage?.setClass(this.selected);
        this.renderInfo();
      });
    });

    document.getElementById('btn-confirm')?.addEventListener('click', () => {
      const updatedSession = { ...this.session, classKey: this.selected };
      saveSession(updatedSession);
      this.scene.start('LobbyScene', { session: updatedSession });
    });

    document.getElementById('btn-back')?.addEventListener('click', () => {
      this.scene.start('MainMenuScene');
    });
  }

  private renderInfo() {
    const el = document.getElementById('class-info');
    if (!el) return;
    const es = getLocale() === 'es';
    const def = CLASS_DEFINITIONS[this.selected];
    const st = def.stats;
    const bar = (label: string, v: number, max: number) =>
      `<div class="stat"><span>${label}</span><i><b style="width:${Math.min(100, (v / max) * 100).toFixed(0)}%"></b></i><em>${v}</em></div>`;
    const abil = (['q', 'e', 'r'] as const)
      .map((k) => def.abilities[k])
      .filter(Boolean)
      .map((a) => `<div><kbd>${a.key.toUpperCase()}</kbd>${es ? a.nameEs : a.nameEn}</div>`)
      .join('');
    el.innerHTML = `
      <h2>${t(CLASS_NAME_KEYS[this.selected])}</h2>
      <div class="role">${t(CLASS_ROLE_KEYS[this.selected])}</div>
      <p>${(es ? CLASS_LORE_ES : CLASS_LORE_EN)[this.selected]}</p>
      ${bar(es ? 'Vida' : 'Health', st.maxHp, 200)}
      ${bar(es ? 'Daño' : 'Damage', st.attackDamage, 30)}
      ${bar(es ? 'Velocidad' : 'Speed', st.moveSpeed, 220)}
      ${bar(es ? 'Alcance' : 'Reach', st.attackRange, 320)}
      <div class="abil">${abil}</div>`;
  }

  shutdown() {
    window.removeEventListener('popstate', this.onPopState);
    document.getElementById('ui-overlay')!.innerHTML = '';
  }
}
