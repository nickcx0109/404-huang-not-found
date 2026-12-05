import { ResultScreen } from './ResultScreen.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The end of the whole story (「全破」): the run won a level whose win finishes the game
 * (PlayerStatus.finale, from Objective.finale; the final boss on the chapter 3 roof). It takes the
 * place of VictoryScreen there: the title, one line of how the story ends, the kills (no wave: the
 * boss fight has none) and the same two ways on as every result screen.
 */
export class GameClearScreen extends ResultScreen {
  constructor(doc, options) {
    super(doc, 'game-clear-screen', options);
    /** How the story ends, between the title and the kills. */
    this.story = this.part('p', 'hud-screen-story', this.panel);
    this.panel.insertBefore?.(this.story, this.summary);
  }

  sync(status) {
    super.sync(status);
    if (this.el.hidden) return;
    const story = this.describe(status).story;
    if (this.story.textContent !== story) this.story.textContent = story;
  }

  /** Kills only: the wave count means nothing on a level without waves. */
  static format(status, i18n = I18n.default) {
    return i18n.t('result.killSummary', { kills: status.kills });
  }

  static describe(status, i18n = I18n.default) {
    if (status.state !== 'victory' || status.finale !== true) return null;
    return { ...this.result(i18n.t('result.gameClear'), status, i18n), story: i18n.t('result.gameClearStory') };
  }
}
