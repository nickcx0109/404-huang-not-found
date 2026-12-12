import { CHAPTERS } from './chapters.js';

/** Selectable run starts, including every floor listed by the story's chapter data. */
export class StartLevels {
  constructor(chapters = CHAPTERS) {
    this.entries = chapters.flatMap(chapter => (chapter.levels ?? [chapter.level])
      .map(level => Object.freeze({ level, chapter })));
    this.ids = new Set(this.entries.map(entry => entry.level));
  }

  has(level) { return this.ids.has(level); }
  list() { return [...this.entries]; }
}
