import { HudWidget } from './HudWidget.js';
import { MenuScreen } from './MenuScreen.js';
import { SettingsScreen } from './SettingsScreen.js';
import { MenuRouter } from './logic/MenuRouter.js';
import { FocusRing } from './menu/FocusRing.js';
import { I18n } from '../../i18n/I18n.js';
import { PauseMenu } from './pause/PauseMenu.js';
import { PauseEntryList } from './pause/PauseEntryList.js';

const ACTIVE_STATES = new Set(['playing', 'wave-break']);
const CONTROL_TAGS = new Set(['button', 'input', 'select', 'textarea', 'a', 'label', 'summary']);

/**
 * Offers local controls while the pointer is unlocked during an active run.
 * Before the player has been at the controls of this run (an online game that began while they
 * were still on the hero select) it reads 「遊戲開始／進入遊戲」; after that it is the pause it was.
 * Its extra entries and words come from a PauseMenu (LocalPauseMenu, OnlinePauseMenu).
 */
export class PauseHud extends HudWidget {
  #router = new MenuRouter();
  #active = false;
  #unlocked = false;
  /** True once the mouse was locked while this run was active. */
  #entered = false;
  #resume = null;
  /** The key of the note shown now (PauseMenu#noteFor of the latest status). */
  #noteKey = null;
  #unsubscribe = [];

  constructor(doc, settings, qualityOverride, { i18n = I18n.default, menu = new PauseMenu() } = {}) {
    super(doc, 'pause');
    this.i18n = i18n;
    this.menu = menu;
    this.el.classList.add('hud-screen');
    this.el.hidden = true;
    this.attention.pin(true);
    this.#noteKey = menu.noteKey;
    this.pause = new MenuScreen(doc, i18n.t('pause.readyTitle'));
    this.note = this.pause.part('p', 'hud-screen-summary hud-pause-note');
    this.note.hidden = true;
    const actions = this.pause.part('div', 'hud-menu-actions');
    this.resumeButton = this.pause.addButton(i18n.t('pause.enter'), () => this.#resume?.(), actions);
    this.settingsButton = this.pause.addButton(i18n.t('pause.settings'), () => this.#router.go('settings'), actions);
    this.exits = new PauseEntryList(this.pause, menu.entries(), { i18n });
    this.settings = new SettingsScreen(doc, () => this.#router.back(), settings, qualityOverride, { i18n });
    this.#router.register('pause', this.pause.mount(this.el));
    this.#router.register('settings', this.settings.mount(this.el));
    this.#router.go('pause');

    this.#unsubscribe.push(i18n.onChange(() => this.retranslate()));

    const screens = { pause: this.pause, settings: this.settings };
    this.handleKey = event => {
      if (this.el.hidden || event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.#router.back();
        return;
      }
      // Tab and the arrow keys walk the screen that shows, as they do in the main menu.
      const step = FocusRing.stepFor(event);
      if (!step) return;
      event.preventDefault();
      event.stopPropagation();
      screens[this.#router.current].focus(step);
    };
    doc.addEventListener('keydown', this.handleKey, true);
    // The layer covers the canvas, so a click on its empty part must take the mouse back like the resume button.
    this.el.addEventListener('click', event => {
      if (this.#router.current === 'pause' && PauseHud.clickResumes(event.target, this.el)) this.#resume?.();
    });
    this.retranslate();
  }

  /** True when a click on `target` (inside `root`) is not on a control of the menu, so it counts as 「resume」. */
  static clickResumes(target, root) {
    for (let node = target; node && node !== root; node = node.parentElement) {
      if (CONTROL_TAGS.has(String(node.tagName ?? node.tag ?? '').toLowerCase())) return false;
    }
    return true;
  }

  bind(events) { this.exits.bind(events); }

  retranslate() {
    const text = this.menu.describe(this.#entered, this.i18n);
    this.pause.setTitle(text.title);
    this.resumeButton.textContent = text.resume;
    this.settingsButton.textContent = this.i18n.t('pause.settings');
    this.exits.retranslate();
    this.#writeNote(this.#noteKey);
  }

  #writeNote(key) {
    const note = key ? this.i18n.t(key) : '';
    this.note.textContent = note;
    this.note.hidden = !note;
  }

  /** The words of the first screen: a pause for a player who was playing, a start for one who was not yet. */
  static describe(entered, i18n = I18n.default) {
    return new PauseMenu().describe(entered, i18n);
  }

  onStartClick(handler) { this.#resume = handler; }

  setStartVisible(visible) {
    this.#unlocked = visible;
    this.#refresh();
  }

  sync(status) {
    this.#active = ACTIVE_STATES.has(status.state) && !['reconnecting', 'lost'].includes(status.connection);
    if (this.#active && this.doc.pointerLockElement && !this.#entered) {
      this.#entered = true;
      this.retranslate();
    }
    this.exits.refresh(status);
    const noteKey = this.menu.noteFor(status);
    if (noteKey !== this.#noteKey) {
      this.#noteKey = noteKey;
      this.#writeNote(noteKey);
    }
    this.#refresh();
  }

  get blocksStart() { return !this.el.hidden; }

  /** True while this layer is on screen asking the player to take the mouse back. */
  get offersResume() { return !this.el.hidden; }

  #refresh() {
    const hidden = !(this.#active && this.#unlocked);
    if (hidden === this.el.hidden) return;
    this.el.hidden = hidden;
    if (hidden) this.#router.back();
    else this.pause.focus();
  }

  dispose() {
    this.doc.removeEventListener('keydown', this.handleKey, true);
    for (const unsub of this.#unsubscribe) unsub?.();
    this.exits.dispose();
    this.pause.dispose();
    this.settings.dispose();
    super.dispose();
  }
}
