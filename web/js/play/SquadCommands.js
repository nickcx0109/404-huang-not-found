import { EVENTS } from '../game/events.js';
import { SquadChangeRule } from '../bots/SquadChangeRule.js';

/**
 * What the person asks of the single-player AI teammates while a run goes on (G74): one more, one fewer (the
 * pause menu) and, from G74b, follow me / hold here (the G key); from G81 also who the next order is for (T) and go
 * there / pick that up (V, at the shared aim). Each request is checked against SquadChangeRule and the owner's own veto; a change of numbers is
 * also remembered in Settings.aiTeammates, so the next floor and a restart bring as many. Afterwards the HUD is
 * read once, because a paused LocalMode does not read it. Telling them what to do is not a change of numbers: it
 * is left to the squad itself (who is there to tell, whether the game runs).
 */
export class SquadCommands {
  /**
   * @param {EventBus} events
   * @param {{squad: () => LocalSquad|null, session: () => GameSession|null, settings?: Settings|null,
   *   near: () => {x: number, z: number, yaw: number, y?: number}, allowed?: () => boolean, refresh?: () => void}} parts
   *   the first three and `near` are read at each request, because the run behind them is made again on a restart;
   *   `aim` (G81) gives where the person looks ({origin, direction}, as ctx.aim), the running session's shared aim by default
   */
  constructor(events, {
    squad, session, settings = null, near, allowed = () => true, refresh = () => {},
    aim = () => session()?.context?.aim ?? null,
  }) {
    this.disposed = false;
    this._aim = aim;
    this._squad = squad;
    this._session = session;
    this._settings = settings;
    this._allowed = allowed;
    this._refresh = refresh;
    this._unsubscribe = [
      events.on(EVENTS.SQUAD_JOIN_REQUESTED, () => this._change(this._squad(), 'canJoin', mates => mates.join(near()))),
      events.on(EVENTS.SQUAD_LEAVE_REQUESTED, () => this._change(this._squad(), 'canLeave', mates => mates.leave())),
      events.on(EVENTS.SQUAD_ORDER_REQUESTED, () => this._tell(squad => squad.toggleOrder())),
      events.on(EVENTS.SQUAD_ADDRESSEE_REQUESTED, () => this._tell(squad => squad.cycleAddressee())),
      events.on(EVENTS.SQUAD_POINT_REQUESTED, () => this._tell(squad => {
        const where = this._aim();
        if (where) squad.pointAt(where);
      })),
    ];
  }

  _change(squad, rule, act) {
    const session = this._session();
    if (this.disposed || !squad || !session || !this._allowed()) return;
    if (!SquadChangeRule[rule](SquadChangeRule.fromSession(session, squad.size))) return;
    if (!act(squad)) return;
    this._settings?.set('aiTeammates', squad.size);
    this._refresh();
  }

  /**
   * G, T, V: an order, not a change of numbers. The running game's HUD reads it on its next frame, so there is
   * nothing to refresh; who is there to tell and whether the game runs is the squad's own check.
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
