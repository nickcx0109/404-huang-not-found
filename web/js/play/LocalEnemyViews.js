import { EnemyViews } from './EnemyViews.js';

export class LocalEnemyViews extends EnemyViews {
  constructor(scene, style, context) {
    super(scene, style, { size: context.pathFinder, events: context.events });
    this.context = context;
  }

  update(dt) {
    super.update(this.context.enemies.map(enemy => {
      const { x, y, z } = enemy.position;
      const target = enemy.chaseTarget?.position;
      const dx = target ? target.x - x : 0;
      const dz = target ? target.z - z : 0;
      const yaw = dx || dz ? Math.atan2(-dx, -dz) : undefined;
      return { id: enemy.id, type: enemy.type, x, y, z, yaw, fuseProgress: enemy.fuse?.progress ?? 0,
        state: enemy.damageable.alive ? 'alive' : 'dead' };
    }), dt);
  }
}
