import { GroundMemory } from '../pickups/GroundMemory.js';

/** The page's sessionStorage, or null where reading it throws (blocked storage, sandboxed frames). */
function pageStorage() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch (error) {
    return null;
  }
}

/**
 * Keeps what lies on the ground of each floor already left (a GroundMemory, B45) in sessionStorage across the page
 * load that changes floor, the way RunStatsStore keeps the run's stats. `save` names the level it is meant for;
 * `take` hands it out once, only on that level, and forgets it, so a restart or a later reload deals every floor
 * afresh. Storage that is missing, full or broken only means nothing is remembered: nothing here throws.
 */
export class GroundCarryStore {
  static KEY = 'level-flow:ground';

  /** @param {Storage|null} [storage]  getItem / setItem / removeItem; defaults to sessionStorage */
  constructor(storage = pageStorage()) {
    this.storage = storage;
  }

  /** @returns {boolean} whether it was written */
  save(level, memory) {
    try {
      this.storage.setItem(GroundCarryStore.KEY, JSON.stringify({ level, memory }));
      return true;
    } catch (error) {
      return false;
    }
  }

  /** @returns {GroundMemory|null} the memory saved for `level`, removed from storage either way */
  take(level) {
    let text = null;
    try {
      text = this.storage.getItem(GroundCarryStore.KEY);
      this.storage.removeItem(GroundCarryStore.KEY);
    } catch (error) {
      return null;
    }
    try {
      const saved = JSON.parse(text);
      return saved?.level === level ? GroundMemory.fromJSON(saved.memory) : null;
    } catch (error) {
      return null;
    }
  }
}
