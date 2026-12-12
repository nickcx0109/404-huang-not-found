/**
 * How one kind of hit rocks a zombie: the numbers only, no Three.js and no DOM.
 *
 * The simulation half (`pauseFor`, `pushFor`) is what the server runs: how long the zombie stops
 * and how far it is knocked back, both growing with the damage dealt. The presentation half
 * (`lean`, `headBack`, `headshotBack`, `seconds`, `freeze`, `shake`) is what each browser draws: how
 * far the body tips back, how far the head snaps back, how long the reaction lasts, how long the
 * attacker's own view freezes (hit stop) and how hard their camera shakes afterwards.
 */
export class HitReaction {
  /**
   * @param {object} numbers
   * @param {number} numbers.pause         seconds a zombie stops after a hit, before damage adds more
   * @param {number} [numbers.pausePerDamage]  extra seconds per point of damage
   * @param {number} [numbers.push]        metres it is knocked back, before damage adds more
   * @param {number} [numbers.pushPerDamage]   extra metres per point of damage
   * @param {number} [numbers.pushLimit]      raises the ordinary knockback cap for this hit, in metres
   * @param {number} [numbers.headPause]   multiplier on the pause for a headshot (>= 1)
   * @param {number} [numbers.lean]        radians the body tips back (visual)
   * @param {number} [numbers.headBack]    radians the head tips back on a body hit (visual)
   * @param {number} [numbers.headshotBack] radians the head snaps back on a headshot (visual)
   * @param {number} [numbers.seconds]     how long the reaction pose lasts (visual)
   * @param {number} [numbers.freeze]      seconds of hit stop for the attacker (visual; 0 for none)
   * @param {number} [numbers.shake]       degrees of camera shake for the attacker (visual; 0 for none)
   */
  constructor({ pause, pausePerDamage = 0, push = 0, pushPerDamage = 0, pushLimit = 0, headPause = 1.4,
    lean = 0.2, headBack = 0.1, headshotBack = 0.7, seconds = 0.3, freeze = 0, shake = 0 }) {
    const numbers = { pause, pausePerDamage, push, pushPerDamage, pushLimit, headPause, lean, headBack, headshotBack, seconds, freeze, shake };
    for (const [name, value] of Object.entries(numbers)) {
      if (!Number.isFinite(value) || value < 0) throw new RangeError('Invalid hit reaction ' + name);
    }
    if (headPause < 1 || seconds <= 0) throw new RangeError('Invalid hit reaction');
    Object.assign(this, numbers);
    Object.freeze(this);
  }

  /** Seconds the zombie stops for a hit of `amount` damage. */
  pauseFor(amount, head = false) {
    return (this.pause + this.pausePerDamage * amount) * (head ? this.headPause : 1);
  }

  /** Metres the zombie is knocked back by a hit of `amount` damage. */
  pushFor(amount) {
    return this.push + this.pushPerDamage * amount;
  }
}

/**
 * Which hit rocks a zombie how. A registry, like SlashStyles: a new weapon only calls
 * `register(weaponId, reaction)`; no weapon class and no enemy class checks which weapon it is.
 * A hit with no entry (fire, a zombie's own claws) does not rock anyone.
 */
export class HitReactions {
  constructor() {
    this._byWeapon = new Map();
    this._byKind = new Map();
  }

  /** Reaction to a hit from this weapon (`DamageInfo.weaponId`). */
  register(weaponId, reaction) {
    return this._add(this._byWeapon, weaponId, reaction);
  }

  /** Reaction to a hit of this kind (`DamageInfo.kind`) from no weapon, such as an explosion. */
  registerKind(kind, reaction) {
    return this._add(this._byKind, kind, reaction);
  }

  _add(table, key, reaction) {
    if (typeof key !== 'string' || !key) throw new TypeError('A hit reaction needs a weapon id or kind');
    if (!(reaction instanceof HitReaction)) throw new TypeError('Expected a HitReaction');
    table.set(key, reaction);
    return this;
  }

  /** The reaction to this damage, or null. The weapon wins over the kind. */
  forDamage(info) {
    return (info.weaponId && this._byWeapon.get(info.weaponId)) || this._byKind.get(info.kind) || null;
  }

  /** The finished weapons. Melee hits rock the most; shotgun pellets add up to a shove at close range. */
  static standard() {
    const gun = (pause, push, extra) => new HitReaction({ pause, pausePerDamage: 0.0016, push, pushPerDamage: 0.0035,
      lean: 0.16, seconds: 0.26, ...extra });
    return new HitReactions()
      // A 22-damage pistol shot stops a zombie for about 0.29 s (9 server ticks; a headshot 1.6 times longer) and knocks
      // it back about 0.33 m, with the body tipping back about 15 degrees. At 2.5 shots a second a walker (4.8 m/s)
      // still gains about 0.4 m a second: it is held and shoved, but it keeps coming.
      .register('pistol', gun(0.255, 0.253, { headPause: 1.6, lean: 0.26, headBack: 0.16, headshotBack: 0.9, seconds: 0.3 }))
      // The automatic guns fire several times a second, so each hit rocks less and the shots add up.
      .register('rifle', gun(0.07, 0.04, { lean: 0.2 }))
      .register('smg', gun(0.06, 0.03, { lean: 0.14, seconds: 0.2 }))
      .register('revolver', gun(0.08, 0.05, { lean: 0.28, seconds: 0.34 }))
      .register('sniper', gun(0.1, 0.1, { lean: 0.4, seconds: 0.45 }))
      // Nine pellets of 15: one is a flinch, a close blast adds up to about a metre and a half.
      .register('shotgun', new HitReaction({ pause: 0.1, pausePerDamage: 0.0016, push: 0.02, pushPerDamage: 0.009,
        lean: 0.2, seconds: 0.32 }))
      // The katana: one clear step back and the body thrown back, and the view holds for 0.05 s.
      .register('katana', new HitReaction({ pause: 0.26, pausePerDamage: 0.0006, push: 0.2, pushPerDamage: 0.0115,
        lean: 0.55, headBack: 0.3, seconds: 0.45, freeze: 0.05, shake: 1.2 }))
      // A 30-damage swing shoves every zombie in its arc about 1.8 m and stops it for about 0.43 s: crowd control.
      .register('bat', new HitReaction({ pause: 0.41, pausePerDamage: 0.0008, push: 1.62, pushPerDamage: 0.006, pushLimit: 2.5,
        lean: 0.65, headBack: 0.3, seconds: 0.5, freeze: 0.06, shake: 1.6 }))
      // The chainsaw cuts ten times a second: a pause longer than that keeps the zombie held, and every
      // cut shoves it a few centimetres, so it is pushed back slowly instead of flung.
      .register('chainsaw', new HitReaction({ pause: 0.16, push: 0.07, lean: 0.3, headBack: 0.15, seconds: 0.2,
        shake: 0.3 }))
      .registerKind('explosion', new HitReaction({ pause: 0.5, push: 1.4, lean: 0.8, seconds: 0.6 }));
  }
}
