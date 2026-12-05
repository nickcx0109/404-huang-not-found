/**
 * Every number of the chapter 3 fuel run in one place (docs/story/chapter-3.md, 燃料桶規則).
 * A level file may override `required` and `total` in its `objective` block; the rest is tuned here.
 */
export const FUEL_RULES = Object.freeze({
  /** Barrels the freight lift needs. */
  required: 10,
  /** Barrels lying about the building, all floors together. */
  total: 20,
  /** Share of the normal speed while a barrel is on the player's back (walking and sprinting alike). */
  carrySpeed: 0.55,
  /**
   * How close (metres, from the player's edge) a barrel on the ground can be lifted from. Tuned only
   * here: the `r` of a level's `fuel` marker is not read for it (it only sizes the debug ring).
   */
  barrelReach: 1.3,
  /** The box a bullet hits: half-width, height standing on the ground, and the low and high end of it on a back. */
  shotRadius: 0.35,
  shotHeight: 0.95,
  backLow: 0.62,
  backHigh: 1.4,
  /** A bullet hitting the barrel sets it off: damage at the centre and at the edge of the blast, and its radius. */
  blastDamage: 40,
  blastEdgeDamage: 15,
  blastRadius: 3,
});

/** FUEL_RULES with the given overrides; throws on numbers that make no game. */
export function fuelRules(overrides = {}) {
  const rules = { ...FUEL_RULES };
  for (const key of Object.keys(FUEL_RULES)) if (overrides[key] !== undefined) rules[key] = overrides[key];
  for (const [key, value] of Object.entries(rules)) {
    if (!Number.isFinite(value) || value < 0) throw new RangeError('Fuel rule "' + key + '" must be a number of 0 or more');
  }
  if (!Number.isInteger(rules.required) || rules.required < 1) throw new RangeError('Fuel needs at least one barrel');
  if (!Number.isInteger(rules.total) || rules.total < rules.required) throw new RangeError('Fewer fuel barrels than the lift needs');
  if (rules.carrySpeed <= 0 || rules.carrySpeed > 1) throw new RangeError('Carry speed is a share of the normal speed (0..1]');
  return Object.freeze(rules);
}
