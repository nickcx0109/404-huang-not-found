import { EnemyViews } from './EnemyViews.js';
import { localEnemyRecord } from './localEnemyRecords.js';

export class LocalEnemyViews extends EnemyViews {
  constructor(scene, style, context) {
    super(scene, style, { size: context.pathFinder, events: context.events });
    this.context = context;
  }

  update(dt) {
    super.update(this.context.enemies.map(localEnemyRecord), dt);
  }
}
