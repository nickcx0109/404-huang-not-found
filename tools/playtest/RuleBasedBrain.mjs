import { Brain } from './Brain.mjs';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class RuleBasedBrain extends Brain {
  decide({ position, enemies, waypoint, weapon, inventory, time, yaw, stuckFor = 0 }) {
    const target = enemies.reduce((best, enemy) =>
      !best || distance(position, enemy) < distance(position, best) ? enemy : best, null);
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
    const avoid = stuckFor >= 3;
    return {
      yaw: aim ? Math.atan2(position.x - aim.x, position.z - aim.z) : yaw,
      pitch: target ? Math.atan2(target.y - position.y, range) : 0,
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
