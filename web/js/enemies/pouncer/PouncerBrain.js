import { Brain } from '../Brain.js';

/**
 * The Pouncer's thinking, as a Strategy plugged into Enemy like ChaseBrain: choose the nearest player it can
 * go for (standing, and not held down by some other zombie), then let the current phase act.
 */
export class PouncerBrain extends Brain {
  update(enemy, dt, ctx) {
    enemy.chaseTarget = null;
    let distance = Infinity;
    for (const player of ctx.players) {
      if (!player.damageable.alive || player.downed) continue;
      if (player.pinned && player.pin.holder !== enemy) continue;
      const next = Math.hypot(player.position.x - enemy.position.x, player.position.z - enemy.position.z);
      if (next < distance) { distance = next; enemy.chaseTarget = player; }
    }
    enemy.machine.update(dt);
  }
}
