import { EVENTS } from '../game/events.js';
import { aimInput } from './AimInput.js';

/**
 * The local player's scope or aim down sights. Pure state, no camera or DOM.
 *
 * The weapon in hand supplies `scopeZoom` or `adsZoom`. The same request can also reach the weapon's
 * own secondary action (healing with a bandage). Reloading, switching and losing control drop aim.
 *
 * It follows `loadout.current` (a LoadoutHolder single player, a RemoteLoadout online): the weapon object
 * is remembered when aim starts, and any other object there means the player switched.
 */
export class AimState {
  /**
   * @param {object} options
   * @param {EventBus} options.events
   * @param {string} options.ownerId  only this player's clicks count
   * @param {{current: object|null}} options.loadout
   * @param {() => boolean} [options.canAct]  false while dead, downed or between rounds
   * @param {() => string} [options.aimMode]  the player's toggle or hold setting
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
      events.on(EVENTS.WEAPON_PICKED_UP, detail => {
        // An online mirror may keep the same weapon object when a pickup replaces it with the same model.
        const weapon = this.aimedWeapon;
        if (weapon && detail?.ownerId === ownerId && detail.droppedId === weapon.id) this.cancel();
      }),
      events.on(EVENTS.WEAPON_RELOAD_STARTED, detail => {
        if (detail?.ownerId === ownerId) this.cancel();
      }),
    ];
  }

  get scoped() {
    return this._weapon?.scopeZoom > 0;
  }

  get active() {
    return this._weapon !== null;
  }

  /** The view magnification: 1 with the scope down, the weapon's `scopeZoom` with it up. */
  get zoom() {
    return this._weapon?.scopeZoom ?? 1;
  }

  get aimedWeapon() {
    return this._weapon?.adsZoom > 0 ? this._weapon : null;
  }

  raise() {
    const weapon = this.loadout.current;
    if (!this._canAim(weapon)) return false;
    this._weapon = weapon;
    return true;
  }

  /** Lowers aim if the situation no longer allows it. Call once a frame. */
  update() {
    if (!this.active) return;
    const weapon = this._weapon;
    if (this.loadout.current !== weapon || !this._canAim(weapon)) this.cancel();
  }

  _canAim(weapon) {
    return weapon != null && !weapon.reloading && this.canAct() && (weapon.scopeZoom > 0 || weapon.adsZoom > 0);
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
