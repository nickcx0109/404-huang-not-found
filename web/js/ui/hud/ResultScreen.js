import { ScreenWidget } from './ScreenWidget.js';
import { EVENTS } from '../../game/events.js';
import { I18n } from '../../i18n/I18n.js';

export class ResultScreen extends ScreenWidget {
  constructor(doc, name, { i18n = I18n.default } = {}) {
    super(doc, name, EVENTS.RESTART_REQUESTED, { i18n });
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
    };
  }
}
