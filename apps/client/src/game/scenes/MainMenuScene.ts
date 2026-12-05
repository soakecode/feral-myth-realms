import Phaser from 'phaser';
import { t, setLocale, getLocale } from '../../i18n/index.js';
import { clearSession, loadSession } from '../../auth/sessionStore.js';
import { HeroStage } from '../../ui/heroStage.js';

function escapeHtml(v: string): string {
  return v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

export class MainMenuScene extends Phaser.Scene {
  private stage: HeroStage | null = null;

  constructor() {
    super({ key: 'MainMenuScene' });
  }

  create() {
    const overlay = document.getElementById('ui-overlay')!;
    overlay.innerHTML = '';
    this.stage?.dispose();
    this.stage = null;
    this.events.once('shutdown', () => { this.stage?.dispose(); this.stage = null; });
    try {
      window.history.replaceState({ fmrScene: 'main-menu' }, '', window.location.href);
    } catch {
      // Embedded browsers can block history updates.
    }

    const session = loadSession();

    overlay.innerHTML = `
      <style>
        #main-menu{position:absolute;inset:0;overflow:hidden;background:#06080b;color:#e9e2d4;
          font-family:'Cormorant Garamond','Cinzel',Georgia,serif}
        #main-menu .stage3d{position:absolute;inset:0}
        #main-menu .shade{position:absolute;inset:0;pointer-events:none;background:
          linear-gradient(90deg,rgba(5,7,10,.92) 0%,rgba(5,7,10,.72) 30%,rgba(5,7,10,0) 62%),
          linear-gradient(0deg,rgba(5,7,10,.9) 0%,rgba(5,7,10,0) 30%),
          radial-gradient(ellipse at 50% 50%,transparent 55%,rgba(0,0,0,.6) 100%)}
        #main-menu .grain{position:absolute;inset:0;pointer-events:none;opacity:.06;mix-blend-mode:overlay;
          background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")}
        #main-menu .col{position:absolute;left:clamp(24px,7vw,110px);top:50%;transform:translateY(-50%);
          width:min(440px,86vw);z-index:2}
        #main-menu .eyebrow{font-family:'Cinzel',serif;font-size:11px;letter-spacing:6px;color:#9c8f78;
          text-transform:uppercase;opacity:0;animation:in .9s ease-out .2s forwards}
        #main-menu h1{margin:14px 0 0;font-family:'Cinzel',serif;font-weight:700;line-height:.95;
          font-size:clamp(44px,7.2vw,92px);letter-spacing:.06em;color:#efe7d6;
          text-shadow:0 2px 30px rgba(0,0,0,.8);opacity:0;animation:in 1.2s cubic-bezier(.16,.84,.24,1) .35s forwards}
        #main-menu h1 small{display:block;margin-top:10px;font-size:.3em;letter-spacing:.9em;color:#b9a77f;font-weight:600}
        #main-menu .rule{width:72px;height:1px;margin:26px 0 22px;background:#b9a77f;opacity:0;animation:in 1s ease-out .7s forwards}
        #main-menu .tag{font-size:clamp(16px,1.9vw,20px);font-style:italic;color:#bdb3a1;margin:0 0 34px;
          opacity:0;animation:in 1s ease-out .85s forwards}
        #main-menu nav{display:flex;flex-direction:column;align-items:flex-start;gap:2px;opacity:0;animation:in 1s ease-out 1s forwards}
        #main-menu nav button{position:relative;background:none;border:0;padding:11px 0 11px 26px;cursor:pointer;
          font-family:'Cinzel',serif;font-size:clamp(15px,1.6vw,18px);letter-spacing:.22em;text-transform:uppercase;
          color:#a59a86;transition:color .2s ease,padding-left .25s cubic-bezier(.2,.8,.2,1)}
        #main-menu nav button::before{content:"";position:absolute;left:0;top:50%;width:14px;height:1px;background:#b9a77f;
          transform:scaleX(.4);transform-origin:left;opacity:.5;transition:transform .25s ease,opacity .25s ease}
        #main-menu nav button:hover,#main-menu nav button:focus-visible{color:#f3ead7;padding-left:34px;outline:none}
        #main-menu nav button:hover::before,#main-menu nav button:focus-visible::before{transform:scaleX(1.6);opacity:1}
        #main-menu nav button.primary{color:#efe2bf}
        #main-menu nav button.quiet{font-size:12px;color:#7d7466}
        #main-menu .who{margin-top:30px;font-size:14px;color:#8f8676;opacity:0;animation:in 1s ease-out 1.15s forwards}
        #main-menu .who b{color:#d8c9a4;font-weight:600}
        #main-menu .locale{position:absolute;top:18px;right:22px;z-index:3;display:flex;gap:14px;font-family:'Cinzel',serif}
        #main-menu .locale button{background:none;border:0;cursor:pointer;font:inherit;font-size:11px;letter-spacing:3px;color:#7d7466;padding:4px 0}
        #main-menu .locale button.active{color:#e3d4ae;border-bottom:1px solid #b9a77f}
        #main-menu .version{position:absolute;bottom:14px;right:22px;font-family:'Cinzel',serif;font-size:10px;letter-spacing:3px;color:rgba(233,226,212,.28);z-index:3}
        @keyframes in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
        @media (max-width:720px){
          #main-menu .shade{background:linear-gradient(0deg,rgba(5,7,10,.96) 0%,rgba(5,7,10,.75) 48%,rgba(5,7,10,.1) 75%)}
          #main-menu .col{top:auto;bottom:calc(env(safe-area-inset-bottom,0px) + 28px);transform:none}
          #main-menu .tag{margin-bottom:20px}
        }
        @media (prefers-reduced-motion:reduce){#main-menu *{animation-duration:.01ms!important}}
      </style>
      <div id="main-menu">
        <div class="stage3d" id="menu-stage"></div>
        <div class="shade"></div>
        <div class="grain"></div>
        <div class="locale">
          <button class="${getLocale() === 'es' ? 'active' : ''}" id="btn-locale-es">ES</button>
          <button class="${getLocale() === 'en' ? 'active' : ''}" id="btn-locale-en">EN</button>
        </div>
        <div class="col">
          <div class="eyebrow">${getLocale() === 'es' ? 'Supervivencia · Reino · Asedio' : 'Survival · Kingdom · Siege'}</div>
          <h1>Feral Myth<small>Realms</small></h1>
          <div class="rule"></div>
          <p class="tag">${t('menu_subtitle')}</p>
          <nav>
            <button class="primary" id="btn-guest">${session ? (getLocale() === 'es' ? 'Continuar' : 'Continue') : t('btn_play_guest')}</button>
            ${session?.mode === 'guest' ? `<button id="btn-change-guest">${getLocale() === 'es' ? 'Cambiar invitado' : 'Change guest'}</button>` : ''}
            <button id="btn-login">${t('btn_login')} / ${t('btn_register')}</button>
            ${session?.mode === 'registered' ? `<button class="quiet" id="btn-logout">${t('btn_logout')}</button>` : ''}
          </nav>
          ${session ? `<div class="who">${session.mode === 'registered'
            ? `${t('auth_logged_as')} <b>${escapeHtml(session.displayName ?? session.alias)}</b>`
            : `${t('auth_guest_as')} <b>${escapeHtml(session.alias)}</b>`}</div>` : ''}
        </div>
        <span class="version">v0.2</span>
      </div>
    `;

    const stageHost = document.getElementById('menu-stage');
    if (stageHost) {
      const wide = window.innerWidth / Math.max(1, window.innerHeight) > 1.1;
      this.stage = new HeroStage(stageHost, { classKey: session?.classKey ?? 'wolf_guardian', heroX: wide ? 52 : 0 });
    }

    document.getElementById('btn-locale-es')?.addEventListener('click', () => { setLocale('es'); this.scene.restart(); });
    document.getElementById('btn-locale-en')?.addEventListener('click', () => { setLocale('en'); this.scene.restart(); });
    document.getElementById('btn-guest')?.addEventListener('click', () => {
      if (session) this.scene.start('LobbyScene', { session });
      else this.scene.start('AuthScene', { mode: 'guest' });
    });
    document.getElementById('btn-change-guest')?.addEventListener('click', () => {
      clearSession();
      this.scene.start('AuthScene', { mode: 'guest' });
    });
    document.getElementById('btn-login')?.addEventListener('click', () => this.scene.start('AuthScene', { mode: 'login' }));
    document.getElementById('btn-logout')?.addEventListener('click', async () => {
      const { signOut } = await import('../../auth/supabaseClient.js');
      await signOut();
      clearSession();
      this.scene.restart();
    });
  }

  shutdown() {
    document.getElementById('ui-overlay')!.innerHTML = '';
  }
}
