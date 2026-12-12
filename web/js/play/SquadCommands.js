import { EVENTS } from '../game/events.js';

/**
 * What the person tells the single-player AI teammates while a run goes on: follow me / hold here (the G key,
 * G74b), who the next order is for (T) and go there / pick that up (V, at the shared aim; G81). Each request is
 * checked against the owner's own veto; who is there to tell and whether the game runs is the squad's own check.
 * How many come along is not asked here: that is chosen before the run (G122).
 */
export class SquadCommands {
  /**
   * @param {EventBus} events
   * @param {{squad: () => LocalSquad|null, session: () => GameSession|null, allowed?: () => boolean,
   *   aim?: () => {origin: object, direction: object}|null}} parts
   *   `squad` and `session` are read at each request, because the run behind them is made again on a restart;
   *   `aim` (G81) gives where the person looks (as ctx.aim), the running session's shared aim by default
   */
  constructor(events, {
    squad, session, allowed = () => true, aim = () => session()?.context?.aim ?? null,
  }) {
    this.disposed = false;
    this._aim = aim;
    this._squad = squad;
    this._allowed = allowed;
    this._unsubscribe = [
      events.on(EVENTS.SQUAD_ORDER_REQUESTED, () => this._tell(squad => squad.toggleOrder())),
      events.on(EVENTS.SQUAD_ADDRESSEE_REQUESTED, () => this._tell(squad => squad.cycleAddressee())),
      events.on(EVENTS.SQUAD_POINT_REQUESTED, () => this._tell(squad => {
        const where = this._aim();
        if (where) squad.pointAt(where);
      })),
    ];
  }

  /**
   * G, T, V. The running game's HUD reads the order on its next frame, so there is nothing to refresh.
   */
  _tell(act) {
    const squad = this._squad();
    if (this.disposed || !squad || !this._allowed()) return;
    act(squad);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const unsubscribe of this._unsubscribe) unsubscribe();
    this._unsubscribe = [];
  }
}
