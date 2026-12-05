/**
 * The team's key card and the elevator as the server last said (`snapshot.access`), shaped like the
 * `accessStatus` of a FuelKeycardObjective so the same views read either one.
 */
export class AccessMirror {
  constructor() {
    this._status = { keycard: false, open: false };
  }

  get accessStatus() { return this._status; }

  /**
   * Takes one snapshot's record; anything that is not `{ keycard: boolean, open: boolean }` changes nothing.
   * @returns {boolean} true when something changed
   */
  apply(record) {
    if (!record || typeof record !== 'object' || typeof record.keycard !== 'boolean' || typeof record.open !== 'boolean') return false;
    const changed = record.keycard !== this._status.keycard || record.open !== this._status.open;
    this._status.keycard = record.keycard;
    this._status.open = record.open;
    return changed;
  }
}
