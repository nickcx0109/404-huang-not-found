/**
 * Who on a team has said they are ready to play again (after a lost game, the team regroups and
 * the level starts over once everyone is ready). Pure: it knows only player ids.
 */
export class ReadyCheck {
  #ready = new Set();

  /** The player says ready (true) or takes it back (false). */
  set(playerId, ready) {
    if (ready) this.#ready.add(playerId);
    else this.#ready.delete(playerId);
  }

  isReady(playerId) {
    return this.#ready.has(playerId);
  }

  /** The player left, or lost their connection: they are no longer ready. */
  remove(playerId) {
    this.#ready.delete(playerId);
  }

  /** Nobody is ready (a new round of asking). */
  clear() {
    this.#ready.clear();
  }

  /** How many players are ready. */
  get size() {
    return this.#ready.size;
  }

  /**
   * True when every one of `playerIds` is ready, and there is at least one.
   * @param {Iterable<string>} playerIds  everyone on the team now
   */
  complete(playerIds) {
    const team = [...playerIds];
    return team.length > 0 && team.every(id => this.#ready.has(id));
  }
}
