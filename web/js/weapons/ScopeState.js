import { EVENTS } from '../game/events.js';
import { aimInput } from './AimInput.js';

/**
 * Whether the local player is looking down a scope. Pure state, no camera or DOM: ScopeView reads it.
 *
 * Right click (SECONDARY_REQUESTED) aims when the weapon in hand has a `scopeZoom` (Weapon, null by
 * default; the sniper has one). Weapons without a scope are left alone, so the click goes on to whatever
 * that weapon does with it (the bandage heals the teammate in front). The scope drops by itself when the
 * hand changes weapon, a reload starts, or the player can no longer act.
 *
 * It follows `loadout.current` (a LoadoutHolder single player, a RemoteLoadout online): the weapon object
 * is remembered when the scope goes up, and any other object there means the player switched.
 */
export class ScopeState {
  /**
   * @param {object} options
   * @param {EventBus} options.events
   * @param {string} options.ownerId  only this player's clicks count
   * @param {{current: object|null}} options.loadout
   * @param {() => boolean} [options.canAct]  false while dead, downed or between rounds
   */
  constructor({ events, ownerId, loadout, canAct = () => true, aimMode = () => 'toggle' }) {
    this.ownerId = ownerId;
    this.loadout = loadout;
    this.canAct = canAct;
    this._weapon = null;
    this._unsubscribe = [
      events.on(EVENTS.SECONDARY_REQUESTED, request => {
        if (request?.ownerId === ownerId) aimInput(aimMode()).press(this);
      }),
      events.on(EVENTS.SECONDARY_RELEASED, request => {
        if (request?.ownerId === ownerId) aimInput(aimMode()).release(this);
      }),
      events.on(EVENTS.WEAPON_CHANGED, detail => {
        if (detail?.ownerId === ownerId) this.update();
      }),
      events.on(EVENTS.WEAPON_RELOAD_STARTED, detail => {
        if (detail?.ownerId === ownerId) this.cancel();
      }),
    ];
  }

  get scoped() {
    return this.active;
  }

  get active() {
    return this._weapon !== null;
  }

  /** The view magnification: 1 with the scope down, the weapon's `scopeZoom` with it up. */
  get zoom() {
    return this._weapon?.scopeZoom ?? 1;
  }

  raise() {
    const weapon = this.loadout.current;
    if (!(weapon?.scopeZoom > 0) || weapon.reloading || !this.canAct()) return false;
    this._weapon = weapon;
    return true;
  }

  /** Lowers the scope if the situation no longer allows it. Call once a frame. */
  update() {
    if (!this.scoped) return;
    const weapon = this._weapon;
    if (this.loadout.current !== weapon || weapon.reloading || !this.canAct()) this.cancel();
  }

  cancel() {
    this._weapon = null;
  }

  dispose() {
    for (const unsubscribe of this._unsubscribe) unsubscribe();
    this._unsubscribe.length = 0;
    this.cancel();
  }
}
