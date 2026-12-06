import { BossMove, clearLine, groundDistance, standing } from './BossMove.js';

/**
 * After a short wind-up the boss dashes in a straight line at where its target stood when the wind-up began,
 * a little past it. Every standing player its body touches on the way is hurt once per charge. A wall
 * (or the edge of the level) ends the dash early; it moves through `ctx.collision.move` like any zombie.
 */
export class ChargeMove extends BossMove {
  constructor(rules) {
    super({ kind: 'charge', windup: rules.chargeWindup, recover: rules.chargeRecover, cooldown: rules.chargeCooldown });
    this.damage = rules.chargeDamage;
    this.speed = rules.chargeSpeed;
    this.minRange = rules.chargeMinRange;
    this.maxRange = rules.chargeMaxRange;
    this.overshoot = rules.chargeOvershoot;
    this.struck = new Set();
    this.directionX = 0;
    this.directionZ = 0;
    this.distance = 0;
    this.travelled = 0;
    this.toX = 0;
    this.toZ = 0;
    this._movement = { x: 0, z: 0, hitX: false, hitZ: false };
    this._origin = { x: 0, y: 0, z: 0 };
    this._direction = { x: 0, y: 0, z: 0 };
  }

  reset() {
    super.reset();
    this.struck?.clear();
    this.travelled = 0;
    this.distance = 0;
  }

  reaches(boss, target, ctx) {
    const distance = groundDistance(boss, target);
    return distance >= this.minRange && distance <= this.maxRange && clearLine(boss, target, ctx);
  }

  /** Fixes the line now: the dash goes where the target stood, not where they run to. A wall ahead shortens it. */
  aim(boss, target, ctx) {
    const dx = target.position.x - boss.position.x;
    const dz = target.position.z - boss.position.z;
    const apart = Math.hypot(dx, dz);
    this.directionX = apart > 1e-9 ? dx / apart : 0;
    this.directionZ = apart > 1e-9 ? dz / apart : 1;
    let distance = Math.min(apart, this.maxRange) + this.overshoot;
    this._origin.x = boss.position.x;
    this._origin.y = boss.position.y + boss.height / 2;
    this._origin.z = boss.position.z;
    this._direction.x = this.directionX;
    this._direction.y = 0;
    this._direction.z = this.directionZ;
    const wall = ctx.collision.raycast(this._origin, this._direction, distance + boss.radius);
    if (wall !== Infinity) distance = Math.max(0, wall - boss.radius);
    this.distance = distance;
    this.travelled = 0;
    this.toX = boss.position.x + this.directionX * distance;
    this.toZ = boss.position.z + this.directionZ * distance;
    this.struck.clear();
  }

  act(boss, dt, ctx) {
    const step = Math.min(this.speed * dt, this.distance - this.travelled);
    const position = boss.position;
    let blocked = false;
    if (step > 0) {
      const movement = ctx.collision.move(position.x, position.z, this.directionX * step, this.directionZ * step,
        boss.radius, position.y, position.y + boss.height, this._movement);
      blocked = movement.hitX || movement.hitZ;
      position.x = movement.x;
      position.z = movement.z;
      this.travelled += step;
    }
    this.trample(boss, ctx);
    return blocked || this.travelled >= this.distance - 1e-9;
  }

  /** Hurts every standing player the boss's body now touches, each at most once per charge. */
  trample(boss, ctx) {
    const body = boss.hitRadius ?? boss.radius;
    for (const player of ctx.players) {
      if (!standing(player) || this.struck.has(player.id)) continue;
      if (groundDistance(boss, player) > body + (player.body?.radius ?? 0)) continue;
      this.struck.add(player.id);
      this.hurt(boss, player, this.damage, ctx);
    }
  }

  /** The lane of the dash: from the boss (x, z) to where it will stop (toX, toZ); radius is half its width. */
  telegraph(boss, out) {
    if (!this.windingUp) return null;
    out.kind = this.kind;
    out.x = boss.position.x;
    out.z = boss.position.z;
    out.toX = this.toX;
    out.toZ = this.toZ;
    out.radius = boss.hitRadius ?? boss.radius;
    out.progress = this.progress;
    return out;
  }
}
