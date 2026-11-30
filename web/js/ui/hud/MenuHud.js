import { HudWidget } from './HudWidget.js';
import { MenuScreen } from './MenuScreen.js';
import { MainMenuScreen } from './MainMenuScreen.js';
import { ProfileScreen } from './ProfileScreen.js';
import { SettingsScreen } from './SettingsScreen.js';
import { MenuRouter } from './logic/MenuRouter.js';
import { I18n } from '../../i18n/I18n.js';

/** Hosts the registered pre-game menu states in one HUD overlay. */
export class MenuHud extends HudWidget {
  #router = new MenuRouter();
  #screens = new Map();
  #start = null;

  constructor(doc, multiplayer = null, { openMultiplayer = false, settings, qualityOverride, i18n = I18n.default, profile = null } = {}) {
    super(doc, 'menu');
    this.el.className += ' hud-screen';
    this.el.hidden = true;
    this.attention.pin(true);
    this.i18n = i18n;
    this.profile = profile;

    const back = () => this.back();
    const actions = [
      { id: 'solo', labelKey: 'menu.solo', label: '單人模式', activate: () => this.#start?.() },
      { id: 'multiplayer', labelKey: 'menu.multiplayer', label: '多人模式', activate: () => this.go('multiplayer') },
      { id: 'settings', labelKey: 'menu.settings', label: '設定', activate: () => this.go('settings') },
    ];
    if (profile) {
      this.register('profile', new ProfileScreen(doc, profile, () => this.#router.replace('main'), { i18n }));
    }
    this.register('main', new MainMenuScreen(doc, actions, { i18n, profile }));
    this.register('settings', new SettingsScreen(doc, back, settings, qualityOverride, { i18n }));
    if (multiplayer) {
      multiplayer.onBack(back);
    } else {
      multiplayer = new MenuScreen(doc, i18n.t('menu.multiplayer'));
      const summary = multiplayer.part('p', 'hud-screen-summary');
      summary.textContent = i18n.t('menu.noServer');
      const backBtn = multiplayer.addButton(i18n.t('menu.back'), back);
      this._unsubscribe.push(i18n.onChange(() => {
        multiplayer.setTitle(i18n.t('menu.multiplayer'));
        summary.textContent = i18n.t('menu.noServer');
        backBtn.textContent = i18n.t('menu.back');
      }));
    }
    this.register('multiplayer', multiplayer);

    if (openMultiplayer) {
      this.go('main');
      this.go('multiplayer');
    } else if (profile && !profile.hasName) {
      this.go('profile');
    } else {
      this.go('main');
    }

    this.handleKey = event => {
      if (this.el.hidden || event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.back();
        return;
      }
      if (event.target?.matches?.('input[type="range"], select')) return;
      const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      event.stopPropagation();
      this.#screens.get(this.#router.current).focus(step);
    };
    doc.addEventListener?.('keydown', this.handleKey, true);
  }

  register(id, screen) {
    this.#router.register(id, screen);
    this.#screens.set(id, screen.mount(this.el));
  }

  go(id) { return this.#router.go(id); }

  back() {
    if (this.#screens.get(this.#router.current)?.blocksBack) return false;
    return this.#router.back();
  }

  onStartClick(handler) { this.#start = handler; }

  get blocksStart() { return !this.el.hidden; }

  sync(status) {
    const wasHidden = this.el.hidden;
    this.el.hidden = status.state !== 'lobby';
    if (this.el.hidden) return;
    const screen = this.#screens.get(this.#router.current);
    screen.sync(status);
    if (wasHidden) screen.focus();
  }

  dispose() {
    this.doc.removeEventListener?.('keydown', this.handleKey, true);
    for (const screen of this.#screens.values()) screen.dispose();
    super.dispose();
  }
}
