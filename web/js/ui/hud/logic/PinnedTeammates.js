/**
 * DOM-free: which teammates a player should be told to help. A teammate counts while a zombie holds
 * them to the ground (`pinned`); once they lie down (`down`) the team panel's DOWN state takes over,
 * so a downed teammate is left out. The player's own pin is not here: `mates` never holds the local player.
 */
export class PinnedTeammates {
  /** @param {{name: string, down?: boolean, pinned?: boolean}} mate */
  static needsHelp(mate) {
    return Boolean(mate?.pinned) && !mate.down;
  }

  /**
   * Fills `out` with the display names of the pinned teammates, in team order, and returns it.
   * `out` is reused so the per-frame status read allocates nothing.
   * @param {{name: string, down?: boolean, pinned?: boolean}[]} mates
   * @param {string[]} [out]
   */
  static names(mates, out = []) {
    let count = 0;
    for (const mate of mates ?? []) {
      if (PinnedTeammates.needsHelp(mate)) out[count++] = mate.name;
    }
    out.length = count;
    return out;
  }
}
