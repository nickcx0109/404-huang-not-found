import { EVENTS } from '../events.js';
import { damageInRadius } from '../../effects/AreaDamage.js';
import { FuelBarrel } from './FuelBarrel.js';
import { FuelDepot } from './FuelDepot.js';
import { FuelProgress } from './FuelProgress.js';
import { fuelRules } from './FuelRules.js';
import { FuelCan } from '../../weapons/FuelCan.js';

/** Level marker type of a fuel barrel. */
export const FUEL_MARKER = 'fuel';
/** Key of the slow-down in a player's TimedEffects. */
const CARRY_EFFECT = 'fuel-carry';
/** The slow-down is renewed every step and runs out this soon after the barrel leaves the hands. */
const CARRY_EFFECT_SECONDS = 0.2;

/**
 * The fuel barrels of one floor and the freight lift's loading spot, with the rules of carrying:
 * one barrel per player, held in both hands like a weapon (FuelCan: no shooting or switching while it is held),
 * slower while carrying; a carrier who goes down sets the barrel down where they fell, for anyone to lift again. A barrel blows up only when a bullet hits it (shoot).
 * Same interface as PickupField and AmmoCrateField (`take`, `offerFor`), so E and the prompt treat
 * it like any other thing to use. The counts are for the whole chapter (see FuelProgress): barrels
 * delivered or destroyed on another floor are known here by id.
 */
export class FuelField {
  /**
   * @param {object} [parts]
   * @param {FuelBarrel[]} [parts.barrels]  the barrels of this floor
   * @param {FuelDepot|null} [parts.depot]  the lift, or null on a floor without one
   * @param {object} [parts.rules]  FUEL_RULES overrides
   */
  constructor({ barrels = [], depot = null, rules = {} } = {}) {
    this.barrels = barrels;
    this.depot = depot;
    this.rules = fuelRules(rules);
    this._delivered = new Set();
    this._destroyed = new Set();
  }

  /**
   * Barrels from the level's `fuel` markers; the lift is the marker called `depot` (none: no lift here).
   * Every barrel is lifted from FUEL_RULES.barrelReach (or a `barrelReach` override): a fuel marker's `r`
   * is ignored, since LevelData gives every marker one. The lift keeps its marker's `r`.
   */
  static fromLevel(level, { depot = null, ...rules } = {}) {
    const markers = level.markers ?? [];
    const settings = fuelRules(rules);
    const barrels = markers.filter(marker => marker.type === FUEL_MARKER)
      .map(marker => new FuelBarrel(marker.id, { x: marker.x, y: 0, z: marker.z }, { radius: settings.barrelReach }));
    const spot = depot === null ? null : markers.find(marker => marker.id === depot) ?? null;
    return new FuelField({
      barrels, rules: settings,
      depot: spot ? new FuelDepot(spot.id, { x: spot.x, y: 0, z: spot.z }, { radius: spot.r }) : null,
    });
  }

  /** Barrels in the lift, on every floor together. */
  get delivered() { return this._delivered.size; }

  get required() { return this.rules.required; }

  get complete() { return this.delivered >= this.required; }

  /** Barrels that still exist anywhere in the chapter. */
  get usable() { return this.rules.total - this._destroyed.size; }

  /** Too many blew up: the lift can never be filled. */
  get failed() { return this.usable < this.required; }

  /** The barrel on that player's back, or null. */
  barrelOf(playerId) {
    for (const barrel of this.barrels) if (barrel.carried && barrel.carrierId === playerId) return barrel;
    return null;
  }

  nearestFor(player) {
    let best = null;
    let bestDistance = Infinity;
    for (const barrel of this.barrels) {
      if (!barrel.reachableBy(player)) continue;
      const distance = barrel.distanceTo(player);
      if (distance < bestDistance) {
        best = barrel;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** E: with a barrel on the back, puts it in the lift when in reach; without one, lifts the nearest barrel. */
  take(player, ctx) {
    const carried = this.barrelOf(player.id);
    if (carried) {
      if (!this.depot?.reachableBy(player)) return false;
      carried.deliver();
      FuelField._emptyHands(player);
      this._delivered.add(carried.id);
      ctx.events.emit(EVENTS.FUEL_DELIVERED, { ownerId: player.id, barrelId: carried.id,
        delivered: this.delivered, required: this.required });
      return true;
    }
    if (this.complete) return false;
    const barrel = this.nearestFor(player);
    if (!barrel?.liftBy(player.id)) return false;
    barrel.follow(player.position);
    FuelField._fillHands(player, barrel);
    ctx.events.emit(EVENTS.FUEL_LIFTED, { ownerId: player.id, barrelId: barrel.id });
    return true;
  }

  /**
   * For the prompt. `verb` and `note` are language keys: lift a barrel, load the lift, or (blocked)
   * already carrying one. Nothing when there is nothing to do here.
   */
  offerFor(player, out = {}, time = 0) {
    const carrying = this.barrelOf(player.id) !== null;
    if (carrying && this.depot?.reachableBy(player)) return FuelField._offer(out, 'prompt.fuel.load', null);
    if (this.complete || !this.nearestFor(player)) return null;
    return carrying ? FuelField._offer(out, null, 'prompt.fuel.oneAtATime') : FuelField._offer(out, 'prompt.fuel.lift', null);
  }

  static _offer(out, verb, note) {
    out.name = '';
    out.swap = false;
    out.full = false;
    out.verb = verb;
    out.note = note;
    return out;
  }

  /**
   * One simulation step: barrels ride with their carriers and slow them; a carrier who went down sets theirs down
   * where they fell, and one who left the game sets theirs back.
   */
  update(ctx) {
    for (let index = this.barrels.length - 1; index >= 0; index--) {
      const barrel = this.barrels[index];
      if (!barrel.carried) continue;
      const carrier = ctx.players.find(player => player.id === barrel.carrierId);
      if (!carrier) {
        this._abandon(barrel, index);
        continue;
      }
      if (carrier.downed || carrier.damageable?.alive === false) {
        this.setDown(carrier, carrier.position, ctx);
        continue;
      }
      barrel.follow(carrier.position);
      carrier.effects.refresh(CARRY_EFFECT, CARRY_EFFECT_SECONDS, { movementSpeed: this.rules.carrySpeed }, ctx.time);
    }
  }

  /**
   * The barrel on that player's back goes on the ground at `spot` ({x, z}), for anyone to lift again:
   * when they go down (where they fell) or set it down on purpose (FuelSetDown).
   * @returns {boolean} whether they had one
   */
  setDown(player, spot, ctx) {
    const barrel = this.barrelOf(player.id);
    if (!barrel?.setDown(spot)) return false;
    FuelField._emptyHands(player);
    ctx.events.emit(EVENTS.FUEL_DROPPED, { ownerId: player.id, barrelId: barrel.id,
      x: barrel.position.x, z: barrel.position.z });
    return true;
  }

  /** The carrier is gone: the barrel stands where this floor had it, or leaves with them when it came from another floor. */
  _abandon(barrel, index) {
    if (barrel.visiting) this.barrels.splice(index, 1);
    else barrel.returnHome();
  }

  /**
   * A bullet hit this barrel (FuelBarrelTargets): it blows up, on the ground or on a back alike.
   * Hits on a carrier (a zombie's claws) never come here. The blast is credited to the carrier, else the shooter.
   */
  shoot(barrel, shooterId, ctx) {
    return this.explode(barrel, ctx, shooterId);
  }

  /** The barrel is gone for good; everyone near it is hurt, the carrier most of all. */
  explode(barrel, ctx, shooterId = null) {
    const ownerId = barrel.carrierId ?? shooterId;
    const carrier = barrel.carried ? ctx.players?.find(player => player.id === barrel.carrierId) : null;
    const centre = { x: barrel.position.x, y: 0.9, z: barrel.position.z };
    if (!barrel.destroy()) return false;
    if (carrier) FuelField._emptyHands(carrier);
    this._destroyed.add(barrel.id);
    const { blastDamage, blastEdgeDamage, blastRadius } = this.rules;
    ctx.events.emit(EVENTS.FUEL_DESTROYED, { ownerId, barrelId: barrel.id, usable: this.usable, required: this.required });
    damageInRadius(ctx, { centre, radius: blastRadius, sourceId: ownerId, kind: 'explosion',
      damageAt: fraction => blastDamage + (blastEdgeDamage - blastDamage) * fraction });
    ctx.events.emit(EVENTS.EXPLODED, { kind: 'fuel', x: centre.x, y: centre.y, z: centre.z, radius: blastRadius, ownerId });
    return true;
  }

  /** The chapter-wide state, to take to another floor or to read later. */
  capture() {
    const carried = {};
    for (const barrel of this.barrels) if (barrel.carried) carried[barrel.carrierId] = barrel.id;
    return new FuelProgress({ delivered: [...this._delivered], destroyed: [...this._destroyed], carried,
      required: this.required, total: this.rules.total });
  }

  /**
   * Continues from another floor: barrels of this floor that are in the lift or blew up are gone,
   * and each player who arrives with a barrel has it on their back (one from another floor joins
   * this floor's list as a visitor).
   * @param {FuelProgress} progress  @param {{id: string, position: {x: number, z: number}}[]} players
   */
  restore(progress, players = []) {
    this._delivered = new Set(progress.delivered);
    this._destroyed = new Set(progress.destroyed);
    for (const barrel of this.barrels) {
      if (this._delivered.has(barrel.id)) barrel.deliver();
      else if (this._destroyed.has(barrel.id)) barrel.destroy();
    }
    for (const player of players) {
      const id = progress.carried[player.id];
      if (!id || this._delivered.has(id) || this._destroyed.has(id) || this.barrelOf(player.id)) continue;
      let barrel = this.barrels.find(candidate => candidate.id === id);
      if (!barrel) {
        barrel = new FuelBarrel(id, player.position, { radius: this.rules.barrelReach, visiting: true });
        this.barrels.push(barrel);
      }
      if (!barrel.liftBy(player.id)) continue;
      barrel.follow(player.position);
      FuelField._fillHands(player, barrel);
    }
    return this;
  }

  /** The barrel goes into the player's hands (a player without a loadout, as in some tests, just carries it). */
  static _fillHands(player, barrel) {
    const holder = player.weapons;
    if (typeof holder?.equip !== 'function') return;
    const can = new FuelCan(barrel.id);
    if (holder.canEquip(can)) holder.equip(can);
  }

  /** The barrel left the hands: its slot is emptied and the hands go back to a weapon. */
  static _emptyHands(player) {
    player?.weapons?.release?.(new FuelCan().slot);
  }
}
