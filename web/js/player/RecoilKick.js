import { EVENTS } from '../game/events.js';

const DEGREES = Math.PI / 180;

/**
 * Gun recoil: each shot of the player's gun kicks the view up (and a little to one side). The kick lands
 * almost at once and part of it comes back down over a quarter second, so firing again and again walks the
 * aim upward and the player has to pull down. How hard each weapon kicks, and how much of that kick comes
 * back, comes from `register`, so a new gun only adds one line and weapons without an entry (melee,
 * throwables) do not kick.
 * Pure numbers: whoever owns the camera applies `update`'s result to it.
 */
export class RecoilKick {
  constructor(events, ownerId, { rng = Math.random, settleRate = 40, recoverRate = 8, recoverShare = 0.6 } = {}) {
    this.ownerId = ownerId;
    this.rng = rng;
    this.settleRate = settleRate;
    this.recoverRate = recoverRate;
    this.recoverShare = checkedShare(recoverShare);
    this.table = new Map();
    this.pending = { pitch: 0, yaw: 0 };
    this.recovering = { pitch: 0, yaw: 0 };
    this._out = { pitch: 0, yaw: 0 };
    this._unsubscribe = events.on(EVENTS.WEAPON_FIRED, detail => {
      if (detail.ownerId === this.ownerId) this.kick(detail.weaponId);
    });
  }

  /** Every gun's kick (degrees up per shot, most it swings sideways); single player and online share it. */
  static standard(events, ownerId, options) {
    return new RecoilKick(events, ownerId, options)
      // The pistol jumps visibly but comes back almost whole before the next shot (0.4 s): 3.8 degrees up (the view peaks near 2.3 while it is already coming back), 80% returns.
      .register('pistol', { pitch: 3.8, yaw: 0.8, recoverShare: 0.8 })
      // The rifle fires about ten rounds a second: 1.8 degrees a shot walks the aim up about 7 degrees a second of full auto.
      .register('rifle', { pitch: 1.8, yaw: 0.6 })
      .register('smg', { pitch: 0.6, yaw: 0.45 })
      .register('shotgun', { pitch: 4.5, yaw: 0.8 })
      .register('sniper', { pitch: 5, yaw: 0.6 })
      .register('revolver', { pitch: 4, yaw: 0.6 });
  }

  /**
   * @param {{pitch: number, yaw?: number, recoverShare?: number}} kick  degrees up per shot, the most it can
   *   swing sideways, and the share (0..1) of it that comes back down; the rest stays until the player pulls it down
   */
  register(weaponId, { pitch, yaw = 0, recoverShare = this.recoverShare }) {
    if (!(pitch >= 0) || !(yaw >= 0)) throw new RangeError('Invalid recoil for ' + weaponId);
    this.table.set(weaponId, Object.freeze({
      pitch: pitch * DEGREES, yaw: yaw * DEGREES, recoverShare: checkedShare(recoverShare),
    }));
    return this;
  }

  kick(weaponId) {
    const strength = this.table.get(weaponId);
    if (!strength) return false;
    const yaw = (this.rng() * 2 - 1) * strength.yaw;
    this.pending.pitch += strength.pitch;
    this.pending.yaw += yaw;
    this.recovering.pitch += strength.pitch * strength.recoverShare;
    this.recovering.yaw += yaw * strength.recoverShare;
    return true;
  }

  /** @returns {{pitch: number, yaw: number}} radians to add to the view this frame (reused object) */
  update(dt) {
    const settle = 1 - Math.exp(-this.settleRate * dt);
    const recover = 1 - Math.exp(-this.recoverRate * dt);
    const out = this._out;
    out.pitch = this.pending.pitch * settle - this.recovering.pitch * recover;
    out.yaw = this.pending.yaw * settle - this.recovering.yaw * recover;
    this.pending.pitch -= this.pending.pitch * settle;
    this.pending.yaw -= this.pending.yaw * settle;
    this.recovering.pitch -= this.recovering.pitch * recover;
    this.recovering.yaw -= this.recovering.yaw * recover;
    return out;
  }

  dispose() {
    this._unsubscribe();
  }
}

function checkedShare(share) {
  if (!(share >= 0 && share <= 1)) throw new RangeError('Recover share must be between 0 and 1');
  return share;
}
