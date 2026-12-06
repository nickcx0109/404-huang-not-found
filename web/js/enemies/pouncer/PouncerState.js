import { State } from '../../core/State.js';

/**
 * One phase of a Pouncer's attack (State pattern, on the same core StateMachine the game session uses).
 * The machine's context is the Pouncer's link, `{ pouncer, game }`: the zombie itself and the GameContext of
 * the step being played. A state asks the Pouncer to move to another one with `pouncer.go(name)` from `update`,
 * never from `enter` or `exit`.
 */
export class PouncerState extends State {
  /** @param {string} name  the key the Pouncer registers this state under */
  constructor(name) {
    super();
    if (new.target === PouncerState) throw new TypeError('PouncerState is abstract');
    this.name = name;
  }

  /** What the picture shows of this phase: '' for walking, otherwise 'crouch', 'leap', 'pin' or 'recover'. */
  get pose() { return ''; }

  /** Whether a hit that makes the zombie reel takes over from this phase (it slides back and waits). */
  get yieldsToStagger() { return false; }

  /** Called every step a reeling zombie yields to a hit in this phase; may send the Pouncer elsewhere. */
  onStaggered(context) {}
}
