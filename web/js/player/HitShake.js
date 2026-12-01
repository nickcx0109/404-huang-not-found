import { Enemy } from '../enemies/Enemy.js';
import { HitReactions } from '../enemies/HitReaction.js';
import { EVENTS } from '../game/events.js';

const DEGREES = Math.PI / 180;

/**
 * Camera shake for a heavy melee hit: when the player's own blow lands on a zombie and its HitReaction
 * has a `shake`, the view dips and rings back to rest like a damped spring, starting only after the hit
 * stop (`freeze`), so the weapon stops first and the screen answers a moment later. Weapons whose
 * reaction has no shake (most guns) do nothing here.
 * Pure numbers like RecoilKick: whoever owns the camera applies `update`'s result (radians to add this
 * frame; over a whole shake they add up to zero, so the aim ends where it began). Client only: nothing
 * about it touches the simulation, so single player and online feel the same.
 */
export class HitShake {
  /**
   * @param {EventBus} events
   * @param {string} ownerId  whose blows shake the view
   * @param {{reactions?: HitReactions, rng?: () => number, frequency?: number, damping?: number}} [options]
   */
  constructor(events, ownerId, { reactions = HitReactions.standard(), rng = Math.random, frequency = 45, damping = 0.45 } = {}) {
    this.ownerId = ownerId;
    this.reactions = reactions;
    this.rng = rng;
    this.omega = frequency;
    this.zeta = damping;
    this.clock = 0;
    this.waiting = [];
    this.pitch = { x: 0, v: 0 };
    this.yaw = { x: 0, v: 0 };
    this._out = { pitch: 0, yaw: 0 };
    this._unsubscribe = events.on(EVENTS.ENTITY_DAMAGED, detail => this.onDamaged(detail));
  }

  /** @returns {boolean} whether a shake was scheduled */
  onDamaged({ entity, info }) {
    if (info.sourceId !== this.ownerId || !(entity instanceof Enemy)) return false;
    const reaction = this.reactions.forDamage(info);
    if (!reaction || !(reaction.shake > 0)) return false;
    this.waiting.push({ at: this.clock + reaction.freeze, degrees: reaction.shake });
    return true;
  }

  /** @returns {{pitch: number, yaw: number}} radians to add to the view this frame (reused object) */
  update(dt) {
    this.clock += dt;
    for (let index = this.waiting.length - 1; index >= 0; index--) {
      const shake = this.waiting[index];
      if (shake.at > this.clock) continue;
      // A kick downwards (the blow lands, the head dips) and a little to either side.
      this.pitch.v -= shake.degrees * DEGREES * this.omega;
      this.yaw.v += (this.rng() * 2 - 1) * shake.degrees * 0.5 * DEGREES * this.omega;
      this.waiting.splice(index, 1);
    }
    const out = this._out;
    out.pitch = this._advance(this.pitch, dt);
    out.yaw = this._advance(this.yaw, dt);
    return out;
  }

  /** Steps one damped spring exactly (stable for any dt) and returns how far it moved. */
  _advance(spring, dt) {
    if (spring.x === 0 && spring.v === 0) return 0;
    const w = this.omega;
    const z = this.zeta;
    const wd = w * Math.sqrt(1 - z * z);
    const decay = Math.exp(-z * w * dt);
    const cos = Math.cos(wd * dt);
    const sin = Math.sin(wd * dt);
    const before = spring.x;
    const x = decay * (spring.x * cos + ((spring.v + z * w * spring.x) / wd) * sin);
    const v = decay * (spring.v * cos - ((w * w * spring.x + z * w * spring.v) / wd) * sin);
    spring.x = x;
    spring.v = v;
    if (Math.abs(x) < 1e-6 && Math.abs(v) < 1e-4) {
      spring.x = 0;
      spring.v = 0;
      return -before;
    }
    return x - before;
  }

  dispose() {
    this._unsubscribe();
  }
}
