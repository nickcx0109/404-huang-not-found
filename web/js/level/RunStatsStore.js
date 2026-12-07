import { RunTally } from '../game/stats/RunTally.js';

/** The page's sessionStorage, or null where reading it throws (blocked storage, sandboxed frames). */
function pageStorage() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch (error) {
    return null;
  }
}

/**
 * Keeps the run's stats (a RunTally, G98) in sessionStorage across the page load that changes floor or chapter,
 * the way CarryOverStore keeps what the player carries. `save` names the level it is meant for; `take` hands it
 * out once, only on that level, and forgets it, so a restart or a later reload starts a fresh tally. Storage that
 * is missing, full or broken only means the tally is not carried: nothing here throws.
 */
export class RunStatsStore {
  static KEY = 'level-flow:run-stats';

  /** @param {Storage|null} [storage]  getItem / setItem / removeItem; defaults to sessionStorage */
  constructor(storage = pageStorage()) {
    this.storage = storage;
  }

  /** @returns {boolean} whether it was written */
  save(level, tally) {
    try {
      this.storage.setItem(RunStatsStore.KEY, JSON.stringify({ level, tally }));
      return true;
    } catch (error) {
      return false;
    }
  }

  /** @returns {RunTally|null} the tally saved for `level`, removed from storage either way */
  take(level) {
    let text = null;
    try {
      text = this.storage.getItem(RunStatsStore.KEY);
      this.storage.removeItem(RunStatsStore.KEY);
    } catch (error) {
      return null;
    }
    try {
      const saved = JSON.parse(text);
      return saved?.level === level ? RunTally.fromJSON(saved.tally) : null;
    } catch (error) {
      return null;
    }
  }
}
