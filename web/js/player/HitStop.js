import { Enemy } from '../enemies/Enemy.js';
import { HitReactions } from '../enemies/HitReaction.js';
import { EVENTS } from '../game/events.js';

/**
 * Hit stop: for a moment after the player's heavy blow connects (a katana cut: about 0.05 s) the weapon
 * in their hands holds still, which is what makes the hit feel solid. This only keeps the time; the
 * first-person weapon asks `consume(dt)` for how much of each frame it may animate. It is not a freeze of
 * the game: the simulation, the other players and the server keep running, so online it costs nobody
 * else anything.
 */
export class HitStop {
  /**
   * @param {EventBus} events
   * @param {string} ownerId  whose blows stop their own weapon
   * @param {HitReactions} [reactions]
   */
  constructor(events, ownerId, reactions = HitReactions.standard()) {
    this.ownerId = ownerId;
    this.reactions = reactions;
    this.remaining = 0;
    this._unsubscribe = events.on(EVENTS.ENTITY_DAMAGED, ({ entity, info }) => {
      if (info.sourceId !== this.ownerId || !(entity instanceof Enemy)) return;
      const reaction = this.reactions.forDamage(info);
      if (reaction && reaction.freeze > this.remaining) this.remaining = reaction.freeze;
    });
  }

  /** @returns {number} the part of `dt` that is not frozen (all of it when no stop is running) */
  consume(dt) {
    if (this.remaining <= 0) return dt;
    const held = Math.min(dt, this.remaining);
    this.remaining -= held;
    return dt - held;
  }

  dispose() {
    this._unsubscribe();
  }
}
