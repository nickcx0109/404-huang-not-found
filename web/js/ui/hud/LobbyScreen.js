import { ScreenWidget } from './ScreenWidget.js';
import { I18n } from '../../i18n/I18n.js';

export class LobbyScreen extends ScreenWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'lobby-screen', null, { i18n });
  }

  onStartClick(handler) { this.button.onclick = handler; }

  static describe(status, i18n = I18n.default) {
    if (status.state !== 'lobby') return null;
    return {
      title: '404 HUANG NOT FOUND',
      summary: status.goal ?? i18n.t('lobby.summary'),
      hint: i18n.t('lobby.hint'),
      action: i18n.t('lobby.action'),
    };
  }
}
