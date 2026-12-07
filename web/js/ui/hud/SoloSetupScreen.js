import { MenuScreen } from './MenuScreen.js';
import { SoloHeroPicker } from './menu/SoloHeroPicker.js';
import { SkillPicker } from './menu/SkillPicker.js';
import { TeammatePicker } from './menu/TeammatePicker.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * Single player, before the story starts (G70, G73, G74): which hero you play, how many AI teammates come along, how well they play, then
 * 「開始」 or 「返回」.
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
    this.el.classList?.add('hud-solo-setup');
    this.heroes = new SoloHeroPicker(doc, settings, { i18n });
    this.el.appendChild(this.heroes.el);
    this.picker = new TeammatePicker(doc, settings, { i18n });
    this.el.appendChild(this.picker.el);
    this.skill = new SkillPicker(doc, settings, { i18n });
    this.el.appendChild(this.skill.el);
    this.startButton = this.addButton('', onStart);
    this.backButton = this.addButton('', onBack, this.el, 'hud-net-back-action');
    this.retranslate();
    this._unsubscribe.push(i18n.onChange(() => this.retranslate()));
  }

  /** The settings may have changed elsewhere; Enter on 「開始」 right away starts as it always did. */
  enter() {
    this.heroes.refresh();
    this.picker.refresh();
    this.skill.refresh();
    this.el.hidden = false;
    this.startButton.focus({ preventScroll: true });
  }

  /** The rows of buttons the arrow keys walk, top to bottom; 「不選角色」 (G81) sits alone under the hero cards. */
  get rows() {
    return [this.heroes.buttons, [this.heroes.clearButton], [...this.picker.buttons.values()], [...this.skill.buttons.values()]];
  }

  /** Left and right walk the row the focus is on; anywhere else the arrow keys are the menu's. Esc is left to the menu. */
  onKey(event) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return false;
    const row = this.rows.find(buttons => buttons.includes(this.doc.activeElement));
    if (!row) return false;
    const current = row.indexOf(this.doc.activeElement);
    row[(current + step + row.length) % row.length].focus({ preventScroll: true });
    return true;
  }

  retranslate() {
    this.setTitle(this.i18n.t('menu.solo'));
    this.heroes?.retranslate();
    this.picker?.retranslate();
    this.skill?.retranslate();
    this.startButton.textContent = this.i18n.t('chapters.begin');
    this.backButton.textContent = this.i18n.t('menu.back');
  }

  dispose() {
    this.heroes.dispose();
    this.picker.dispose();
    this.skill.dispose();
    super.dispose();
  }
}
