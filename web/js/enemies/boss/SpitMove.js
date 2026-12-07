import { BossMove, clearLine, groundDistance } from './BossMove.js';
import { AcidGlob } from '../../effects/AcidGlob.js';

const GRAVITY = 9.8;

/**
 * The boss rears back for a wind-up, then spits a glob of corrosive acid from its mouth at where the player it
 * chases stood when it began: the glob flies in an arc (`spitFlight` seconds) and leaves an AcidPool there that
 * burns every player standing in it for `spitPoolSeconds`. Used on a player `spitMinRange`..`spitMaxRange`
 * metres away with nothing in between. The warning is the pool's ring on the ground where it will land, so a
 * player who sees it can walk out before the glob arrives.
 *
 * The glob and the pool are effects in `ctx.effects` (like a thrown fire bottle and its fire), so the session
 * moves them, the snapshot lists them and EffectViews draws them, in single player and online alike.
 */
export class SpitMove extends BossMove {
  constructor(rules) {
    super({ kind: 'spit', windup: rules.spitWindup, recover: rules.spitRecover, cooldown: rules.spitCooldown });
    this.minRange = rules.spitMinRange;
    this.maxRange = rules.spitMaxRange;
    this.flight = rules.spitFlight;
    this.radius = rules.spitPoolRadius;
    this.seconds = rules.spitPoolSeconds;
    this.damagePerSecond = rules.spitDamagePerSecond;
    this.toX = 0;
    this.toZ = 0;
    /** The last glob spat (for tests and debugging). */
    this.glob = null;
  }

  reaches(boss, target, ctx) {
    const distance = groundDistance(boss, target);
    return distance >= this.minRange && distance <= this.maxRange && clearLine(boss, target, ctx);
  }

  /** Where the glob will land: where the target stands as the boss rears back. */
  aim(boss, target) {
    this.toX = target.position.x;
    this.toZ = target.position.z;
  }

  /** The mouth: the top of the boss's body, in its centre. */
  mouth(boss, out) {
    out.x = boss.position.x;
    out.y = boss.position.y + (boss.headHeight ?? boss.height);
    out.z = boss.position.z;
    return out;
  }

  strike(boss, ctx) {
    const from = this.mouth(boss, { x: 0, y: 0, z: 0 });
    const t = this.flight;
    // The arc that comes down to the floor (y 0) at the aimed point after `flight` seconds.
    const velocity = { x: (this.toX - from.x) / t, y: (0.5 * GRAVITY * t * t - from.y) / t, z: (this.toZ - from.z) / t };
    this.glob = new AcidGlob({ position: from, velocity, ownerId: boss.id, time: ctx.time }, {
      radius: this.radius, seconds: this.seconds, damagePerSecond: this.damagePerSecond * (boss.damageScale ?? 1),
    });
    ctx.effects.push(this.glob);
  }

  /** The pool's ring where the glob will land; x/z the boss, toX/toZ the landing point, `radius` the pool's. */
  telegraph(boss, out) {
    if (!this.windingUp) return null;
    out.kind = this.kind;
    out.x = boss.position.x;
    out.z = boss.position.z;
    out.toX = this.toX;
    out.toZ = this.toZ;
    out.radius = this.radius;
    out.progress = this.progress;
    return out;
  }
}
