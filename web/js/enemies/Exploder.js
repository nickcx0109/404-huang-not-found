import { Enemy } from './Enemy.js';
import { ChaseBrain } from './Brain.js';
import { FuseState } from './FuseState.js';
import { EXPLODER_SETTINGS } from './exploderSettings.js';
import { damageInRadius } from '../effects/AreaDamage.js';
import { DamageInfo } from '../entities/DamageInfo.js';
import { EVENTS } from '../game/events.js';

export class Exploder extends Enemy {
  constructor(dependencies) {
    super(dependencies, { health: 50, speed: 4.8, brain: new ChaseBrain() });
    this.blastRadius = EXPLODER_SETTINGS.blastRadius;
    this.blastDamage = EXPLODER_SETTINGS.blastDamage;
    this.fuse = new FuseState(EXPLODER_SETTINGS.fuseSeconds);
    this._unwatchDeath = null;
  }

  get fusing() { return this.fuse.burning; }
  get detonated() { return this.fuse.detonated; }

  update(dt, ctx) {
    if (!this.fusing) {
      super.update(dt, ctx);
      return;
    }
    if (this.fuse.ready(ctx.time)) {
      this.detonate(ctx);
      return;
    }
    // Stop chasing once lit. A hit may still shove the blast centre away.
    if (this.stagger.active) this.reel(dt, ctx);
    this.syncView();
  }

  attack(target, ctx) {
    if (!this.active || !this.damageable.alive || !this.canAttack(target, ctx)) return;
    if (!this.fuse.ignite(ctx.time)) return;
    this._unwatchDeath = ctx.events.on(EVENTS.ENTITY_DIED, ({ entity }) => {
      if (entity === this) this.detonate(ctx);
    });
    const { x, z } = this.position;
    ctx.events.emit(EVENTS.ENEMY_FUSE_LIT, { x, z });
  }

  canAttack(target, ctx) {
    if (!target || Math.abs((target.position.y ?? 0) - this.position.y) >= this.height) return false;
    return super.canAttack(target, ctx);
  }

  detonate(ctx) {
    if (!this.fuse.detonate()) return;
    this._unwatchDeath();
    this._unwatchDeath = null;
    const { x, y, z } = this.position;
    const centre = { x, y: y + this.height / 2, z };
    damageInRadius(ctx, { centre, radius: this.blastRadius, sourceId: this.id, excludeId: this.id,
      kind: 'explosion', blockedByWalls: true, spherical: true, damageAt: () => this.blastDamage });
    if (this.damageable.alive) ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({
      amount: this.damageable.health, sourceId: this.id, targetId: this.id, kind: 'explosion',
    }));
    ctx.events.emit(EVENTS.EXPLODED, { kind: 'exploder', ...centre, radius: this.blastRadius, ownerId: this.id });
  }

  deactivate() {
    this._unwatchDeath?.();
    this._unwatchDeath = null;
    this.fuse.reset();
    super.deactivate();
  }
}
