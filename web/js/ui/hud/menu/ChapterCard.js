/**
 * One chapter in the chapter select: a picture from the game, 「第 1 章」, the chapter's name, its
 * goal in one line and 「開始」. The whole card is a button; 「開始」 is the label that says so.
 * A tag says when the chapter opens with a cutscene.
 */
export class ChapterCard {
  /**
   * @param {Document} doc
   * @param {{id: string, number: number}} chapter
   * @param {{i18n: I18n, picture: string, onChoose: (chapter: object) => void}} options  picture: the image address
   */
  constructor(doc, chapter, { i18n, picture, onChoose }) {
    this.chapter = chapter;
    this.opening = false;
    const node = (tag, className, parent) => {
      const child = doc.createElement(tag);
      child.className = className;
      parent?.appendChild(child);
      return child;
    };
    this.el = node('button', 'hud-chapter');
    this.el.type = 'button';
    this.el.onclick = () => onChoose(chapter);
    // What the mouse is over becomes the focused card, so only one card is lit.
    this.el.addEventListener?.('pointerenter', () => this.el.focus?.({ preventScroll: true }));
    this.picture = node('img', 'hud-chapter__picture', this.el);
    this.picture.alt = '';
    this.picture.decoding = 'async';
    this.picture.src = picture;
    const words = node('span', 'hud-chapter__words', this.el);
    this.number = node('span', 'hud-chapter__number', words);
    this.title = node('span', 'hud-chapter__title', words);
    this.goal = node('span', 'hud-chapter__goal', words);
    this.tag = node('span', 'hud-chapter__tag', words);
    this.action = node('span', 'hud-chapter__action', words);
    this.retranslate(i18n);
  }

  /** The words on a card, as plain text. */
  static describe(chapter, i18n, { opening = false } = {}) {
    return {
      number: i18n.t('chapter.number', { n: chapter.number }),
      title: i18n.t('chapter.' + chapter.id + '.title'),
      goal: i18n.t('chapter.' + chapter.id + '.goal'),
      tag: opening ? i18n.t('chapters.withOpening') : '',
      action: i18n.t('chapters.begin'),
    };
  }

  /** @param {boolean} opening  whether the chapter starts with a cutscene that can be played */
  setOpening(opening, i18n) {
    this.opening = Boolean(opening);
    this.retranslate(i18n);
  }

  retranslate(i18n) {
    const text = ChapterCard.describe(this.chapter, i18n, { opening: this.opening });
    this.number.textContent = text.number;
    this.title.textContent = text.title;
    this.goal.textContent = text.goal;
    this.tag.textContent = text.tag;
    this.tag.hidden = !text.tag;
    this.action.textContent = text.action;
  }

  dispose() {
    this.el.onclick = null;
  }
}
