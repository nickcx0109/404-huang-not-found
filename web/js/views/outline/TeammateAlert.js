/**
 * Whether a teammate's body gets the red "needs help" outline: while they are down waiting for a revive,
 * or held to the ground by a pouncer. It goes away once they are revived or freed. Reads a teammate record
 * as RemotePlayerViews gets it (a snapshot player online, a LocalSquad pose in single player). No three.js.
 */
export class TeammateAlert {
  /** @param {{downed?: boolean, pinned?: boolean}|null|undefined} record */
  needsHelp(record) {
    return Boolean(record?.downed || record?.pinned);
  }
}
