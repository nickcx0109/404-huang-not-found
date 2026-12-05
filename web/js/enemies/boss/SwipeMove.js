import { BossMove, clearLine, groundDistance, standing } from './BossMove.js';

/** A melee blow on the player the boss chases, when they are within reach of its body. No area warning. */
export class SwipeMove extends BossMove {
  constructor(rules) {
    super({ kind: 'swipe', windup: rules.swipeWindup, recover: rules.swipeRecover, cooldown: rules.swipeCooldown });
    this.damage = rules.swipeDamage;
    this.reach = rules.swipeReach;
  }

  reaches(boss, target, ctx) {
    const reach = (boss.hitRadius ?? boss.radius) + (target.body?.radius ?? 0) + this.reach;
    return groundDistance(boss, target) <= reach && clearLine(boss, target, ctx);
  }

  /** Lands only if the target is still in reach when the wind-up ends: they can step back. */
  strike(boss, ctx) {
    const target = this.target;
    if (standing(target) && this.reaches(boss, target, ctx)) this.hurt(boss, target, this.damage, ctx);
  }
}
