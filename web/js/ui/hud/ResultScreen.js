import { ScreenWidget } from './ScreenWidget.js';
import { EVENTS } from '../../game/events.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The end of a run (GameOverScreen, VictoryScreen): what the team reached and two ways on.
 * 「重新開始」 (the focused one, also Enter) emits RESTART_REQUESTED, 「回到主畫面」 MENU_REQUESTED;
 * what each means is the running GameMode's business (single player plays the level again at
 * once, online play goes back to the team room or leaves the team).
 */
export class ResultScreen extends ScreenWidget {
  constructor(doc, name, { i18n = I18n.default } = {}) {
    super(doc, name, EVENTS.RESTART_REQUESTED, { i18n });
    const actions = this.part('div', 'hud-result-actions', this.panel);
    actions.appendChild(this.button);
    this.menuButton = this.part('button', 'hud-screen-action hud-result-menu', actions);
    this.menuButton.type = 'button';
  }

  bind(events) {
    super.bind(events);
    this.menuButton.onclick = () => events.emit(EVENTS.MENU_REQUESTED);
  }

  sync(status) {
    super.sync(status);
    if (this.el.hidden) return;
    const label = this.i18n.t('result.menu');
    if (this.menuButton.textContent !== label) this.menuButton.textContent = label;
  }

  static format(status, i18n = I18n.default) {
    return i18n.t('result.summary', { wave: status.wave, kills: status.kills });
  }

  static result(title, status, i18n = I18n.default) {
    return {
      title,
      summary: this.format(status, i18n),
      hint: i18n.t('result.hint'),
      action: i18n.t('result.restart'),
      menu: i18n.t('result.menu'),
    };
  }

  dispose() {
    this.menuButton.onclick = null;
    super.dispose();
  }
}
