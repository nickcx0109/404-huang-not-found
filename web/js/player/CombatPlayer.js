import { TimedEffects } from './TimedEffects.js';
import { Entity } from '../entities/Entity.js';
import { DownedHealth } from './DownedHealth.js';
import { WeaponHolder } from '../weapons/WeaponHolder.js';
import { PLAYER_BODY } from './PlayerBody.js';
import { PinnedState } from './PinnedState.js';

export class CombatPlayer extends Entity {
  /** `weapons` defaults to a plain WeaponHolder; gameplay passes a LoadoutHolder. */
  constructor(id, controller, events, weapons = new WeaponHolder(id, events)) {
    super(id, controller);
    this.controller = controller;
    this.body = PLAYER_BODY;
    this.effects = new TimedEffects();
    this.downed = false;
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

  /**
   * A zombie pins this player: true when it took hold. A downed, dead, already pinned or just-freed player
   * (the grace time) cannot be pinned.
   */
  pinBy(holder, time, seconds, grace = 0) {
    if (this.pin || this.downed || !this.damageable.alive || time < this.pinGraceUntil) return false;
    this.pin = new PinnedState(holder, time, seconds, grace);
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
