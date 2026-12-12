import { Weapon } from './Weapon.js';

/** A gun with separate hip and sighted spread, measured as the tangent of the cone's half-angle. */
export class AimedWeapon extends Weapon {
  constructor({ shot, adsSpread, adsZoom, ...weapon }) {
    super(weapon);
    this._hipShot = Object.freeze(shot);
    this._aimedShot = Object.freeze({ ...shot, spread: adsSpread });
    this._adsZoom = adsZoom;
  }

  get adsZoom() { return this._adsZoom; }

  createShot(ctx, aiming = false) {
    return aiming ? this._aimedShot : this._hipShot;
  }
}
