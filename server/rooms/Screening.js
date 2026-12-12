import { CHAPTERS } from '../../web/js/level/chapters.js';

/** The longest a team waits for its slowest viewer: the longest opening runs 67 s, plus loading on a slow line. */
export const SCREENING_LIMIT_MS = 150_000;

/** Which cutscene a team watches before a game on a level (Strategy). This one has nothing to show. */
export class Programme {
  /** @returns {string|null} a cutscene name (`web/assets/cutscenes/<name>.json`), or null to begin at once */
  cutsceneFor(level) {
    return null;
  }
}

/** The story's openings: a game that starts on a chapter's first level shows that chapter's cutscene. */
export class ChapterProgramme extends Programme {
  constructor(chapters = CHAPTERS) {
    super();
    this.openings = new Map(chapters.filter(chapter => chapter.opening).map(chapter => [chapter.level, chapter.opening]));
  }

  cutsceneFor(level) {
    return this.openings.get(level) ?? null;
  }
}

/**
 * One showing of one cutscene to one team: who has asked to skip and who has watched it to the end.
 * It is over when everyone asked is one or the other, so one player alone cannot skip it for the rest.
 * Pure: it knows only player ids and the time it is told.
 */
export class Screening {
  #skipped = new Set();
  #watched = new Set();
  #since = null;

  /** @param {string} cutscene  @param {{limitMs?: number}} [options] */
  constructor(cutscene, { limitMs = SCREENING_LIMIT_MS } = {}) {
    this.cutscene = cutscene;
    this.limitMs = limitMs;
  }

  skip(playerId) {
    return Screening.#add(this.#skipped, playerId);
  }

  watched(playerId) {
    return Screening.#add(this.#watched, playerId);
  }

  hasSkipped(playerId) {
    return this.#skipped.has(playerId);
  }

  hasWatched(playerId) {
    return this.#watched.has(playerId);
  }

  /** The player left the team. */
  remove(playerId) {
    this.#skipped.delete(playerId);
    this.#watched.delete(playerId);
  }

  /** @param {string[]} playerIds  who is being waited for; false when that is nobody */
  complete(playerIds) {
    return playerIds.length > 0 && playerIds.every(id => this.hasSkipped(id) || this.hasWatched(id));
  }

  /** Has it run past its limit at `now` (server ms), counting from the first time it was asked? */
  overdue(now) {
    this.#since ??= now;
    return now - this.#since >= this.limitMs;
  }

  /** @returns {boolean} true when the player was not in the set yet */
  static #add(set, playerId) {
    if (set.has(playerId)) return false;
    set.add(playerId);
    return true;
  }
}
