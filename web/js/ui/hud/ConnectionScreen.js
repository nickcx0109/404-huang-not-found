import { ScreenWidget } from './ScreenWidget.js';
import { teamErrorText } from '../../net/teamErrors.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * Online only: covers the game while the connection to the server is down. While NetClient
 * retries it says so; once the team cannot be rejoined (the room is gone, or the game went on
 * without us) it says why and offers the way back to the start screen.
 */
export class ConnectionScreen extends ScreenWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'connection-screen', null, { i18n });
  }

  /** @param {() => void} handler  leave the team and go back to the start screen */
  onLeave(handler) { this.button.onclick = handler; }

  static describe(status, i18n = I18n.default) {
    if (status.connection === 'reconnecting') {
      return {
        title: i18n.t('connection.reconnectingTitle'),
        summary: teamErrorText('reconnecting', i18n),
        hint: i18n.t('connection.reconnectingHint'),
        action: i18n.t('connection.leaveTeam'),
      };
    }
    if (status.connection === 'lost') {
      return {
        title: i18n.t('connection.lostTitle'),
        summary: teamErrorText(status.notice ?? 'connection-lost', i18n),
        hint: i18n.t('connection.lostHint'),
        action: i18n.t('connection.returnToLobby'),
      };
    }
    return null;
  }
}
