import { BotBehaviour } from './BotBehaviour.js';
import { Loadout, SLOT } from '../Loadout.js';

/** How close (centre to centre) the bot walks before pressing E; pickups take the player's edge within their radius. */
const REACH_MARGIN = 0.1;

/** Per loadout slot: whether a picked-up item for it would help. Slots not listed (throwables) are skipped. */
const SLOT_WANTS = Object.freeze({
  primary: loadout => !Loadout.usable(loadout.at(SLOT.primary)),
  special: loadout => !loadout.at(SLOT.special),
  healing: loadout => loadout.bandages < (loadout.at(SLOT.healing)?.maxCount ?? 2),
  booster: loadout => !loadout.at(SLOT.booster),
});

/**
 * An item the player has seen lies near the road and is worth having (a gun when the bot has none or it is
 * empty, a bandage or adrenaline when the slot has room, a melee weapon for the empty special slot, an ammo
 * box when the reserve runs low): walk over and press E. Only when nothing dangerous is close. An item that
 * E did not take is left alone for a while, as a player would after seeing the prompt say FULL.
 */
export class LootBehaviour extends BotBehaviour {
  constructor({ safeDistance = 10, retrySeconds = 15 } = {}) {
    super('loot');
    this.safeDistance = safeDistance;
    this.retrySeconds = retrySeconds;
    this.tried = new Map();
    this.item = null;
    this.nextPressAt = 0;
  }

  /** Whether `item` (a remembered sighting) is worth a detour for this loadout at `time`. */
  static worth(item, loadout, time) {
    if (item.kind === 'ammo') return item.crate?.ready?.(time) !== false && loadout.reserveShare < 0.5;
    const weapon = item.weapon;
    if (!weapon || !(loadout.holder?.canEquip?.(weapon) ?? true)) return false;
    return SLOT_WANTS[weapon.slot]?.(loadout) ?? false;
  }

  /** Whether this bot may go for `item` at all (a subclass can keep it on a leash). */
  allows(item, brain) {
    return true;
  }

  choose(brain) {
    const self = brain.self;
    let best = null;
    let bestDistance = brain.skill.lootRadius;
    for (const item of brain.knownItems.values()) {
      if ((this.tried.get(item.id) ?? -Infinity) > brain.time) continue;
      if (!this.allows(item, brain)) continue;
      const distance = Math.hypot(item.x - self.x, item.z - self.z);
      if (distance > bestDistance || !LootBehaviour.worth(item, brain.loadout, brain.time)) continue;
      best = item;
      bestDistance = distance;
    }
    return best;
  }

  wants(brain) {
    if (brain.awareness.nearestDistance(brain.time) <= this.safeDistance) return false;
    this.item = this.choose(brain);
    return Boolean(this.item);
  }

  update(dt, brain) {
    const item = this.item;
    if (!item) return;
    const self = brain.self;
    const distance = Math.hypot(item.x - self.x, item.z - self.z);
    if (distance > item.radius + 0.35 - REACH_MARGIN) {
      brain.walkTo(item, { sprint: false });
      return;
    }
    brain.standStill();
    if (brain.time < this.nextPressAt) return;
    this.nextPressAt = brain.time + 0.4;
    brain.command.interact = true;
    this.tried.set(item.id, brain.time + this.retrySeconds);
    brain.knownItems.delete(item.id);
  }
}
