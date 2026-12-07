import { Effect } from './Effect.js';
import { DamageInfo } from '../entities/DamageInfo.js';
import { EVENTS } from '../game/events.js';

/** How far above or below the pool (metres) a player's feet may be and still stand in it. */
const REACH_UP = 1.5;

/**
 * A pool of the boss's corrosive acid on the ground: every `tickSeconds` it hurts each standing player whose
 * body is within `radius` of its centre, for `seconds` in total. Unlike burning ground it only burns players
 * (the boss's own zombies wade through it), and it asks for the damage with DAMAGE_REQUESTED like any blow.
 */
export class AcidPool extends Effect {
  constructor(position, startedAt, ownerId = null,
    { radius = 3, seconds = 6, damagePerSecond = 12, tickSeconds = 0.5 } = {}) {
    super('acidPool', position);
    if (!(radius > 0) || !(seconds > 0) || !(tickSeconds > 0) || !(damagePerSecond >= 0)) {
      throw new RangeError('An acid pool needs a radius, a duration, a tick and damage of 0 or more');
    }
    this.ownerId = ownerId;
    this.radius = radius;
    this.startedAt = startedAt;
    this.seconds = seconds;
    this.endsAt = startedAt + seconds;
    this.tickSeconds = tickSeconds;
    this.tickDamage = damagePerSecond * tickSeconds;
    this.nextTickAt = startedAt + tickSeconds;
  }

  update(dt, ctx) {
    while (ctx.time + 1e-9 >= this.nextTickAt && this.nextTickAt <= this.endsAt + 1e-9) {
      for (const player of ctx.players) if (this.covers(player)) this.burn(player, ctx);
      this.nextTickAt += this.tickSeconds;
    }
    return ctx.time + 1e-9 < this.endsAt;
  }

  /** Whether `player` is up and standing in the pool (measured to the edge of their body). */
  covers(player) {
    if (!player.damageable?.alive || player.downed) return false;
    if (Math.abs((player.position.y ?? 0) - this.position.y) > REACH_UP) return false;
    const distance = Math.hypot(player.position.x - this.position.x, player.position.z - this.position.z);
    return distance - (player.body?.radius ?? 0) <= this.radius;
  }

  burn(player, ctx) {
    if (this.tickDamage <= 0) return;
    ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({
      amount: this.tickDamage, sourceId: this.ownerId, targetId: player.id, kind: 'acid',
    }));
  }
}
