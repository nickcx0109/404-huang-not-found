import { Brain } from '../Brain.js';
import { STATUS } from '../behaviour/Nodes.js';
import { BossMove, clearLine, groundDistance, standing } from './BossMove.js';

/**
 * The final boss's thinking. While a move is under way it only lets that move run (the boss does not walk;
 * a charge moves the boss itself). Otherwise it chases the nearest standing player, like ChaseBrain, and
 * starts the first move in its list that is ready: the list order is the priority. Walking, it stops where its
 * body meets the player's. It never asks which
 * move a move is; each one answers `canStart` and runs its own `update`.
 */
export class BossBrain extends Brain {
  /** @param {BossMove[]} moves  in order of priority */
  constructor(moves) {
    super();
    if (!Array.isArray(moves) || !moves.every(move => move instanceof BossMove)) {
      throw new TypeError('BossBrain needs a list of BossMove');
    }
    this.moves = moves;
    this.current = null;
    /** Game time until which the boss only faces the nearest player: no walking, no move (its entrance). */
    this.restUntil = -Infinity;
  }

  /** Forgets the move under way and readies every move (a fresh boss life). */
  reset() {
    this.current = null;
    this.restUntil = -Infinity;
    for (const move of this.moves) move.reset();
  }

  update(boss, dt, ctx) {
    if (this.current) {
      if (!this.current.update(boss, dt, ctx)) this.current = null;
      return STATUS.RUNNING;
    }
    const target = this.choose(boss, ctx);
    boss.chaseTarget = target;
    if (!target) return STATUS.FAILURE;
    if (ctx.time < this.restUntil) return STATUS.RUNNING;
    for (const move of this.moves) {
      if (!move.canStart(boss, target, ctx)) continue;
      this.current = move;
      move.start(boss, target, ctx);
      return STATUS.RUNNING;
    }
    // Like a zombie that stops once it can hit, it stops where its body meets the player's, never walking into them.
    // With a body this wide that can happen across a thin wall or railing: then it keeps finding its way round.
    if (groundDistance(boss, target) > BossBrain.touching(boss, target) || !clearLine(boss, target, ctx)) {
      boss.moveToward(target, dt, ctx);
    }
    return STATUS.RUNNING;
  }

  /** Centre-to-centre ground distance at which the boss's body meets `target`'s. */
  static touching(boss, target) {
    return (boss.hitRadius ?? boss.radius) + (target.body?.radius ?? 0);
  }

  /** Holds the boss still until game time `until`: it faces the nearest player but neither walks nor starts a move. */
  rest(until) {
    this.restUntil = until;
  }

  /** The nearest player who is alive and not downed, or null. */
  choose(boss, ctx) {
    let nearest = null;
    let distance = Infinity;
    for (const player of ctx.players) {
      if (!standing(player)) continue;
      const next = groundDistance(boss, player);
      if (next < distance) { distance = next; nearest = player; }
    }
    return nearest;
  }

  /** The warning of the move winding up, written into `out`, or null. */
  telegraph(boss, out) {
    return this.current?.windingUp ? this.current.telegraph(boss, out) : null;
  }
}
