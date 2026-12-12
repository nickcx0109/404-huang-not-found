import { TimedEffects } from './TimedEffects.js';
import { Entity } from '../entities/Entity.js';
import { DownedHealth } from './DownedHealth.js';
import { WeaponHolder } from '../weapons/WeaponHolder.js';
import { PLAYER_BODY } from './PlayerBody.js';
import { PinnedState } from './PinnedState.js';
import { writeAimDirection } from './AimDirection.js';

export class CombatPlayer extends Entity {
  /** `weapons` defaults to a plain WeaponHolder; gameplay passes a LoadoutHolder. */
  constructor(id, controller, events, weapons = new WeaponHolder(id, events)) {
    super(id, controller);
    this.controller = controller;
    this.body = PLAYER_BODY;
    this.effects = new TimedEffects();
    this.downed = false;
    this.avoidFriendlyFire = false;
    /** The PinnedState holding this player to the ground, or null. */
    this.pin = null;
    this.pinGraceUntil = -Infinity;
    this.damageable = new DownedHealth(this, 100, events);
    this.weapons = weapons;
  }

  syncStats(time) {
    this.controller.speedMultiplier = this.effects.multiplier('movementSpeed', time);
  }

  get pinned() { return this.pin !== null; }

  /** Eye above the feet (m): near the floor while down or held to it, else standing. */
  get eyeHeight() { return this.downed || this.pinned ? this.body.lyingEyeHeight : this.body.eyeHeight; }

  /** The current simulation pose, shared by local players, remote players and bots. */
  aimInto(aim) {
    const { x, y = 0, z, yaw = 0, pitch = 0 } = this.controller;
    Object.assign(aim.origin, { x, y: y + this.eyeHeight, z });
    writeAimDirection(aim.direction, yaw, pitch);
  }

  /**
   * A zombie pins this player: true when it took hold. A downed, dead, already pinned or just-freed player
   * (the grace time) cannot be pinned.
   */
  pinBy(holder, time, seconds, grace = 0) {
    if (this.pin || this.downed || !this.damageable.alive || time < this.pinGraceUntil) return false;
    this.pin = new PinnedState(holder, time, seconds, grace);
    this.weapons.current?.cancelWindup?.();
    return true;
  }

  /** Frees the player; given the time, they are safe from a new pin for the pin's grace seconds. */
  releasePin(time = null) {
    if (!this.pin) return false;
    if (time !== null) this.pinGraceUntil = time + this.pin.grace;
    this.pin = null;
    return true;
  }

  clearEffects() {
    this.pin = null;
    this.weapons?.current?.cancelWindup?.();
    this.effects.clear();
    this.controller.speedMultiplier = 1;
  }

  dispose() {
    this.clearEffects();
    super.dispose();
  }

  update(dt, ctx) {
    this.position.x = this.controller.x;
    this.position.y = this.controller.y ?? 0;
    this.position.z = this.controller.z;
    this.weapons.update(dt, ctx);
    this.effects.prune(ctx.time);
    if (this.pin?.over(ctx.time)) this.releasePin(ctx.time);
    this.syncStats(ctx.time);
  }
}
