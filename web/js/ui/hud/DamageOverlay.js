import { EVENTS } from '../../game/events.js';
import { HudWidget } from './HudWidget.js';
import { HealthMeter } from './logic/HealthMeter.js';
import { DamagePulse } from './logic/DamagePulse.js';
import { HitDirection } from './logic/HitDirection.js';

/**
 * Being hurt, full screen: a red glow floods the half of the screen the hit came from (left, right,
 * top for ahead, bottom for behind) and fades in about half a second. Each side has its own pulse,
 * so zombies on both sides light both halves. At low health the whole edge pulses slowly and goes soft.
 */
export class DamageOverlay extends HudWidget {
  /**
   * @param {Document} doc
   * @param {{pulse?: () => DamagePulse, meter?: HealthMeter}} [options]  `pulse` makes one side's pulse
   */
  constructor(doc, { pulse = () => new DamagePulse(), meter = new HealthMeter() } = {}) {
    super(doc, 'damage');
    this.meter = meter;
    this.blur = this.part('div', 'hud-damage__blur');
    this.low = this.part('div', 'hud-damage__low');
    /** One glowing layer and pulse per screen side, in HitDirection.SIDES order. */
    this.sides = HitDirection.SIDES.map(side => ({
      ...side,
      el: this.part('div', 'hud-damage__hit hud-damage__hit--' + side.name),
      pulse: pulse(),
      shown: 0,
    }));
    this._pending = [];
  }

  /** The side layer named `name` ('front', 'right', 'back', 'left'). */
  side(name) {
    return this.sides.find(side => side.name === name) ?? null;
  }

  bind(events, playerId) {
    // Only remember the hits here; where they came from is worked out in sync() from plain numbers.
    this.listen(events, EVENTS.ENTITY_DAMAGED, detail => {
      if (detail.entity.id !== playerId || !(detail.amount > 0)) return;
      this._pending.push({ sourceId: detail.info?.sourceId ?? null, amount: detail.amount });
    });
  }

  sync(status) {
    const change = this.meter.set(status.health, status.maxHealth);
    if (change !== 'same') {
      this.el.classList.toggle('is-low', this.meter.low && this.meter.health > 0);
      this.el.classList.toggle('is-dead', this.meter.health <= 0);
    }
    if (this._pending.length === 0) return;
    for (const { sourceId, amount } of this._pending) {
      const threat = status.threats.find(candidate => candidate.id === sourceId);
      // Unknown attacker: let it come from below, like sinking to the ground.
      const angle = threat ? HitDirection.angle(status.x, status.z, status.yaw, threat.x, threat.z) : Math.PI;
      const share = amount / (status.maxHealth > 0 ? status.maxHealth : 100);
      for (const side of this.sides) side.pulse.hit(share, HitDirection.share(angle, side.angle));
    }
    this._pending.length = 0;
  }

  advance(dt) {
    for (const side of this.sides) {
      const level = side.pulse.level;
      if (level !== side.shown) {
        side.shown = level;
        side.el.style.opacity = level.toFixed(3);
      }
      side.pulse.update(dt);
    }
  }
}
