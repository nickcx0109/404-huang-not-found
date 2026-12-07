import { HudWidget } from './HudWidget.js';
import { SquadLine } from './logic/SquadLine.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The chapter's name and goal, shown for a few seconds when the player arrives by winning the
 * chapter before. It takes the place of the start screen and blocks nothing: the click-through
 * layer lets presses reach the page, the first key or click starts the run (ChainStart), and the
 * name and goal fade away by themselves (CSS animation). One small line, 「按任意鍵開始」, stays until
 * the run starts; while the card is up the status line's 「點一下開始」 is hidden (hud.css), since a key
 * starts the run here. Only drawn while the run waits to start.
 */
export class ChapterTitleCard extends HudWidget {
  /** @param {Document} doc  @param {{id: string, number: number}} chapter */
  constructor(doc, chapter, { i18n = I18n.default } = {}) {
    super(doc, 'chapter-card');
    this.chapter = chapter;
    this.i18n = i18n;
    this.el.hidden = true;
    const body = this.part('div', 'hud-chapter-card__body');
    this.number = this.part('div', 'hud-chapter-card__number', body);
    this.title = this.part('div', 'hud-chapter-card__title', body);
    this.goal = this.part('div', 'hud-chapter-card__goal', body);
    this.hint = this.part('div', 'hud-chapter-card__hint');
    this._text = '';
    this._unsubscribe.push(i18n.onChange(() => {
      this._text = '';
      if (this._lastStatus) this.sync(this._lastStatus);
    }));
  }

  /**
   * The words for a chapter while the run waits to start, else null. Single player only, so every mate is an AI
   * teammate: the goal ends with 「帶 N 位 AI 隊友」 and the hint with the G key, as on ChapterStartScreen (G81).
   */
  static describe(status, chapter, i18n = I18n.default) {
    if (status.state !== 'lobby') return null;
    return {
      number: i18n.t('chapter.number', { n: chapter.number }),
      title: i18n.t('chapter.' + chapter.id + '.title'),
      goal: i18n.t('chapter.' + chapter.id + '.goal') + SquadLine.suffix(status, i18n),
      hint: i18n.t('chapters.anyKey') + SquadLine.keyHint(status, i18n),
    };
  }

  /** While it shows, the plain 「CLICK TO START」 layer stays away (SurvivalHud.setStartVisible). */
  get blocksStart() {
    return !this.el.hidden;
  }

  sync(status) {
    this._lastStatus = status;
    const description = ChapterTitleCard.describe(status, this.chapter, this.i18n);
    this.el.hidden = description === null;
    if (!description) return;
    const text = JSON.stringify(description);
    if (text === this._text) return;
    this._text = text;
    this.number.textContent = description.number;
    this.title.textContent = description.title;
    this.goal.textContent = description.goal;
    this.hint.textContent = description.hint;
  }
}
