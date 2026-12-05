import { EnemyViewSet } from './EnemyViewSet.js';
import { createEnemyBox } from './enemyBox.js';
import { ZombieMeshes } from './ZombieMeshes.js';

/** EnemyViewSet with the real three.js parts: the zombie models and the stand-in box. */
export class EnemyViews extends EnemyViewSet {
  /** @param {{size?: object, events?: EventBus, reactions?: HitReactions}} [options]  see EnemyViewSet */
  constructor(scene, style, options = {}) {
    super(scene, style, { assets: new ZombieMeshes(), createBox: createEnemyBox, ...options });
  }
}
