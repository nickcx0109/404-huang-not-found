/**
 * The record EnemyViews draws, made from a live enemy in single player: the same fields an online snapshot
 * gives (`fusing` while an exploder's fuse burns, `pose` and `lift` while a Pouncer crouches, leaps, pins or recovers). An attack the enemy is winding up (`telegraph`) is carried across as `cast`, the snapshot's name for
 * it, so the views only ever read `cast`.
 */
export function localEnemyRecord(enemy) {
  const { x, y, z } = enemy.position;
  const target = enemy.chaseTarget?.position;
  const dx = target ? target.x - x : 0;
  const dz = target ? target.z - z : 0;
  const yaw = dx || dz ? Math.atan2(-dx, -dz) : undefined;
  return { id: enemy.id, type: enemy.type, x, y, z, yaw, fusing: enemy.fusing,
    state: enemy.damageable.alive ? 'alive' : 'dead', cast: enemy.telegraph ?? null,
    pose: enemy.pose || undefined, lift: enemy.lift || undefined };
}
