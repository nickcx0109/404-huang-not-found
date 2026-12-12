import { EVENTS } from '../game/events.js';

export class Weapon {
  constructor({ id, magazine, reserve, reloadSeconds, cooldownSeconds, fireMode }) {
    if (new.target === Weapon) throw new TypeError('Weapon is abstract');
    if (!Number.isInteger(magazine) || magazine <= 0 || !Number.isInteger(reserve) || reserve < 0 ||
        !Number.isFinite(reloadSeconds) || reloadSeconds <= 0 ||
        !Number.isFinite(cooldownSeconds) || cooldownSeconds <= 0 || typeof fireMode?.fire !== 'function') {
      throw new TypeError('Invalid weapon configuration');
    }
    this.id = id;
    this.magazine = magazine;
    this.ammo = magazine;
    this.reserve = reserve;
    this.maxReserve = reserve;
    this.reloadSeconds = reloadSeconds;
    this.cooldownSeconds = cooldownSeconds;
    this.fireMode = fireMode;
    this.ownerId = null;
    this.nextFireAt = 0;
    this.reloadEndsAt = null;
  }

  get reloading() {
    return this.reloadEndsAt !== null;
  }

  /** Which loadout slot the weapon goes in: 'primary', 'sidearm' or 'melee'. Guns are primary unless they say otherwise. */
  get slot() {
    return 'primary';
  }

  /** False for weapons that never run out (melee): fire does not spend a round and reload does nothing. */
  get usesAmmo() {
    return true;
  }

  /** True when pulling the trigger mid-reload stops the reload and fires (a gun loaded one round at a time). */
  get firesDuringReload() {
    return false;
  }

  get canRefill() {
    return this.usesAmmo && (this.ammo < this.magazine || this.reserve < this.maxReserve);
  }

  /** Fresh plain event state; non-ammunition weapons report null counts. */
  ammoSnapshot() {
    return { ammo: this.usesAmmo ? this.ammo : null, reserve: this.usesAmmo ? this.reserve : null };
  }

  fire(ctx, { aiming = false } = {}) {
    this.update(0, ctx);
    if (this.reloading || (this.usesAmmo && this.ammo === 0) || ctx.time + 1e-9 < this.nextFireAt) return false;
    const shot = this.createShot(ctx, aiming);
    if (this.friendlyFireBlocked(ctx, shot)) return false;
    if (this.usesAmmo) this.ammo--;
    this.nextFireAt = ctx.time + this.cooldownSeconds;
    const hit = this.fireMode.fire(shot, ctx, this.ownerId, this.id);
    this.onFired(ctx, hit);
    ctx.events.emit(EVENTS.WEAPON_FIRED, { ownerId: this.ownerId, weaponId: this.id, ...this.ammoSnapshot(), hit });
    return true;
  }

  friendlyFireBlocked(ctx, shot) {
    const owner = ctx.session?.playerById?.(this.ownerId);
    return owner?.avoidFriendlyFire === true && this.teammateInPath(ctx, shot);
  }

  teammateInPath(ctx, shot) {
    return this.usesAmmo && (ctx.teammateTargets?.blocks(shot, ctx, this.ownerId,
      this.fireMode.spreadAt?.(ctx.time, shot.spread) ?? shot.spread) ?? false);
  }

  createShot(ctx) {
    throw new Error('Implement Weapon.createShot');
  }

  onFired(ctx, hit) {}

  reload(ctx) {
    this.update(0, ctx);
    if (!this.usesAmmo || this.reloading || this.ammo === this.magazine || this.reserve === 0) return false;
    this._startReload(ctx, this.reloadSeconds);
    return true;
  }

  /** Stops a reload in progress without loading anything (the owner went down). Rounds already in stay in. */
  cancelReload(ctx) {
    if (!this.reloading) return false;
    this.reloadEndsAt = null;
    ctx.events.emit(EVENTS.WEAPON_RELOADED, {
      ownerId: this.ownerId, weaponId: this.id, ...this.ammoSnapshot(), interrupted: true, cancelled: true,
    });
    return true;
  }

  update(dt, ctx) {
    if (!this.reloading) return;
    this._advanceReloadClock(ctx);
    if (ctx.time + 1e-9 < this.reloadEndsAt) return;
    const amount = Math.min(this.magazine - this.ammo, this.reserve);
    this.ammo += amount;
    this.reserve -= amount;
    this.reloadEndsAt = null;
    ctx.events.emit(EVENTS.WEAPON_RELOADED, { ownerId: this.ownerId, weaponId: this.id, ...this.ammoSnapshot() });
  }

  /**
   * Real seconds until the current reload finishes, with the owner's reload-rate effects (and their expiry) applied.
   * `reloadEndsAt` alone is in unbuffed seconds, so a view timed by it would be cut short. Null when not reloading.
   */
  reloadSecondsLeft(time) {
    if (!this.reloading) return null;
    const work = Math.max(0, this.reloadEndsAt - time);
    return this._reloadEffects ? this._reloadEffects.timeToAccumulate('reloadRate', time, work) : work;
  }

  /**
   * Pulls `reloadEndsAt` closer by however much the owner's reload-rate effects sped up the time since the
   * last update, so a buffed reload finishes early. Subclasses that reload differently call it too.
   */
  _advanceReloadClock(ctx) {
    const effects = this._ownerEffects(ctx);
    this._reloadEffects = effects;
    const from = this._reloadUpdatedAt ?? ctx.time;
    const elapsed = effects?.elapsed('reloadRate', from, ctx.time) ?? ctx.time - from;
    this.reloadEndsAt -= elapsed - (ctx.time - from);
    this._reloadUpdatedAt = ctx.time;
  }

  /** Starts the reload clock and announces the reload with how long it will really take. */
  _startReload(ctx, seconds) {
    this.reloadEndsAt = ctx.time + seconds;
    this._reloadUpdatedAt = ctx.time;
    this._reloadEffects = this._ownerEffects(ctx);
    ctx.events.emit(EVENTS.WEAPON_RELOAD_STARTED, {
      ownerId: this.ownerId, weaponId: this.id, ...this.ammoSnapshot(),
      duration: this.reloadSecondsLeft(ctx.time),
    });
  }

  _ownerEffects(ctx) {
    return ctx.players?.find(player => player.id === this.ownerId)?.effects ?? null;
  }

  /** Fill ammunition and cancel a reload. Pass the gameplay context to publish the change. */
  refill(ctx) {
    if (!this.canRefill) return false;
    this.ammo = this.magazine;
    this.reserve = this.maxReserve;
    this.reloadEndsAt = null;
    ctx?.events.emit(EVENTS.WEAPON_REFILLED, { ownerId: this.ownerId, weaponId: this.id, ...this.ammoSnapshot() });
    return true;
  }

  /** Right mouse button. Most weapons have no second action; items like the bandage override it. */
  secondary(ctx) {
    return false;
  }

  /**
   * How much a right click zooms the view in through this weapon's scope (3 = three times), or null when it
   * has none. The scope itself is client view state (AimState).
   */
  get scopeZoom() {
    return null;
  }

  /** Mild zoom when aiming down the gun's sights, or null if it offers no ADS spread. */
  get adsZoom() {
    return null;
  }

  /** Called when the player puts this weapon away for another slot. Reloads carry on; timed uses override this. */
  holster(ctx) {}

  /**
   * True when this, in hand, keeps the hands busy (a fuel barrel): the holder does not switch to another slot
   * until it leaves the hands.
   */
  get locksHands() {
    return false;
  }

  /** True when the owner can use this while a zombie holds them to the ground (a gun or a blade; not a carried item). */
  get usableWhilePinned() {
    return true;
  }

  /** True while using this keeps the owner's feet still (a bandage being applied). They can still look around. */
  get holdsOwnerStill() {
    return false;
  }

  /**
   * A timed action in progress (e.g. a bandage being applied), as { fraction, ownerId, targetId }, or null.
   * The HUD draws it as a progress bar.
   */
  progress(time) {
    return null;
  }

  /** How much is left of something that runs down without rounds (a chainsaw's battery), 0..1, or null. */
  get charge() {
    return null;
  }

  /** True once there is nothing left of the weapon to use (an item stack that ran out); the holder then drops it. */
  get depleted() {
    return false;
  }

  /**
   * Whether picking up `other` would top this one up instead of replacing it. Guns never stack:
   * taking a second rifle swaps it like any other gun.
   */
  canAbsorb(other) {
    return false;
  }

  /** Whether this weapon, already carried, makes picking up `other` pointless (a full stack of the same item). */
  refuses(other) {
    return false;
  }

  /** Takes what it can from `other` (see canAbsorb). @returns {boolean} whether `other` is now used up */
  absorb(other) {
    return false;
  }

  /**
   * What the player keeps of this weapon when they move to another level, as plain finite numbers
   * (an endless reserve is left out). Subclasses with other state (stacks, batteries) add to it.
   */
  carryState() {
    return finiteFields({ ammo: this.ammo, reserve: this.reserve });
  }

  /** Takes back what carryState saved. Missing or out-of-range numbers keep the fresh value. */
  restoreCarry(state) {
    this.ammo = wholeIn(state?.ammo, 0, this.magazine, this.ammo);
    this.reserve = wholeIn(state?.reserve, 0, this.maxReserve, this.reserve);
  }

  /** Called when the weapon leaves a player's hands (dropped on the ground): an unfinished reload is lost. */
  drop() {
    this.ownerId = null;
    this.reloadEndsAt = null;
  }
}

/** The entries of `fields` whose values are finite numbers. */
export function finiteFields(fields) {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => Number.isFinite(value)));
}

/** `value` when it is an integer in [min, max], otherwise `fallback`. */
export function wholeIn(value, min, max, fallback) {
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}
