import { Enemy } from './Enemy.js';
import { HitReactions } from './HitReaction.js';
import { EVENTS } from '../game/events.js';

/**
 * Observer: when a player's hit lands on a zombie that survives, looks up how that hit rocks it
 * (HitReactions) and starts the zombie's Stagger, pushing it away from the attacker. The weapon
 * classes and the enemy classes know nothing of each other here. It runs inside the GameSession, so
 * single player and the online server stagger zombies identically; browsers only see the zombie's
 * new positions in the snapshots.
 */
export class HitReactionSystem {
  /**
   * @param {GameContext} ctx
   * @param {HitReactions} [reactions]
   */
  constructor(ctx, reactions = HitReactions.standard()) {
    this.ctx = ctx;
    this.reactions = reactions;
    this._unsubscribe = ctx.events.on(EVENTS.ENTITY_DAMAGED, detail => this.react(detail));
  }

  /** @returns {boolean} whether a zombie was rocked */
  react({ entity, info, amount, health }) {
    if (!(entity instanceof Enemy) || !entity.active || !(health > 0)) return false;
    const attacker = this.ctx.players.find(player => player.id === info.sourceId);
    if (!attacker) return false;
    const reaction = this.reactions.forDamage(info);
    if (!reaction) return false;
    // Straight away from the attacker; standing on top of them, the way the zombie already faces.
    const dx = entity.position.x - attacker.position.x;
    const dz = entity.position.z - attacker.position.z;
    const apart = Math.hypot(dx, dz) > 1e-6;
    entity.stagger.hit(
      reaction.pauseFor(amount, info.hitPart === 'head') * entity.stunScale,
      reaction.pushFor(amount) * entity.pushScale,
      apart ? dx : 0, apart ? dz : -1, reaction.pushLimit);
    return true;
  }

  dispose() {
    this._unsubscribe();
  }
}
