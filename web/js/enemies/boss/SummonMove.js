import { BossMove, standing } from './BossMove.js';
import { EVENTS } from '../../game/events.js';
import { FreeSpots } from '../../game/FreeSpots.js';

/** How close (metres, centre to centre) a summoned zombie may appear to any standing player. */
const PLAYER_CLEARANCE = 3;
/** Metres kept clear past the edge of the boss's body. */
const BODY_CLEARANCE = 1;

/**
 * The boss stops and roars for a long wind-up, then calls a horde: `summonCount` small zombies
 * (`phaseTwoSummonCount` in phase 2), `summonNearShare` of them on a ring around the player it chases and the
 * rest at the level's zombie spawn areas; `summonRunnerShare` of them are runners, the rest walkers. Usable at
 * any distance. It never brings the field above `summonCap` enemies besides itself, and does not start at all
 * while the field is full.
 *
 * The zombies are asked for with ENEMY_SPAWN_REQUESTED, which the session answers (single player and server
 * alike), the way a blow is asked for with DAMAGE_REQUESTED: the move never sees the session.
 *
 * Its first use comes `summonOpening` seconds after the boss could first pick a move (the end of its entrance);
 * after that its cooldown, scaled by the phase, as for every move.
 */
export class SummonMove extends BossMove {
  static WALKER = 'walker';
  static RUNNER = 'runner';

  constructor(rules) {
    super({ kind: 'summon', windup: rules.summonWindup, recover: rules.summonRecover, cooldown: rules.summonCooldown });
    this.opening = rules.summonOpening;
    this.count = rules.summonCount;
    this.phaseTwoCount = rules.phaseTwoSummonCount;
    this.cap = rules.summonCap;
    this.runnerShare = rules.summonRunnerShare;
    this.nearShare = rules.summonNearShare;
    this.ringMin = rules.summonRingMin;
    this.ringMax = rules.summonRingMax;
    this.radius = rules.summonRadius;
    /** The zombies the last summon brought (for tests and debugging); cleared on the next summon. */
    this.summoned = [];
    this._spot = { x: 0, y: 0, z: 0 };
  }

  reset() {
    super.reset();
    this.summoned?.splice(0);
  }

  /** The first time it is asked (once the entrance is over) it only starts its opening clock. */
  canStart(boss, target, ctx) {
    if (this.readyAt === -Infinity) this.readyAt = ctx.time + this.opening;
    return super.canStart(boss, target, ctx);
  }

  /** Any distance, as long as the field has room for at least one more. */
  reaches(boss, target, ctx) {
    return this.room(boss, ctx) > 0;
  }

  /** How many small zombies this summon would bring now: its phase's number, cut to what the cap leaves. */
  due(boss, ctx) {
    return Math.max(0, Math.min(boss.phase === 2 ? this.phaseTwoCount : this.count, this.room(boss, ctx)));
  }

  /** How many more enemies besides the boss the field can take. */
  room(boss, ctx) {
    let alive = 0;
    for (const enemy of ctx.enemies ?? []) if (enemy !== boss && enemy.active && enemy.damageable?.alive) alive++;
    return this.cap - alive;
  }

  /** Whether zombie number `index` (from 0) of a summon is a runner: the runners are spread through the batch. */
  runnerAt(index) {
    return Math.floor((index + 1) * this.runnerShare) > Math.floor(index * this.runnerShare);
  }

  strike(boss, ctx) {
    this.summoned.length = 0;
    const count = this.due(boss, ctx);
    const target = standing(this.target) ? this.target : null;
    const near = target ? Math.round(count * this.nearShare) : 0;
    for (let index = 0; index < count; index++) {
      const placed = (index < near && this.nearPoint(boss, target, ctx)) || FreeSpots.inSpawnArea(ctx, this._spot);
      if (!placed) continue;
      const request = { type: this.runnerAt(index) ? SummonMove.RUNNER : SummonMove.WALKER,
        x: this._spot.x, y: 0, z: this._spot.z, sourceId: boss.id, enemy: null };
      ctx.events.emit(EVENTS.ENEMY_SPAWN_REQUESTED, request);
      if (request.enemy) this.summoned.push(request.enemy);
    }
  }

  /** A free point on the ring around `target`, clear of every standing player and of the boss's body. */
  nearPoint(boss, target, ctx) {
    const body = (boss.hitRadius ?? boss.radius) + BODY_CLEARANCE;
    return FreeSpots.onRing(ctx, target.position.x, target.position.z, this.ringMin, this.ringMax, this._spot, (x, z) => {
      if (Math.hypot(x - boss.position.x, z - boss.position.z) < body) return false;
      for (const player of ctx.players) {
        if (standing(player) && Math.hypot(x - player.position.x, z - player.position.z) < PLAYER_CLEARANCE) return false;
      }
      return true;
    });
  }

  /** A ring of `summonRadius` around the boss while it roars (x/z and toX/toZ are both the boss). */
  telegraph(boss, out) {
    if (!this.windingUp) return null;
    out.kind = this.kind;
    out.x = out.toX = boss.position.x;
    out.z = out.toZ = boss.position.z;
    out.radius = this.radius;
    out.progress = this.progress;
    return out;
  }
}
