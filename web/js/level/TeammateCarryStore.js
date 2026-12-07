import { CarryOverState } from '../game/CarryOverState.js';

/** The page's sessionStorage, or null where reading it throws (blocked storage, sandboxed frames). */
function pageStorage() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch (error) {
    return null;
  }
}

/**
 * What the AI teammates carry across the page load that changes level (G70b): one CarryOverState (or null for a
 * teammate that carries nothing, e.g. one who was down at the end of a chapter) per AI, in seat order. Like
 * CarryOverStore it names its level, is handed out once and forgotten, and never throws: storage that is
 * missing or broken, or data that is not what `save` wrote, only means the AIs start fresh.
 */
export class TeammateCarryStore {
  static KEY = 'level-flow:teammate-carry';

  /** @param {Storage|null} [storage]  getItem / setItem / removeItem; defaults to sessionStorage */
  constructor(storage = pageStorage()) {
    this.storage = storage;
  }

  /**
   * @param {string} level
   * @param {(CarryOverState|null)[]} states
   * @returns {boolean} whether it was written
   */
  save(level, states) {
    try {
      this.storage.setItem(TeammateCarryStore.KEY, JSON.stringify({ level, states }));
      return true;
    } catch (error) {
      return false;
    }
  }

  /** @returns {(CarryOverState|null)[]|null} the states saved for `level`, removed from storage either way */
  take(level) {
    let text = null;
    try {
      text = this.storage.getItem(TeammateCarryStore.KEY);
      this.storage.removeItem(TeammateCarryStore.KEY);
    } catch (error) {
      return null;
    }
    try {
      const saved = JSON.parse(text);
      if (saved?.level !== level || !Array.isArray(saved.states)) return null;
      return saved.states.map(state => (state === null ? null : CarryOverState.fromJSON(state)));
    } catch (error) {
      return null;
    }
  }
}
