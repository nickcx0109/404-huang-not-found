import * as THREE from 'three';
import { EnemyViewSet } from './EnemyViewSet.js';
import { createEnemyBox } from './enemyBox.js';
import { ZombieMeshes } from './ZombieMeshes.js';
import { CastViews } from '../views/casts/CastViews.js';

/** EnemyViewSet with the real three.js parts: the zombie models, the stand-in box and the attack warnings. */
export class EnemyViews extends EnemyViewSet {
  /** @param {{size?: object, events?: EventBus, reactions?: HitReactions}} [options]  see EnemyViewSet */
  constructor(scene, style, options = {}) {
    super(scene, style, { assets: new ZombieMeshes(), createBox: createEnemyBox,
      casts: CastViews.standard(scene, THREE), ...options });
  }
}
