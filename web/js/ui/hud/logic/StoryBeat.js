/**
 * One story moment the HUD announces once when its value goes up (a key card taken, an elevator
 * unlocked, a boss phase reached). `read` pulls the value out of a PlayerStatus; `line` is the
 * language key of the card text.
 */
export class StoryBeat {
  /**
   * @param {{id: string, line: string, read: (status: object) => (boolean|number|null|undefined)}} spec
   */
  constructor({ id, line, read } = {}) {
    if (typeof id !== 'string' || id === '') throw new TypeError('A story beat needs an id');
    if (typeof line !== 'string' || line === '') throw new TypeError('A story beat needs a line key');
    if (typeof read !== 'function') throw new TypeError('A story beat needs a read function');
    this.id = id;
    this.line = line;
    this.read = read;
  }

  /** True when `current` is greater than `previous` (false becomes true counts as 0 becoming 1). */
  static rose(previous, current) {
    return Number(current) > Number(previous);
  }
}
