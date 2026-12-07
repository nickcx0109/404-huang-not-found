import { LobbyScreen } from './LobbyScreen.js';
import { SquadLine } from './logic/SquadLine.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The plain start screen of a single-player 「重新開始」 on a level that is no chapter (G81): LobbyScreen's words, with
 * 「帶 N 位 AI 隊友」 after the summary and the G key after the hint, as on the chapter start screen. With no AI it says
 * exactly what LobbyScreen says. LobbyScreen itself is left as it is, because a mate there need not be an AI.
 */
export class SoloLobbyScreen extends LobbyScreen {
  static describe(status, i18n = I18n.default) {
    const description = LobbyScreen.describe(status, i18n);
    if (!description) return null;
    description.summary += SquadLine.suffix(status, i18n);
    description.hint += SquadLine.keyHint(status, i18n);
    return description;
  }
}
