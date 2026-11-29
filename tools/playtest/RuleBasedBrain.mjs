import { Brain } from './Brain.mjs';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// A 32-bit sequence with a valid stream even when the seed is zero.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
  };
}

export class RuleBasedBrain extends Brain {
  constructor({ skill = 0.6, seed = 1 } = {}) {
    super();
    this.error = 1 - skill;
    this.random = seededRandom(seed);
    this.readyAt = 0;
    this.lapseUntil = 0;
  }

  decide({ position, enemies, waypoint, weapon, inventory, time, yaw, stuckFor = 0 }) {
    const target = enemies.reduce((best, enemy) =>
      !best || distance(position, enemy) < distance(position, best) ? enemy : best, null);
    const targetKey = target?.id ?? target;
    if (targetKey !== this.targetKey || time < this.lastTime) {
      this.targetKey = targetKey;
      this.readyAt = time + 2 * this.error;
      this.lapseUntil = time;
    }
    this.lastTime = time;
    const aim = target || waypoint;
    const range = aim ? distance(position, aim) : 0;
    const inRange = Boolean(target?.visible && Math.hypot(range, target.y - position.y) <= weapon.range);
    const reload = weapon.ammo === 0 && weapon.reserve > 0 && !weapon.reloading;
    const dry = weapon.ammo === 0 && weapon.reserve === 0;
    const spare = inventory.findIndex((item, index) => item && index !== weapon.index &&
      (item.ammo > 0 || item.reserve > 0 || item.range > 0 && item.ammo === null));
    const combatSlots = inventory.flatMap((item, index) => item?.range > 0 ? [index] : []);
    const alternate = combatSlots[Math.floor(time / 15) % combatSlots.length];
    const slot = dry && spare >= 0 ? spare : !target && inventory[alternate]?.range > 0 &&
      alternate !== weapon.index ? alternate : undefined;
    if (target && time >= this.readyAt && time >= this.lapseUntil && this.error > 0 &&
        this.random() < 0.18 * this.error) {
      this.lapseUntil = time + 1.5 * this.error;
    }
    if (target && (time < this.readyAt || time < this.lapseUntil)) {
      return { forward: false, back: false, left: false, right: false,
        fire: false, reload, slot, interact: false };
    }

    const aimError = target && this.error > 0 ? this.error : 0;
    const yawError = aimError && (2 * this.random() - 1) * 0.75 * aimError;
    const pitchError = aimError && (2 * this.random() - 1) * 0.45 * aimError;
    const avoid = stuckFor >= 3;
    return {
      yaw: aim ? Math.atan2(position.x - aim.x, position.z - aim.z) + yawError : yaw,
      pitch: target ? Math.atan2(target.y - position.y, range) + pitchError : 0,
      forward: !avoid && (target ? !inRange : range > 0.2),
      back: !avoid && inRange && weapon.range > 4 && range < 5,
      left: avoid && Math.floor(time) % 2 === 0,
      right: avoid && Math.floor(time) % 2 === 1,
      fire: inRange && !weapon.reloading && weapon.ammo !== 0,
      reload,
      slot,
      interact: !target && time % 5 < 4,
    };
  }
}
