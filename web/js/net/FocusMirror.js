/** The objective's focus as the server last said (`snapshot.focus`), shaped like Objective.focus for the views. */
export class FocusMirror {
  constructor() { this.focus = null; }

  /** Takes one snapshot's value: a string or null; anything else (undefined: an older server) changes nothing. @returns {boolean} changed */
  apply(value) {
    if (value !== null && typeof value !== 'string') return false;
    const changed = value !== this.focus;
    this.focus = value;
    return changed;
  }
}
