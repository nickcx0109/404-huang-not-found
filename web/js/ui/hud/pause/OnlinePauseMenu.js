import { PauseMenu } from './PauseMenu.js';
import { LeaveTeamEntry } from './LeaveTeamEntry.js';
import { I18n } from '../../../i18n/I18n.js';

/** The online menu: the server keeps running, so it never says the game is paused. */
export class OnlinePauseMenu extends PauseMenu {
  entries() { return [new LeaveTeamEntry()]; }

  get noteKey() { return 'pause.onlineNote'; }

  describe(entered, i18n = I18n.default) {
    return entered
      ? { title: i18n.t('pause.onlineTitle'), resume: i18n.t('pause.onlineResume') }
      : super.describe(entered, i18n);
  }
}
