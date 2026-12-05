import * as THREE from 'three';
import { EVENTS } from '../game/events.js';
import { PLAYER_BODY } from '../player/PlayerBody.js';
import { createEnemyBox } from './enemyBox.js';
import { ZombieMeshes } from './ZombieMeshes.js';
import { zombieAppearance, ZOMBIE_TIMING } from './zombieMotion.js';
import { HitReactions } from '../enemies/HitReaction.js';

/** How fast a corpse's last shove is spent, per second (Stagger's settleRate, so the body moves the way it would have). */
const SHOVE_RATE = 14;
const MAX_SHOVE = 2;

/** Presentation owns its meshes independently of simulation pooling and snapshot removal. */
export class EnemyViews {
  /**
   * @param {{size?: object, events?: EventBus, reactions?: HitReactions}} [options]
   *   reactions: how each weapon's hit rocks a zombie on screen (the same table the server staggers with)
   */
  constructor(scene, style, { size = PLAYER_BODY, events, reactions = HitReactions.standard() } = {}) {
    this.scene = scene;
    this.style = style;
    this.size = size;
    this.assets = new ZombieMeshes();
    this.views = new Map();
    this.time = 0;
    this.reactions = reactions;
    this.unbind = [
      events?.on(EVENTS.ENTITY_DAMAGED, ({ entity, info, amount }) => {
        const victim = this.views.get(entity.id);
        if (victim) this.rock(victim, info, amount);
        const attacker = this.views.get(info.sourceId);
        if (attacker && (info.kind === 'melee' || info.kind === 'explosion')) attacker.attackAt = this.time;
      }),
      events?.on(EVENTS.ENTITY_DIED, ({ entity }) => {
        const view = this.views.get(entity.id);
        if (view) view.diedAt = this.time;
      }),
    ];
  }

  /** A hit lands: flash, tip the body back the way this weapon would, and hold the pose for hit stop. */
  rock(view, info, amount) {
    view.hitAt = this.time;
    const reaction = this.reactions.forDamage(info);
    if (!reaction) {
      view.rocked = false;
      return;
    }
    const scale = view.recoil;
    view.rocked = true;
    view.react.seconds = reaction.seconds;
    view.react.lean = reaction.lean * scale;
    view.react.head = (info.hitPart === 'head' ? reaction.headshotBack : reaction.headBack) * scale;
    view.holdUntil = this.time + reaction.freeze;
    // The last shove, spent on the corpse if this blow kills: as far as it would have pushed a living one.
    view.shove = Math.min(MAX_SHOVE, reaction.pushFor(amount) * scale);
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
      // Hit stop: the zombie that was just struck holds still for a few frames.
      if (this.time < view.holdUntil) continue;
      const distance = Math.hypot(record.x - view.mesh.position.x, record.z - view.mesh.position.z);
      view.mesh.position.set(record.x, (record.y ?? 0) + view.offset, record.z);
      if (Number.isFinite(record.yaw)) view.mesh.rotation.y = record.yaw;
      this.syncFuse(view, record.fuseProgress ?? 0);
      const hitAge = this.time - view.hitAt;
      // Sliding back from a blow is not walking: the legs stay out of it.
      const stepped = view.rocked && hitAge < view.react.seconds ? 0 : distance;
      view.zombie?.update(dt, stepped > 2 ? 0 : stepped, this.time - view.attackAt, hitAge, 0, view.rocked ? view.react : null);
    }
    for (const [id, view] of this.views) {
      if (view.diedAt === undefined && seen.has(id)) continue;
      const deathAge = this.time - view.diedAt;
      if (view.zombie && deathAge < ZOMBIE_TIMING.corpse) {
        this.slideCorpse(view, deathAge);
        view.zombie.update(dt, 0, this.time - view.attackAt, this.time - view.hitAt, deathAge, view.rocked ? view.react : null);
        continue;
      }
      this.remove(view);
      this.views.delete(id);
    }
  }

  /** The server's fuse progress drives a fast red warning pulse on every client's zombie model. */
  syncFuse(view, progress) {
    const active = progress > 0;
    if (active !== view.fusing) {
      view.fusing = active;
      view.mesh.traverse?.(child => {
        if (!child.material) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        child.material = materials.map(material => {
          if (view.ownedMaterials.has(material)) return material;
          const clone = material.clone();
          view.ownedMaterials.add(clone);
          if (clone.color) view.baseColors.set(clone, clone.color.clone());
          if (clone.emissive) view.baseEmissives.set(clone, { color: clone.emissive.clone(), intensity: clone.emissiveIntensity });
          return clone;
        });
        if (!Array.isArray(child.material)) child.material = child.material[0];
      });
    }
    const pulse = active ? (Math.sin(this.time * 26) > 0 ? 0.95 : 0.12) : 0;
    view.mesh.traverse?.(child => {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        if (!material) continue;
        if (material.emissive) {
          const base = view.baseEmissives.get(material);
          if (base) {
            material.emissive.copy(base.color).lerp(view.redColor, pulse);
            material.emissiveIntensity = base.intensity + pulse;
          }
        } else if (material.color) {
          const base = view.baseColors.get(material);
          if (base) material.color.copy(base).lerp(view.redColor, pulse * 0.78);
        }
      }
    });
  }

  /** The killing blow throws the body back along the way it faced away from the attacker. */
  slideCorpse(view, deathAge) {
    if (!view.shove) return;
    view.slideFrom ??= { x: view.mesh.position.x, z: view.mesh.position.z };
    const travelled = view.shove * (1 - Math.exp(-SHOVE_RATE * Math.max(0, deathAge)));
    // The zombie faces its attacker (yaw 0 is -Z), so its back is the way the blow went.
    const yaw = view.mesh.rotation.y;
    view.mesh.position.x = view.slideFrom.x + Math.sin(yaw) * travelled;
    view.mesh.position.z = view.slideFrom.z + Math.cos(yaw) * travelled;
  }

  create(record) {
    let zombie = null;
    try {
      zombie = this.assets.create(record.type, this.size.height);
    } catch (error) {
      console.warn('Could not build zombie model:', record.type, error);
    }
    const mesh = zombie?.mesh ?? createEnemyBox(this.style, record.type, this.size);
    const ownedMaterials = new Set();
    const baseColors = new Map();
    const baseEmissives = new Map();
    mesh.traverse?.(child => {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        if (material?.color) baseColors.set(material, material.color.clone());
        if (material?.emissive) baseEmissives.set(material, { color: material.emissive.clone(), intensity: material.emissiveIntensity });
      }
    });
    const view = { mesh, zombie, offset: zombie ? 0 : this.size.height / 2, attackAt: -Infinity, hitAt: -Infinity,
      holdUntil: -Infinity, rocked: false, shove: 0, slideFrom: null, react: { seconds: 0.3, lean: 0, head: 0 },
      recoil: zombieAppearance(record.type)?.recoil ?? 1, fusing: false, ownedMaterials, baseColors,
      baseEmissives, redColor: new THREE.Color('#ff1111') };
    mesh.position.set(record.x, (record.y ?? 0) + view.offset, record.z);
    mesh.visible = true;
    this.scene.add(mesh);
    this.views.set(record.id, view);
    return view;
  }

  remove({ mesh, zombie, ownedMaterials }) {
    this.scene.remove(mesh);
    for (const material of ownedMaterials ?? []) material.dispose();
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
