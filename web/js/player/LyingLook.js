/** How far (degrees) the look may turn around where the player lay down, for a player who is down. Same as DownedView's default. */
export const DOWNED_LOOK = Object.freeze({ yawRange: 90, pitchRange: 25 });
/** Held to the ground by a zombie: the pitch is the same, but the yaw is free, to turn all the way round to the Pouncer. */
export const PINNED_LOOK = Object.freeze({ yawRange: Infinity, pitchRange: 25 });

/**
 * Decides whether the local player's view lies on the floor, and how far the mouse may turn it there:
 * down or dead (DOWNED_LOOK), or pinned by a zombie (PINNED_LOOK); standing, neither. A strategy for
 * DownedCamera, so DownedView and DownedCamera never ask "which of the two is it". Pure logic, no DOM.
 */
export class LyingLook {
  /** @param {{downed: () => boolean, pinned: () => boolean}} cause  down or dead / held by a zombie */
  constructor({ downed, pinned }) {
    this.downed = downed;
    this.pinned = pinned;
  }

  get lying() {
    return this.downed() || this.pinned();
  }

  /** The look range while lying: downed wins (a pin ends when the player goes down); null standing. */
  get range() {
    if (this.downed()) return DOWNED_LOOK;
    return this.pinned() ? PINNED_LOOK : null;
  }
}
