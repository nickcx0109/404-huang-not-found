import { DamageInfo } from '../../entities/DamageInfo.js';
import { EVENTS } from '../../game/events.js';

/** The stages every boss move goes through, in this order. */
export const MOVE_STAGE = Object.freeze({ IDLE: 'idle', WINDUP: 'windup', ACTIVE: 'active', RECOVER: 'recover' });

const ray = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 0 } };

/** Whether a player can still be fought: alive and not lying downed. */
export function standing(player) {
  return Boolean(player?.damageable?.alive) && !player.downed;
}

/** Ground distance (x, z) from the boss's centre to a player's centre. */
export function groundDistance(boss, player) {
  return Math.hypot(player.position.x - boss.position.x, player.position.z - boss.position.z);
}

/** Whether no wall stands between the middle of the boss's walking column and the player (like Exploder's blast). */
export function clearLine(boss, player, ctx) {
  const dx = player.position.x - boss.position.x;
  const dy = (player.position.y ?? 0) - boss.position.y;
  const dz = player.position.z - boss.position.z;
  const distance = Math.hypot(dx, dy, dz);
  if (distance < 1e-9) return true;
  ray.origin.x = boss.position.x;
  ray.origin.y = boss.position.y + boss.height / 2;
  ray.origin.z = boss.position.z;
  ray.direction.x = dx / distance;
  ray.direction.y = dy / distance;
  ray.direction.z = dz / distance;
  return ctx.collision.raycast(ray.origin, ray.direction, distance) === Infinity;
}

/**
 * One attack of the final boss, as pure timing logic: wind-up (the warning players can read), active
 * (the hit itself, or the dash of a charge), recover, then a cooldown before it can start again.
 * BossBrain only asks `canStart` and calls `start` / `update`; it never asks which move this is.
 *
 * What a move reads from the boss: `id`, `position`, `radius` / `height` (its walking column),
 * `hitRadius` (its body), `damageScale` (difficulty) and `cooldownScale` (phase 2).
 * Subclasses implement `reaches` and `strike`, or `act` for a move whose active stage lasts.
 */
export class BossMove {
  /** @param {{kind: string, windup: number, recover: number, cooldown: number}} timing  seconds */
  constructor({ kind, windup, recover, cooldown }) {
    if (new.target === BossMove) throw new TypeError('BossMove is abstract');
    if (typeof kind !== 'string' || !kind) throw new TypeError('A boss move needs a kind');
    for (const [name, value] of Object.entries({ windup, recover, cooldown })) {
      if (!Number.isFinite(value) || value < 0) throw new RangeError('Invalid boss move ' + name);
    }
    this.kind = kind;
    this.windup = windup;
    this.recover = recover;
    this.cooldown = cooldown;
    this.reset();
  }

  /** Back to idle and ready at once (a fresh boss life). */
  reset() {
    this.stage = MOVE_STAGE.IDLE;
    this.elapsed = 0;
    this.readyAt = -Infinity;
    this.target = null;
  }

  /** Whether the move is under way (winding up, active or recovering). */
  get busy() {
    return this.stage !== MOVE_STAGE.IDLE;
  }

  get windingUp() {
    return this.stage === MOVE_STAGE.WINDUP;
  }

  /** How far the wind-up is, 0 to 1. */
  get progress() {
    if (this.stage === MOVE_STAGE.IDLE) return 0;
    if (this.stage !== MOVE_STAGE.WINDUP) return 1;
    return this.windup > 0 ? Math.min(1, this.elapsed / this.windup) : 1;
  }

  /** Whether the boss could begin this move on `target` now. */
  canStart(boss, target, ctx) {
    return !this.busy && ctx.time >= this.readyAt && standing(target) && this.reaches(boss, target, ctx);
  }

  /** Whether `target` is where this move can be used on them. */
  reaches(boss, target, ctx) {
    throw new Error('Implement BossMove.reaches');
  }

  start(boss, target, ctx) {
    this.stage = MOVE_STAGE.WINDUP;
    this.elapsed = 0;
    this.target = target;
    this.aim(boss, target, ctx);
  }

  /** Called when the wind-up begins: remember where the move will land. */
  aim(boss, target, ctx) {}

  /**
   * Advances the move by `dt` seconds.
   * @returns {boolean} whether the move is still under way (the brain waits for it)
   */
  update(boss, dt, ctx) {
    if (!this.busy) return false;
    this.elapsed += dt;
    if (this.stage === MOVE_STAGE.WINDUP) {
      if (this.elapsed < this.windup) return true;
      this.stage = MOVE_STAGE.ACTIVE;
      this.elapsed = 0;
    }
    if (this.stage === MOVE_STAGE.ACTIVE) {
      if (!this.act(boss, dt, ctx)) return true;
      this.stage = MOVE_STAGE.RECOVER;
      this.elapsed = 0;
    }
    if (this.elapsed < this.recover) return true;
    this.stage = MOVE_STAGE.IDLE;
    this.elapsed = 0;
    this.target = null;
    this.readyAt = ctx.time + this.cooldown * (boss.cooldownScale ?? 1);
    return false;
  }

  /**
   * One tick of the active stage. The default is a single blow.
   * @returns {boolean} whether the active stage is over
   */
  act(boss, dt, ctx) {
    this.strike(boss, ctx);
    return true;
  }

  strike(boss, ctx) {
    throw new Error('Implement BossMove.strike');
  }

  /**
   * The warning to draw while winding up, written into `out`, or null for a move with no area warning.
   * @param {object} out  reused plain object
   */
  telegraph(boss, out) {
    return null;
  }

  /** Asks the session to hurt `player` (never changes their health directly). */
  hurt(boss, player, amount, ctx) {
    ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({
      amount: amount * (boss.damageScale ?? 1), sourceId: boss.id, targetId: player.id, kind: 'melee',
    }));
  }
}
