function clear(target) {
  for (const key in target) delete target[key];
  return target;
}

function replaceKeys(target, source) {
  clear(target);
  return Object.assign(target, source);
}

/**
 * Composite of everything the player can use with E (guns on the ground, ammo boxes, ...).
 * Each part has `take(player, ctx)` and `offerFor(player, out, time)`; the first part that can
 * act wins, in the order they were given. Blocked offers (`full` or `note`) are skipped while a
 * later part can act, and the first blocked offer is returned if no part can act.
 */
export class InteractionList {
  #fallbackOut = {};

  constructor(parts = []) {
    this.parts = parts.filter(Boolean);
  }

  take(player, ctx) {
    for (const part of this.parts) if (part.take(player, ctx)) return true;
    return false;
  }

  offerFor(player, out, time = 0) {
    let blocked = null;
    for (const part of this.parts) {
      const target = blocked ? clear(this.#fallbackOut) : out;
      const offer = part.offerFor(player, target, time);
      if (!offer) continue;
      if (!offer.full && !offer.note) {
        if (!blocked) return offer;
        if (!out) return offer === this.#fallbackOut ? { ...offer } : offer;
        return offer === this.#fallbackOut ? replaceKeys(out, offer) : offer;
      }
      if (!blocked) blocked = offer;
    }
    return blocked;
  }
}
