import { ContinueScreen } from './ContinueScreen.js';
import { SquadLine } from './logic/SquadLine.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The start screen of a chapter chosen in the menu, after its level (and maybe its cutscene) has
 * loaded: the chapter's name and goal, and the one click the browser needs before it gives the
 * game the mouse. Anywhere on the screen counts, as on ContinueScreen.
 */
export class ChapterStartScreen extends ContinueScreen {
  /** @param {Document} doc  @param {{id: string, number: number}} chapter */
  constructor(doc, chapter, { i18n = I18n.default } = {}) {
    super(doc, { i18n });
    this.chapter = chapter;
    this.el.classList.add('hud-chapter-start');
  }

  /** The words for a chapter, as plain text. */
  static describeChapter(status, chapter, i18n = I18n.default) {
    if (status.state !== 'lobby') return null;
    return {
      title: i18n.t('chapter.number', { n: chapter.number }) + '　' + i18n.t('chapter.' + chapter.id + '.title'),
      summary: i18n.t('chapter.' + chapter.id + '.goal') + SquadLine.suffix(status, i18n),
      hint: i18n.t('lobby.hint') + SquadLine.keyHint(status, i18n),
      action: i18n.t('chapters.begin'),
    };
  }

  describe(status) {
    return ChapterStartScreen.describeChapter(status, this.chapter, this.i18n);
  }
}
