import { I18n } from '../../../i18n/I18n.js';

/** The words 「帶 N 位 AI 隊友」 that the single-player start screens add to their summary line (G74). */
export class SquadLine {
  /** How many AI teammates come along: in single player every teammate is one. */
  static count(status) {
    return status.mates?.length ?? 0;
  }

  /** What to put after the summary: nothing for 0, else a separator and the count. */
  static suffix(status, i18n = I18n.default) {
    const n = SquadLine.count(status);
    if (n === 0) return '';
    return '　·　' + (n === 1 ? i18n.t('solo.squad.one') : i18n.t('solo.squad.many', { n }));
  }
}
