import { Weapon } from './Weapon.js';
import { EVENTS } from '../game/events.js';

/**
 * A gun loaded one round at a time (a revolver's chambers, a pump shotgun's tube).
 *
 * Reloading first takes `openSeconds` (swing the cylinder out, tip the gun), then puts in one round
 * every `roundSeconds`, each with a ROUND_LOADED event, until the gun is full or the reserve runs out;
 * then WEAPON_RELOADED. Reload-rate effects (adrenaline) speed the whole thing up, as for any gun.
 * Pulling the trigger with at least one round in stops the reload and fires, so a single loaded round
 * is already a shot; the stopped reload also sends WEAPON_RELOADED, with `interrupted: true`.
 */
export class RoundByRoundWeapon extends Weapon {
  constructor({ openSeconds, roundSeconds, magazine, ...config }) {
    if (!Number.isFinite(openSeconds) || openSeconds < 0 || !Number.isFinite(roundSeconds) || roundSeconds <= 0) {
      throw new TypeError('Invalid round-by-round reload timing');
    }
    super({ ...config, magazine, reloadSeconds: openSeconds + roundSeconds * magazine });
    this.openSeconds = openSeconds;
    this.roundSeconds = roundSeconds;
  }

  get firesDuringReload() {
    return true;
  }

  fire(ctx) {
    this.update(0, ctx);
    if (this.reloading && this.ammo > 0 && ctx.time + 1e-9 >= this.nextFireAt) {
      if (this.friendlyFireBlocked(ctx, this.createShot(ctx))) return false;
      this._endReload(ctx, true);
    }
    return super.fire(ctx);
  }

  reload(ctx) {
    this.update(0, ctx);
    if (this.reloading || this.ammo === this.magazine || this.reserve === 0) return false;
    this._startReload(ctx, this.openSeconds + this.roundSeconds);
    return true;
  }

  update(dt, ctx) {
    if (!this.reloading) return;
    this._advanceReloadClock(ctx);
    while (this.reloading && ctx.time + 1e-9 >= this.reloadEndsAt) {
      this.ammo++;
      this.reserve--;
      ctx.events.emit(EVENTS.ROUND_LOADED, { ownerId: this.ownerId, weaponId: this.id, ...this.ammoSnapshot() });
      if (this.ammo < this.magazine && this.reserve > 0) this.reloadEndsAt += this.roundSeconds;
      else this._endReload(ctx, false);
    }
  }

  /** Real seconds until the last round is in, not just the next one. */
  reloadSecondsLeft(time) {
    if (!this.reloading) return null;
    const after = Math.max(0, Math.min(this.magazine - this.ammo, this.reserve) - 1);
    const work = Math.max(0, this.reloadEndsAt - time) + after * this.roundSeconds;
    return this._reloadEffects ? this._reloadEffects.timeToAccumulate('reloadRate', time, work) : work;
  }

  _endReload(ctx, interrupted) {
    this.reloadEndsAt = null;
    ctx.events.emit(EVENTS.WEAPON_RELOADED, {
      ownerId: this.ownerId, weaponId: this.id, ...this.ammoSnapshot(), interrupted,
    });
  }
}
