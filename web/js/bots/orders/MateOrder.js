/**
 * What the single-player person told one AI teammate to do (G81): the per-AI part of a SquadOrder. A small value
 * object; the brain's behaviours read it through the SquadOrder (`spotFor`, `itemFor`, `reaches`) and never ask
 * which kind it is. A new kind of order is a new subclass that answers these three questions its own way.
 */
export class MateOrder {
  /** @param {string} kind  the name the HUD shows (SquadOrderLine) */
  constructor(kind) {
    if (new.target === MateOrder) throw new TypeError('MateOrder is abstract');
    this.kind = kind;
  }

  /** The place the AI keeps to ({x, z, yaw}), walked back to when pushed off it; null: none (it follows). */
  get spot() {
    return null;
  }

  /** The point its helping is leashed to (SquadOrder.LEASH); null: not leashed. */
  get anchor() {
    return this.spot;
  }

  /** The thing on the ground it is sent to pick up ({id, x, z, radius}); null: none. */
  get item() {
    return null;
  }
}

/** The default (G51): follow the person, help anyone, pick up what lies near him. */
export class FollowOrder extends MateOrder {
  constructor() {
    super('follow');
  }
}

/** Hold here (G74b): keep to `spot`, still fight, and help only within the leash of it. */
export class HoldOrder extends MateOrder {
  constructor(spot, kind = 'hold') {
    super(kind);
    this._spot = Object.freeze({ x: spot.x, z: spot.z, yaw: spot.yaw ?? 0 });
  }

  get spot() {
    return this._spot;
  }
}

/** Go there (G81): walk to the place the person pointed at and hold it, exactly as a hold there. */
export class GoToOrder extends HoldOrder {
  constructor(spot) {
    super(spot, 'goto');
  }
}

/**
 * Pick that up (G81): walk to the weapon the person pointed at and press E by it (FetchBehaviour), then follow
 * again. Not leashed: the errand is short, and the AI still stops to fight or help on the way.
 */
export class FetchOrder extends MateOrder {
  constructor(item) {
    super('fetch');
    this._item = Object.freeze({ id: item.id, x: item.x, z: item.z, radius: item.radius ?? 1.2 });
  }

  get item() {
    return this._item;
  }
}
