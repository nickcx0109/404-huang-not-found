import { MenuScreen } from './MenuScreen.js';
import { TeammatePicker } from './menu/TeammatePicker.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * Single player, before the story starts (G70): how many AI teammates come along, then 「開始」 or 「返回」.
 * What starting does is the caller's business (`onStart`), so the screen knows nothing about chapters.
 */
export class SoloSetupScreen extends MenuScreen {
  /**
   * @param {Document} doc
   * @param {{settings: Settings, onStart: () => void, onBack: () => void, i18n?: I18n}} options
   */
  constructor(doc, { settings, onStart, onBack, i18n = I18n.default }) {
    super(doc, i18n.t('menu.solo'));
    this.i18n = i18n;
    this.picker = new TeammatePicker(doc, settings, { i18n });
    this.el.appendChild(this.picker.el);
    this.startButton = this.addButton('', onStart);
    this.backButton = this.addButton('', onBack, this.el, 'hud-net-back-action');
    this.retranslate();
    this._unsubscribe.push(i18n.onChange(() => this.retranslate()));
  }

  /** The settings may have changed elsewhere; Enter on 「開始」 right away starts as it always did. */
  enter() {
    this.picker.refresh();
    this.el.hidden = false;
    this.startButton.focus({ preventScroll: true });
  }

  /** Left and right walk the three counts; anywhere else the arrow keys are the menu's. Esc is left to the menu. */
  onKey(event) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return false;
    const buttons = [...this.picker.buttons.values()];
    const current = buttons.indexOf(this.doc.activeElement);
    if (current < 0) return false;
    buttons[(current + step + buttons.length) % buttons.length].focus({ preventScroll: true });
    return true;
  }

  retranslate() {
    this.setTitle(this.i18n.t('menu.solo'));
    this.startButton.textContent = this.i18n.t('chapters.begin');
    this.backButton.textContent = this.i18n.t('menu.back');
  }

  dispose() {
    this.picker.dispose();
    super.dispose();
  }
}
