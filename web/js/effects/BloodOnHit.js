import { Enemy } from '../enemies/Enemy.js';
import { EVENTS } from '../game/events.js';

const BODY_HEIGHT = 1.8;

/**
 * Observer: turns `entity.damaged` on a zombie into a BloodSpray splash at the place it was hit. Pure
 * logic. Blood is only drawn, never simulated, so every browser makes its own from the events it hears:
 * in single player from the session's own, online from the `entity.damaged` the server relays.
 */
export class BloodOnHit {
  /**
   * @param {EventBus} events
   * @param {BloodSpray} spray
   * @param {{locate?: (id: string) => ({x: number, z: number}|null|undefined)}} [options]
   *   locate: where a shooter (by id) stands, so the blood flies the way the hit was going; without
   *   it, or for a shooter it cannot find, the blood sprays all round
   */
  constructor(events, spray, { locate = () => null } = {}) {
    this.spray = spray;
    this.locate = locate;
    this._at = { x: 0, y: 0, z: 0 };
    this._direction = { x: 0, z: 0 };
    this._unsubscribe = events.on(EVENTS.ENTITY_DAMAGED, detail => this.onDamaged(detail));
  }

  /** @returns {boolean} whether blood was spilled */
  onDamaged({ entity, info, amount }) {
    // Zombies only (an online stand-in is made from the Enemy prototype); fire burns without a spray.
    if (!(entity instanceof Enemy) || info.kind === 'fire' || !(amount > 0)) return false;
    const head = info.hitPart === 'head';
    const base = entity.position;
    const height = entity.height ?? BODY_HEIGHT;
    const at = this._at;
    at.x = base.x;
    at.z = base.z;
    // A headshot bleeds from the head, anything else from the chest.
    at.y = (base.y ?? 0) + (head ? (entity.headHeight ?? height - 0.4) + 0.12 : height * 0.62);
    const shooter = info.kind === 'explosion' ? null : this.locate(info.sourceId);
    let direction = null;
    if (shooter) {
      direction = this._direction;
      direction.x = base.x - shooter.x;
      direction.z = base.z - shooter.z;
    }
    this.spray.splash(at, direction, { amount, head, floorY: base.y ?? 0 });
    return true;
  }

  dispose() {
    this._unsubscribe();
  }
}
