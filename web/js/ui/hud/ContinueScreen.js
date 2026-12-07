import { LobbyScreen } from './LobbyScreen.js';
import { SquadLine } from './logic/SquadLine.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The start screen after walking to another level: the player keeps what they had (CarryOverState),
 * so it only asks for the click that locks the mouse again. Anywhere on the screen counts.
 */
export class ContinueScreen extends LobbyScreen {
  /** The whole screen takes the click; the button's click bubbles up to it, so it is not bound twice. */
  onStartClick(handler) {
    this.el.onclick = handler;
  }

  static describe(status, i18n = I18n.default) {
    if (status.state !== 'lobby') return null;
    return {
      title: i18n.t('continue.title'),
      summary: i18n.t(status.goal ?? 'lobby.summary') + SquadLine.suffix(status, i18n),
      hint: i18n.t('continue.hint'),
      action: i18n.t('continue.action'),
    };
  }

  dispose() {
    this.el.onclick = null;
    super.dispose();
  }
}
