/**
 * How the page plays once gameplay is on (`?play=1`): a Strategy the App asks every frame.
 * `LocalMode` runs a GameSession in the browser (single player, the behaviour before G8e);
 * `OnlineMode` draws what a server's GameSession sends and only predicts the local player's
 * movement. App, the level flow and the restart key talk to this interface only.
 *
 * DOM-free: subclasses that touch the page live in web/js/play/.
 */
export class GameMode {
  constructor() {
    if (new.target === GameMode) throw new TypeError('GameMode is abstract');
  }

  /** Whether the local PlayerController may walk this frame. */
  get canMove() {
    return false;
  }

  /** Whether the result screen is up and RESTART / Enter would do something. */
  get canRestart() {
    return false;
  }

  /** The pointer was locked: begin playing if this mode starts on a click. */
  start() {}

  /**
   * Once per animation frame, after the local player moved.
   * @param {number} dt  seconds, already clamped by App
   * @param {boolean} locked  whether the pointer is locked (the player is at the controls)
   */
  frame(dt, locked) {}

  /** True while level exits and obstacles must not react to the E key. */
  blocksLevelFlow() {
    return false;
  }

  /**
   * What the local player takes along when the level flow loads another level (a CarryOverState),
   * or null when this mode keeps nothing. Online play never changes level, so it keeps the default.
   */
  carryOver() {
    return null;
  }

  /**
   * What the level's objective takes along when the level flow loads another level of the chapter
   * (Objective.carryState: plain JSON, e.g. how much fuel is in the lift), or null for nothing.
   */
  objectiveCarry() {
    return null;
  }

  /**
   * What the AI teammates take along when the level flow loads another level (G70b): one CarryOverState or null
   * per AI, in seat order; null for none. Only single player has AI teammates.
   */
  teammateCarry() {
    return null;
  }

  /**
   * The run's stats so far (a RunTally, G98) for the level flow to take to the next floor, or null for none.
   * Online play keeps them on the server, so it keeps the default.
   */
  runStats() {
    return null;
  }

  /**
   * What lies on the ground of the floors already left, this one included (a GroundMemory, B45), for the level
   * flow to take to the next floor, or null for none. Online play keeps it on the server, so it keeps the default.
   */
  groundCarry() {
    return null;
  }

  /**
   * Called when the page is unloading (reload, navigation, tab close) rather than switching modes
   * in-place. Defaults to `dispose()`; online play overrides it to close the socket without
   * leaving the team so the server holds the seat for a rejoin.
   */
  unload() {
    this.dispose();
  }

  dispose() {}
}
