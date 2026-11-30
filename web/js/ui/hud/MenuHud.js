import { HudWidget } from './HudWidget.js';
import { MenuScreen } from './MenuScreen.js';
import { MainMenuScreen } from './MainMenuScreen.js';
import { SettingsScreen } from './SettingsScreen.js';
import { MenuRouter } from './logic/MenuRouter.js';

/** Hosts the registered pre-game menu states in one HUD overlay. */
export class MenuHud extends HudWidget {
  #router = new MenuRouter();
  #screens = new Map();
  #start = null;

  constructor(doc, multiplayer = null, { openMultiplayer = false, settings, qualityOverride } = {}) {
    super(doc, 'menu');
    this.el.className += ' hud-screen';
    this.el.hidden = true;
    this.attention.pin(true);

    const back = () => this.back();
    const actions = [
      { label: '單人模式', activate: () => this.#start?.() },
      { label: '多人模式', activate: () => this.go('multiplayer') },
      { label: '設定', activate: () => this.go('settings') },
    ];
    this.register('main', new MainMenuScreen(doc, actions));
    this.register('settings', new SettingsScreen(doc, back, settings, qualityOverride));
    if (multiplayer) {
      multiplayer.onBack(back);
    } else {
      multiplayer = new MenuScreen(doc, '多人模式');
      multiplayer.part('p', 'hud-screen-summary').textContent = '目前未設定多人連線伺服器';
      multiplayer.addButton('返回', back);
    }
    this.register('multiplayer', multiplayer);

    this.go('main');
    if (openMultiplayer) this.go('multiplayer');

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
