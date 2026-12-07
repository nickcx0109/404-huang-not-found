/**
 * When single-player AI teammates may join or leave a running game (G74): only while it runs (not in the lobby,
 * not on a result screen), never while anyone is down or pinned — so dismissing a downed AI and calling a fresh
 * one is never a way to heal it, and nobody standing over a downed person is taken away — and within 0..max.
 * The caller adds its own vetoes (a chapter cutscene, leaving for the next chapter).
 */
export class SquadChangeRule {
  /** The session states in which the game is running. */
  static ACTIVE = Object.freeze(['playing', 'wave-break']);

  /** @param {{state: string, count: number, anyoneDown: boolean, max?: number}} situation */
  static canJoin({ state, count, anyoneDown, max = 2 }) {
    return SquadChangeRule.ACTIVE.includes(state) && count < max && !anyoneDown;
  }

  /** @param {{state: string, count: number, anyoneDown: boolean}} situation */
  static canLeave({ state, count, anyoneDown }) {
    return SquadChangeRule.ACTIVE.includes(state) && count > 0 && !anyoneDown;
  }

  /** The situation as the HUD's PlayerStatus tells it (the pause menu's buttons read this). */
  static fromStatus(status) {
    const mates = status.mates ?? [];
    return {
      state: status.state, count: mates.length,
      anyoneDown: Boolean(status.down || status.pinned || mates.some(mate => mate.down || mate.pinned)),
    };
  }

  /** The situation as the running GameSession tells it; `count` is how many AIs are seated. */
  static fromSession(session, count) {
    const { players } = session.context;
    return {
      state: session.state, count,
      anyoneDown: players.some(player => !player.damageable.alive || player.downed || player.pinned),
    };
  }
}
