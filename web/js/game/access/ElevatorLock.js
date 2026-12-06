/**
 * What the elevator needs, as an ordered list of requirements (Strategy objects), so the elevator
 * never branches on what is missing. Requirements are read live every time.
 */
export class ElevatorLock {
  /**
   * @param {{met: () => boolean, note: string}[]} requirements  `note` is the language key shown while unmet
   */
  constructor(requirements) {
    if (!Array.isArray(requirements)) throw new TypeError('An elevator lock needs a list of requirements');
    for (const entry of requirements) {
      if (typeof entry?.met !== 'function' || typeof entry.note !== 'string') {
        throw new TypeError('A requirement needs met() and a note');
      }
    }
    this.requirements = [...requirements];
  }

  /** Every requirement is met. */
  get open() {
    return this.requirements.every(entry => entry.met());
  }

  /** Language key of the first unmet requirement, or null when open. */
  get missing() {
    return this.requirements.find(entry => !entry.met())?.note ?? null;
  }
}
