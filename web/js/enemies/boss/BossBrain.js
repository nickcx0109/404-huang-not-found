import { Brain } from '../Brain.js';
import { STATUS } from '../behaviour/Nodes.js';
import { BossMove, groundDistance, standing } from './BossMove.js';

/**
 * The final boss's thinking. While a move is under way it only lets that move run (the boss does not walk;
 * a charge moves the boss itself). Otherwise it chases the nearest standing player, like ChaseBrain, and
 * starts the first move in its list that is ready: the list order is the priority. It never asks which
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
  }

  /** Forgets the move under way and readies every move (a fresh boss life). */
  reset() {
    this.current = null;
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
    for (const move of this.moves) {
      if (!move.canStart(boss, target, ctx)) continue;
      this.current = move;
      move.start(boss, target, ctx);
      return STATUS.RUNNING;
    }
    boss.moveToward(target, dt, ctx);
    return STATUS.RUNNING;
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
