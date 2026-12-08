import { ChapterCatalog } from './ChapterCatalog.js';

/**
 * The order of the story: which chapter comes after the one a level belongs to. The victory screen
 * asks it whether to offer 「下一章」, single player and the server ask it where that leads.
 * Pure logic over a ChapterCatalog; a level outside the story has no next chapter.
 */
export class ChapterProgression {
  /** @param {ChapterCatalog} [catalog] */
  constructor(catalog = ChapterCatalog.standard()) {
    this.catalog = catalog;
  }

  /** The chapter `level` belongs to, or null. */
  chapterOf(level) {
    return this.catalog.ofLevel(level);
  }

  /** Where the story begins: its first chapter, or null for an empty catalog. */
  first() {
    return this.catalog.list()[0] ?? null;
  }

  /** The chapter after the one `level` belongs to, or null for the last chapter and levels outside the story. */
  next(level) {
    const chapter = this.chapterOf(level);
    if (!chapter) return null;
    const chapters = this.catalog.list();
    return chapters[chapters.indexOf(chapter) + 1] ?? null;
  }
}
