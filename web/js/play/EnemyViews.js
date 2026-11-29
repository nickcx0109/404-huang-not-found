import { EVENTS } from '../game/events.js';
import { PLAYER_BODY } from '../player/PlayerBody.js';
import { createEnemyBox } from './enemyBox.js';
import { ZombieMeshes } from './ZombieMeshes.js';
import { ZOMBIE_TIMING } from './zombieMotion.js';

/** Presentation owns its meshes independently of simulation pooling and snapshot removal. */
export class EnemyViews {
  constructor(scene, style, { size = PLAYER_BODY, events } = {}) {
    this.scene = scene;
    this.style = style;
    this.size = size;
    this.assets = new ZombieMeshes();
    this.views = new Map();
    this.time = 0;
    this.unbind = [
      events?.on(EVENTS.ENTITY_DAMAGED, ({ entity, info }) => {
        const victim = this.views.get(entity.id);
        if (victim) victim.hitAt = this.time;
        const attacker = this.views.get(info.sourceId);
        if (attacker && (info.kind === 'melee' || info.kind === 'explosion')) attacker.attackAt = this.time;
      }),
      events?.on(EVENTS.ENTITY_DIED, ({ entity }) => {
        const view = this.views.get(entity.id);
        if (view) view.diedAt = this.time;
      }),
    ];
  }

  update(records, dt = 0) {
    if (!records) return;
    this.time += dt;
    const seen = new Set();
    for (const record of records) {
      seen.add(record.id);
      let view = this.views.get(record.id);
      if (!view && record.state === 'dead') continue;
      if (!view) view = this.create(record);
      if (record.state === 'dead') view.diedAt ??= this.time;
      if (view.diedAt !== undefined) continue;
      const distance = Math.hypot(record.x - view.mesh.position.x, record.z - view.mesh.position.z);
      view.mesh.position.set(record.x, (record.y ?? 0) + view.offset, record.z);
      if (Number.isFinite(record.yaw)) view.mesh.rotation.y = record.yaw;
      view.zombie?.update(dt, distance > 2 ? 0 : distance, this.time - view.attackAt, this.time - view.hitAt, 0);
    }
    for (const [id, view] of this.views) {
      if (view.diedAt === undefined && seen.has(id)) continue;
      const deathAge = this.time - view.diedAt;
      if (view.zombie && deathAge < ZOMBIE_TIMING.corpse) {
        view.zombie.update(dt, 0, this.time - view.attackAt, this.time - view.hitAt, deathAge);
        continue;
      }
      this.remove(view);
      this.views.delete(id);
    }
  }

  create(record) {
    let zombie = null;
    try {
      zombie = this.assets.create(record.type, this.size.height);
    } catch (error) {
      console.warn('Could not build zombie model:', record.type, error);
    }
    const mesh = zombie?.mesh ?? createEnemyBox(this.style, record.type, this.size);
    const view = { mesh, zombie, offset: zombie ? 0 : this.size.height / 2, attackAt: -Infinity, hitAt: -Infinity };
    mesh.position.set(record.x, (record.y ?? 0) + view.offset, record.z);
    mesh.visible = true;
    this.scene.add(mesh);
    this.views.set(record.id, view);
    return view;
  }

  remove({ mesh, zombie }) {
    this.scene.remove(mesh);
    if (zombie) zombie.dispose();
    else {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  dispose() {
    for (const unbind of this.unbind) unbind?.();
    for (const view of this.views.values()) this.remove(view);
    this.views.clear();
    this.assets.dispose();
  }
}
