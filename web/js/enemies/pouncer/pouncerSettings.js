/**
 * The numbers of the Pouncer (撲擊者): a lean zombie that keeps its distance, crouches, then leaps at a player
 * and pins them to the ground. Metres, seconds, health points. Frozen so a test or a level cannot change them.
 */
export const POUNCER_SETTINGS = Object.freeze({
  health: 45,
  /** Walking speed while it stalks (a little under a Walker, so it can be outrun). */
  speed: 4.6,
  /** Damage of one claw while it holds a player down (scaled by Difficulty like any melee damage). */
  pinDamage: 4,
  /** Seconds between two claws on a pinned player: 8 damage per second. */
  pinInterval: 0.5,
  /**
   * A leap starts only from this far away (metres): not closer than `leapMin`, not further than `leapMax`.
   * Closer than `leapMin` it backs off to keep its distance; cornered (it cannot back off) it leaps from
   * `corneredMin` on.
   */
  leapMin: 6,
  leapMax: 14,
  corneredMin: 2,
  /** The crouch before a leap: the readable warning. */
  crouchSeconds: 0.8,
  /** Speed in the air (m/s) and how high the arc rises at its top, for the picture. */
  leapSpeed: 13,
  leapPeak: 1.1,
  /** Obstacles up to this high (sandbags, low barricades) it flies over; anything higher stops the leap. */
  leapClearance: 1,
  /** How close (beyond the two body radii) it has to be to the player in the air to catch them. */
  catchReach: 0.4,
  /** After a miss or after being thrown off: how long it lies recovering, and the wait before the next crouch. */
  recoverSeconds: 1.4,
  cooldownSeconds: 4,
  /** A pinned player gets free by themselves after this long (single player must not soft-lock). */
  escapeSeconds: 4,
  /** Damage taken while pinning that knocks the Pouncer off its victim. */
  shakeOffDamage: 20,
  /** Metres it is thrown back from the victim when it lets go. */
  throwBack: 1.5,
  /** After being freed a player cannot be pinned again for this long. */
  graceSeconds: 1.5,
});
