import { EVENTS } from '../game/events.js';

const DEGREES = Math.PI / 180;

/**
 * Each shot turns the player's aim as soon as it fires. The next shot starts from that aim,
 * and the player corrects it with the mouse. Weapons without a registered kick leave aim alone.
 */
export class RecoilKick {
  /** @param {(pitch: number, yaw: number) => void} turnAim  adds radians to the player's aim */
  constructor(events, ownerId, turnAim, { rng = Math.random } = {}) {
    this.rng = rng;
    this.turnAim = turnAim;
    this.table = new Map();
    this._unsubscribe = events.on(EVENTS.WEAPON_FIRED, detail => {
      if (detail.ownerId === ownerId) this.kick(detail.weaponId);
    });
  }

  /** Every gun's kick (degrees up per shot, most it swings sideways); single player and online share it. */
  static standard(events, ownerId, turnAim, options) {
    return new RecoilKick(events, ownerId, turnAim, options)
      .register('pistol', { pitch: 1.4, yaw: 0.25 })
      // At their maximum fire rates, the rifle and SMG climb about 9 and 8 degrees per second.
      .register('rifle', { pitch: 0.85, yaw: 0.22 })
      .register('smg', { pitch: 0.5, yaw: 0.18 })
      .register('shotgun', { pitch: 2.4, yaw: 0.45 })
      .register('sniper', { pitch: 2.8, yaw: 0.35 })
      .register('revolver', { pitch: 2.1, yaw: 0.4 });
  }

  /** @param {{pitch: number, yaw?: number}} kick  degrees up and maximum sideways swing per shot */
  register(weaponId, { pitch, yaw = 0 }) {
    if (!Number.isFinite(pitch) || pitch < 0 || !Number.isFinite(yaw) || yaw < 0) {
      throw new RangeError('Invalid recoil for ' + weaponId);
    }
    this.table.set(weaponId, Object.freeze({ pitch: pitch * DEGREES, yaw: yaw * DEGREES }));
    return this;
  }

  kick(weaponId) {
    const strength = this.table.get(weaponId);
    if (!strength) return false;
    this.turnAim(strength.pitch, (this.rng() * 2 - 1) * strength.yaw);
    return true;
  }

  dispose() {
    this._unsubscribe();
  }
}
