/**
 * The store ChapterAdvance saves into when the person wins a chapter (G70b): it keeps the AI teammates' state
 * next to the person's. The teammates go first and a failure there never costs the person their own carry.
 */
export class PartyCarryStore {
  /**
   * @param {{save(level: string, state: object): boolean}} person  a CarryOverStore
   * @param {{save(level: string, states: object[]): boolean}} mates  a TeammateCarryStore
   * @param {() => (object|null)[]} captureMates  what the teammates carry now (LocalSquad#carry)
   */
  constructor(person, mates, captureMates) {
    this.person = person;
    this.mates = mates;
    this.captureMates = captureMates;
  }

  /**
   * @param {string} level
   * @param {object|null} state  the person's CarryOverState; null when they carry nothing (down at the end of the
   *   chapter): the teammates are saved all the same
   * @returns {boolean} whether the person's state was written
   */
  save(level, state) {
    try {
      const states = this.captureMates();
      if (states.length > 0) this.mates.save(level, states);
    } catch (error) {
      // the person's own state is saved all the same
    }
    return state ? this.person.save(level, state) : false;
  }
}
