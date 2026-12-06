import { BossMove, clearLine, standing } from './BossMove.js';

/**
 * The boss rises for a long wind-up, then hits the ground where it stands: every standing player within
 * the radius (measured to the edge of their body, like Exploder's blast) and with no wall in between is hurt.
 */
export class SlamMove extends BossMove {
  constructor(rules) {
    super({ kind: 'slam', windup: rules.slamWindup, recover: rules.slamRecover, cooldown: rules.slamCooldown });
    this.damage = rules.slamDamage;
    this.radius = rules.slamRadius;
    this.trigger = rules.slamTrigger;
  }

  reaches(boss, target, ctx) {
    return Math.hypot(target.position.x - boss.position.x, target.position.z - boss.position.z) <= this.trigger
      && clearLine(boss, target, ctx);
  }

  strike(boss, ctx) {
    for (const player of ctx.players) {
      if (!standing(player)) continue;
      const distance = Math.hypot(player.position.x - boss.position.x, (player.position.y ?? 0) - boss.position.y,
        player.position.z - boss.position.z);
      if (distance > this.radius + (player.body?.radius ?? 0)) continue;
      if (!clearLine(boss, player, ctx)) continue;
      this.hurt(boss, player, this.damage, ctx);
    }
  }

  /** The ring where the slam will land: centred on the boss (it does not walk while winding up). */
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
