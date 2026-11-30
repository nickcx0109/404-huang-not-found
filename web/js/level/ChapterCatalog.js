import { CHAPTERS } from './chapters.js';

/**
 * The chapters a player can choose from, as a registry: a new chapter is one more record
 * (chapters.js), no screen has to change.
 */
export class ChapterCatalog {
  #chapters = [];

  /** The story's chapters. */
  static standard() {
    const catalog = new ChapterCatalog();
    for (const chapter of CHAPTERS) catalog.register(chapter);
    return catalog;
  }

  /** @param {{id: string, number: number, level: string, levels?: string[], opening?: string|null}} chapter */
  register(chapter) {
    if (!chapter?.id || !chapter.level) throw new Error('A chapter needs an id and a level');
    if (this.byId(chapter.id)) throw new Error('Duplicate chapter: ' + chapter.id);
    const levels = chapter.levels?.length ? [...chapter.levels] : [chapter.level];
    if (!levels.includes(chapter.level)) throw new Error('Chapter ' + chapter.id + ' does not list its own first level');
    this.#chapters.push(Object.freeze({ opening: null, ...chapter, levels: Object.freeze(levels) }));
    return this;
  }

  /** Every chapter, in story order. */
  list() {
    return [...this.#chapters].sort((a, b) => a.number - b.number);
  }

  byId(id) {
    return this.#chapters.find(chapter => chapter.id === id) ?? null;
  }

  /** The chapter a level belongs to (any of its levels), or null for a level outside the story. */
  ofLevel(level) {
    return this.#chapters.find(chapter => chapter.levels.includes(level)) ?? null;
  }

  /** True when `level` is where some chapter begins. */
  startsAt(level) {
    return this.#chapters.some(chapter => chapter.level === level);
  }
}
