import { BossObjective } from './BossObjective.js';
import { EVENTS } from '../events.js';
import { ElevatorLock } from '../access/ElevatorLock.js';
import { Huang } from '../rescue/Huang.js';
import { HuangRoute } from '../rescue/HuangRoute.js';
import { LaunchCall } from '../rescue/LaunchCall.js';

/**
 * Chapter 3 roof with the story's ending (docs/story/final-boss.md): the boss fight of BossObjective, then
 * Huang slides out where the boss fell, gets up, walks to the rocket, and a player launches it with him.
 */
export class RescueObjective extends BossObjective {
  /**
   * @param {object} [data]  as BossObjective, plus:
   * @param {string} [data.huang='huang_launch']  marker Huang walks to and waits at (its yaw, degrees, is his facing there)
   * @param {string} [data.launch='launch_pad']  marker players press E at (its r is the reach)
   * @param {string} [data.escortLine='status.rescue.escort']  @param {string} [data.launchLine='status.rescue.launch']
   * @param {{markers?: object[]}} [level]  the level, for its markers
   */
  constructor(data = {}, level = {}) {
    super(data, level);
    const { huang = 'huang_launch', launch = 'launch_pad',
      escortLine = 'status.rescue.escort', launchLine = 'status.rescue.launch' } = data;
    this.huangMarker = BossObjective.marker(level, huang, 'Huang');
    this.launchMarker = BossObjective.marker(level, launch, 'launch');
    this._escortLine = String(escortLine);
    this._launchLine = String(launchLine);
    this.huang = new Huang();
    /** True once a player has launched the rocket; the win follows on the next step. */
    this.launched = false;
    this.launchCall = new LaunchCall(this.launchMarker.id, this.launchMarker, {
      radius: this.launchMarker.r ?? 0,
      active: () => this.defeated && !this.launched,
      lock: new ElevatorLock([{ met: () => this.huang.arrived, note: 'prompt.launch.waitHuang' }]),
      onLaunch: (player, ctx) => this.launch(player.id, ctx),
    });
    this._parts = [this.launchCall];
  }

  /** The rocket is launched. */
  get complete() { return this.launched; }

  get statusLine() {
    if (!this.defeated) return super.statusLine;
    return this.huang.arrived ? this._launchLine : this._escortLine;
  }

  /** Read once when the session is built, so the launch spot exists (inactive) from the start. */
  get interactions() { return this._parts; }

  /** Huang as { state, x, z, yaw, rise }, for the views and the snapshots. */
  get huangStatus() { return this.huang.status; }

  update(dt, session) {
    if (!this.defeated) {
      super.update(dt, session);
      return;
    }
    this.huang.update(dt);
    if (this.launched) session.win();
  }

  /** The boss fell: Huang comes out where it lay and walks to the rocket. The game goes on. */
  bossDown(session) {
    const x = this.boss.position.x;
    const z = this.boss.position.z;
    const goal = this.huangMarker;
    const route = HuangRoute.plan(session.context.pathFinder ?? null, { x, z }, goal);
    this.huang.emerge({ x, z }, route, (goal.yaw ?? 0) * Math.PI / 180);
    session.context.events.emit(EVENTS.HUANG_RESCUED, { x, z });
  }

  /** A player pressed E at the launch spot with Huang there; the win follows in the next update. */
  launch(playerId, ctx) {
    this.launched = true;
    ctx.events.emit(EVENTS.ROCKET_LAUNCHED, { ownerId: playerId });
  }

  /** After the boss: where Huang is heading beside the rocket, then the launch spot once he waits there. */
  focusMarker() {
    if (!this.defeated) return super.focusMarker();
    if (this.launched) return null;
    return this.huang.arrived ? this.launchMarker : this.huangMarker;
  }
}
