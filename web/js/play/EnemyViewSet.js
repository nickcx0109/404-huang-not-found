import { EVENTS } from '../game/events.js';
import { PLAYER_BODY } from '../player/PlayerBody.js';
import { zombieAppearance, zombieFall, zombieScale, zombieTempo, ZOMBIE_TIMING } from './zombieMotion.js';
import { HitReactions } from '../enemies/HitReaction.js';
import { DEFAULT_MAX_PUSH } from '../enemies/Stagger.js';

/** How fast a corpse's last shove is spent, per second (Stagger's settleRate, so the body moves the way it would have). */
const SHOVE_RATE = 14;
const FUSE_FLASH_PERIOD = 0.25;
const FUSE_RED = 0xff240b;

/**
 * Presentation owns its meshes independently of simulation pooling and snapshot removal. Each record is
 * `{id, type, x, y?, z, yaw?, state, fusing?, pose?, lift?, cast?}`; its `type` picks the look and the size
 * (`zombieScale`) from the appearance table, `fusing` (a lit exploder) flashes it red, `pose` (a Pouncer's
 * 'crouch', 'leap', 'pin' or 'recover') holds the body in that stance, `lift` raises it that many metres off the
 * ground, and a `cast` (an attack winding up) is drawn on the ground by `casts`. A type whose look
 * `remains` (the boss) keeps its fallen body on the ground until the views are disposed (the level ends).
 * This class does not touch three.js itself: EnemyViews hands it the real model builders.
 */
export class EnemyViewSet {
  /**
   * @param {{size?: object, events?: EventBus, reactions?: HitReactions, assets: {create: Function, dispose: Function},
   *   createBox: Function, casts?: {update: Function, dispose: Function}|null}} options
   *   reactions: how each weapon's hit rocks a zombie on screen (the same table the server staggers with);
   *   assets: builds a zombie model `create(type, height)` (ZombieMeshes); createBox: the stand-in box
   *   `(style, type, {radius, height})` when there is no model; casts: draws the records' attack warnings
   */
  constructor(scene, style, { size = PLAYER_BODY, events, reactions = HitReactions.standard(), assets, createBox,
    casts = null }) {
    this.scene = scene;
    this.style = style;
    this.size = size;
    this.assets = assets;
    this.createBox = createBox;
    this.casts = casts;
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
    view.shove = Math.min(Math.max(DEFAULT_MAX_PUSH, reaction.pushLimit), reaction.pushFor(amount) * scale);
  }

  update(records, dt = 0) {
    if (!records) return;
    this.time += dt;
    const seen = new Set();
    for (const record of records) {
      seen.add(record.id);
      let view = this.views.get(record.id);
      // A body left lying (`remains`) whose id comes back alive (a fresh run): the old corpse makes way.
      if (view?.remains && view.diedAt !== undefined && record.state !== 'dead') {
        this.remove(view);
        this.views.delete(record.id);
        view = null;
      }
      if (!view && record.state === 'dead') continue;
      if (!view) view = this.create(record);
      if (record.state === 'dead') view.diedAt ??= this.time;
      if (view.diedAt !== undefined) continue;
      const wasFusing = view.fuseAt !== null;
      view.fuseAt = record.fusing ? (view.fuseAt ?? this.time) : null;
      const fuseFlash = view.fuseAt !== null && (this.time - view.fuseAt) % FUSE_FLASH_PERIOD < FUSE_FLASH_PERIOD / 2;
      if (!view.zombie && (record.fusing || wasFusing)) view.mesh.material.emissive.setHex(fuseFlash ? FUSE_RED : 0);
      // Hit stop: the zombie that was just struck holds still for a few frames.
      if (this.time < view.holdUntil) continue;
      const distance = Math.hypot(record.x - view.mesh.position.x, record.z - view.mesh.position.z);
      view.mesh.position.set(record.x, (record.y ?? 0) + (record.lift ?? 0) + view.offset, record.z);
      if (Number.isFinite(record.yaw)) view.mesh.rotation.y = record.yaw;
      const hitAge = this.time - view.hitAt;
      // Sliding back from a blow is not walking: the legs stay out of it.
      const stepped = view.rocked && hitAge < view.react.seconds ? 0 : distance;
      // A jump of more than two of its own body sizes in one frame is a teleport, not a step.
      view.zombie?.update(dt, stepped > 2 * view.scale ? 0 : stepped, this.time - view.attackAt, hitAge, 0,
        view.rocked ? view.react : null, fuseFlash, record.pose ?? '');
    }
    this.casts?.update(records);
    for (const [id, view] of this.views) {
      if (view.diedAt === undefined && seen.has(id)) continue;
      const deathAge = this.time - view.diedAt;
      if (view.zombie && (view.remains || deathAge < ZOMBIE_TIMING.corpse * view.tempo)) {
        this.slideCorpse(view, deathAge);
        view.zombie.update(dt, 0, this.time - view.attackAt, this.time - view.hitAt, deathAge, view.rocked ? view.react : null);
        continue;
      }
      this.remove(view);
      this.views.delete(id);
    }
  }

  /**
   * The killing blow throws the body back along the way it faced away from the attacker; a body that topples
   * (a giant going over backwards past its feet) also travels back `topple` metres as it falls.
   */
  slideCorpse(view, deathAge) {
    if (!view.shove && !view.topple) return;
    view.slideFrom ??= { x: view.mesh.position.x, z: view.mesh.position.z };
    const travelled = view.shove * (1 - Math.exp(-SHOVE_RATE * Math.max(0, deathAge)))
      + view.topple * Math.sin(zombieFall(deathAge / view.tempo) * Math.PI / 2);
    // The zombie faces its attacker (yaw 0 is -Z), so its back is the way the blow went.
    const yaw = view.mesh.rotation.y;
    view.mesh.position.x = view.slideFrom.x + Math.sin(yaw) * travelled;
    view.mesh.position.z = view.slideFrom.z + Math.cos(yaw) * travelled;
  }

  create(record) {
    const scale = zombieScale(record.type);
    const height = this.size.height * scale;
    let zombie = null;
    try {
      zombie = this.assets.create(record.type, height);
    } catch (error) {
      console.warn('Could not build zombie model:', record.type, error);
    }
    const mesh = zombie?.mesh ?? this.createBox(this.style, record.type, { radius: this.size.radius * scale, height });
    const look = zombieAppearance(record.type);
    const view = { mesh, zombie, scale, offset: zombie ? 0 : height / 2, attackAt: -Infinity, hitAt: -Infinity,
      holdUntil: -Infinity, fuseAt: null, rocked: false, shove: 0, slideFrom: null,
      react: { seconds: 0.3, lean: 0, head: 0 },
      recoil: look?.recoil ?? 1,
      // A body that stays where it fell until the level ends (the boss) instead of being cleared away.
      remains: Boolean(look?.remains),
      // A giant falls and lies there longer (zombieTempo), and may go over backwards past its feet.
      tempo: zombieTempo(scale), topple: zombie ? (look?.topple ?? 0) * scale : 0 };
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
    this.casts?.dispose();
    this.assets.dispose();
  }
}
