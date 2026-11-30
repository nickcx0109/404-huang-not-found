import { HudWidget } from './HudWidget.js';
import { MenuScreen } from './MenuScreen.js';
import { SettingsScreen } from './SettingsScreen.js';
import { MenuRouter } from './logic/MenuRouter.js';

const ACTIVE_STATES = new Set(['playing', 'wave-break']);

/** Offers local controls while the pointer is unlocked during an active run. */
export class PauseHud extends HudWidget {
  #router = new MenuRouter();
  #active = false;
  #unlocked = false;
  #resume = null;

  constructor(doc, settings, qualityOverride) {
    super(doc, 'pause');
    this.el.classList.add('hud-screen');
    this.el.hidden = true;
    this.attention.pin(true);
    this.pause = new MenuScreen(doc, '暫停');
    const actions = this.pause.part('div', 'hud-menu-actions');
    this.pause.addButton('繼續遊戲', () => this.#resume?.(), actions);
    this.pause.addButton('設定', () => this.#router.go('settings'), actions);
    this.settings = new SettingsScreen(doc, () => this.#router.back(), settings, qualityOverride);
    this.#router.register('pause', this.pause.mount(this.el));
    this.#router.register('settings', this.settings.mount(this.el));
    this.#router.go('pause');
    this.handleKey = event => {
      if (this.el.hidden || event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      this.#router.back();
    };
    doc.addEventListener('keydown', this.handleKey, true);
  }

  onStartClick(handler) { this.#resume = handler; }

  setStartVisible(visible) {
    this.#unlocked = visible;
    this.#refresh();
  }

  sync(status) {
    this.#active = ACTIVE_STATES.has(status.state) && !['reconnecting', 'lost'].includes(status.connection);
    this.#refresh();
  }

  get blocksStart() { return !this.el.hidden; }

  #refresh() {
    const hidden = !(this.#active && this.#unlocked);
    if (hidden === this.el.hidden) return;
    this.el.hidden = hidden;
    if (hidden) this.#router.back();
    else this.pause.focus();
  }

  dispose() {
    this.doc.removeEventListener('keydown', this.handleKey, true);
    this.pause.dispose();
    this.settings.dispose();
    super.dispose();
  }
}
