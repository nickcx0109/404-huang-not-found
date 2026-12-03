/** Game states in which the world runs: an unlocked mouse there means the player paused. */
const RUNNING_STATES = new Set(['playing', 'wave-break']);

/**
 * When all sound stops (the AudioContext is suspended). The game pauses while the mouse is not
 * locked, but on the menu, the team room or a result screen the mouse is free and nothing is paused:
 * the music has to go on there. So sound pauses only when the mouse is free while the game runs.
 *
 * Without a `state` getter it keeps the older rule: paused whenever the mouse is free.
 */
export class PausePolicy {
  /** @param {(() => string|null)|null} [state]  the game state (GameSession.state, NetworkedSession.state) */
  constructor(state = null) {
    this.state = state;
  }

  paused(locked) {
    if (locked) return false;
    if (!this.state) return true;
    return RUNNING_STATES.has(this.state());
  }
}
