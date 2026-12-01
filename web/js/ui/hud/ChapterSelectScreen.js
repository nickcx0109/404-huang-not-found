import { MenuScreen } from './MenuScreen.js';
import { ChapterCard } from './menu/ChapterCard.js';
import { I18n } from '../../i18n/I18n.js';

/** Where a chapter's picture is: web/assets/ui/chapter-<id>.jpg. */
const pictureOf = chapter => new URL('../../../assets/ui/chapter-' + chapter.id + '.jpg', import.meta.url).href;

/**
 * Single player: choose a chapter. One ChapterCard per chapter of the catalog, then 「返回」.
 * When the page shows a level that is not where a chapter begins (a test level, an upper floor),
 * one more button plays that level as it is.
 * What choosing does is the caller's business (`onChoose`), so the screen knows nothing about
 * cutscenes or page loads.
 */
export class ChapterSelectScreen extends MenuScreen {
  /**
   * @param {Document} doc
   * @param {object} options
   * @param {ChapterCatalog} options.catalog
   * @param {{has(chapter: object): boolean, ready?: Promise<void>}} [options.openings]  which chapters open with a cutscene
   * @param {string} [options.currentLevel]  the level this page shows
   * @param {(chapter: object) => void} options.onChoose
   * @param {() => void} [options.onPlayCurrent]  plays the loaded level as it is
   * @param {() => void} options.onBack
   * @param {I18n} [options.i18n]
   * @param {(chapter: object) => string} [options.picture]
   */
  constructor(doc, { catalog, openings = null, currentLevel = null, onChoose, onPlayCurrent = null, onBack, i18n = I18n.default, picture = pictureOf }) {
    super(doc, i18n.t('chapters.title'));
    this.el.classList.add('hud-chapters-panel');
    this.i18n = i18n;
    this.openings = openings;
    this.currentLevel = currentLevel;
    this.summary = this.part('p', 'hud-screen-summary');
    const list = this.part('div', 'hud-chapters');
    this.cards = catalog.list().map(chapter => {
      const card = new ChapterCard(doc, chapter, { i18n, picture: picture(chapter), onChoose });
      list.appendChild(card.el);
      return card;
    });
    const actions = this.part('div', 'hud-chapters-actions');
    this.backButton = this.addButton('', onBack, actions, 'hud-net-back-action');
    this.currentButton = null;
    if (onPlayCurrent && currentLevel && !catalog.startsAt(currentLevel)) {
      this.currentButton = this.addButton('', onPlayCurrent, actions, 'hud-net-back-action hud-chapters-current');
    }
    this.retranslate();
    this._unsubscribe.push(i18n.onChange(() => this.retranslate()));
    // The answer about cutscenes comes from the server a moment after the page; show it when it is here.
    openings?.ready?.then(() => this.refresh());
  }

  enter() {
    this.refresh();
    super.enter();
  }

  /** Marks the chapters whose opening cutscene can be played. */
  refresh() {
    for (const card of this.cards) card.setOpening(this.openings?.has(card.chapter) ?? false, this.i18n);
  }

  retranslate() {
    this.setTitle(this.i18n.t('chapters.title'));
    this.summary.textContent = this.i18n.t('chapters.summary');
    for (const card of this.cards) card.retranslate(this.i18n);
    this.backButton.textContent = this.i18n.t('chapters.back');
    if (this.currentButton) this.currentButton.textContent = this.i18n.t('chapters.playCurrent', { level: this.currentLevel });
  }

  dispose() {
    for (const card of this.cards) card.dispose();
    super.dispose();
  }
}
