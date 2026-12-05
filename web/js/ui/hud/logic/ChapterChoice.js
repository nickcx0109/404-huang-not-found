import { ChapterCatalog } from '../../../level/ChapterCatalog.js';
import { I18n } from '../../../i18n/I18n.js';

/**
 * Which chapter the host picked in the online lobby, and how a chapter or a room's level is
 * written. Pure: no DOM. A page on a level outside every chapter (test, mood) selects nothing,
 * so `level` stays the page's level and the developer path keeps working.
 */
export class ChapterChoice {
  #catalog;
  #pageLevel;
  #selected;

  /** @param {ChapterCatalog} [catalog]  @param {string|null} [pageLevel] the page's ?level= */
  constructor(catalog = ChapterCatalog.standard(), pageLevel = null) {
    this.#catalog = catalog;
    this.#pageLevel = pageLevel;
    this.#selected = pageLevel ? catalog.ofLevel(pageLevel) : null;
  }

  get chapters() { return this.#catalog.list(); }

  /** The chosen chapter record, or null. */
  get selected() { return this.#selected; }

  /** The level a created room plays: the chapter's first level, else the page's level, else null. */
  get level() { return this.#selected ? this.#selected.level : this.#pageLevel; }

  /** True when `id` is a chapter (now selected); false leaves the selection unchanged. */
  choose(id) {
    const chapter = this.#catalog.byId(id);
    if (!chapter) return false;
    this.#selected = chapter;
    return true;
  }

  /** 「第 2 章　堅守陣地」 / 「CHAPTER 2 · Hold the Gate」 */
  static label(chapter, i18n = I18n.default) {
    return i18n.t('online.chapter.option', {
      number: i18n.t('chapter.number', { n: chapter.number }),
      title: i18n.t(`chapter.${chapter.id}.title`),
    });
  }

  /** The team room's line for a room level, or '' when the level is no chapter's. */
  static roomLine(level, i18n = I18n.default, catalog = ChapterCatalog.standard()) {
    const chapter = level ? catalog.ofLevel(level) : null;
    return chapter ? i18n.t('team.chapter', { chapter: ChapterChoice.label(chapter, i18n) }) : '';
  }
}
