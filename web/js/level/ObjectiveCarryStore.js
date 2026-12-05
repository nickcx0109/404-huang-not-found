/** The page's sessionStorage, or null where reading it throws (blocked storage, sandboxed frames). */
function pageStorage() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch (error) {
    return null;
  }
}

/**
 * Keeps what a level's objective carries (Objective.carryState: plain JSON, e.g. the fuel run)
 * in sessionStorage across the page load that changes level. Like CarryOverStore: `save` names the
 * level it is meant for; `take` hands it out once, only on that level, and forgets it, so a restart
 * or a later reload starts fresh. Storage that is missing, full or broken only means the state is
 * not carried: nothing here throws.
 */
export class ObjectiveCarryStore {
  static KEY = 'level-flow:objective';

  /** @param {Storage|null} [storage]  getItem / setItem / removeItem; defaults to sessionStorage */
  constructor(storage = pageStorage()) {
    this.storage = storage;
  }

  /** @returns {boolean} whether it was written */
  save(level, state) {
    try {
      this.storage.setItem(ObjectiveCarryStore.KEY, JSON.stringify({ level, state }));
      return true;
    } catch (error) {
      return false;
    }
  }

  /** @returns {object|null} the state saved for `level`, removed from storage either way */
  take(level) {
    let text = null;
    try {
      text = this.storage.getItem(ObjectiveCarryStore.KEY);
      this.storage.removeItem(ObjectiveCarryStore.KEY);
    } catch (error) {
      return null;
    }
    try {
      const saved = JSON.parse(text);
      const state = saved?.level === level ? saved.state : null;
      return state !== null && typeof state === 'object' && !Array.isArray(state) ? state : null;
    } catch (error) {
      return null;
    }
  }
}
