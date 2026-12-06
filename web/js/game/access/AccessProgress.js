/**
 * Whether the team has the chapter 3 key card and who took it first. Pure, frozen data; it travels
 * between floors inside the objective's carry state (see FuelKeycardObjective.carryState).
 */
export class AccessProgress {
  static VERSION = 1;

  /**
   * @param {{keycard?: boolean, by?: string|null}} [data]
   */
  constructor({ keycard = false, by = null } = {}) {
    if (typeof keycard !== 'boolean') throw new TypeError('Invalid key card flag');
    if (by !== null && (typeof by !== 'string' || by === '')) throw new TypeError('Invalid key card owner');
    this.keycard = keycard;
    this.by = by;
    Object.freeze(this);
  }

  /** A copy that has the card; the first taker stays on record. */
  withKeycard(playerId) {
    return new AccessProgress({ keycard: true, by: this.by ?? playerId });
  }

  toJSON() {
    return { version: AccessProgress.VERSION, keycard: this.keycard, by: this.by };
  }

  /** @returns {AccessProgress|null} null for anything that is not a saved AccessProgress */
  static fromJSON(data) {
    if (data?.version !== AccessProgress.VERSION) return null;
    try {
      return new AccessProgress(data);
    } catch {
      return null;
    }
  }
}

AccessProgress.NONE = new AccessProgress();
