import { FuelObjective } from './FuelObjective.js';
import { EVENTS } from '../events.js';
import { AccessProgress } from '../access/AccessProgress.js';
import { ElevatorLock } from '../access/ElevatorLock.js';
import { KeycardPickup, KEYCARD_MARKER } from '../access/KeycardPickup.js';
import { ElevatorCall, ELEVATOR_MARKER } from '../access/ElevatorCall.js';

/** The one marker of a type in a level, null when there is none; two or more is a level mistake. */
function only(markers, type) {
  const found = markers.filter(marker => marker.type === type);
  if (found.length > 1) throw new TypeError('A level may have only one "' + type + '" marker');
  return found[0] ?? null;
}

/**
 * Chapter 3 floors: the fuel run (inherited), then the key card, then the elevator to the roof.
 * The card is a flag of the whole team (AccessProgress), not an item of one player. The elevator
 * opens when the lift is full and the card is taken; riding it stores a departure that the game
 * loop hands to the level change (takeDeparture), so nothing outside needs to know this kind.
 * Floors without the card or the elevator markers still carry and show the same state. With `upstairs`
 * (a marker id: the stairs) a floor that has neither sends the team there once the lift is full (until
 * then the block in front of it cannot be cleared: `exitLock`), and
 * `focus` names the next thing to head for (the card, the lift or the stairs).
 */
export class FuelKeycardObjective extends FuelObjective {
  /**
   * @param {object} [data]  the level's `objective` block, as for FuelObjective plus:
   * @param {string|null} [data.to]  level the elevator goes up to; required when the floor has an elevator
   * @param {string} [data.findLine]  language key of the top line once the lift is full
   * @param {string} [data.rideLine]  language key of the top line once the card is taken
   * @param {string|null} [data.upstairs]  id of the marker of the way up, for a floor with no card or lift
   * @param {string} [data.upFindLine]  language key of the top line there before the card is taken
   * @param {string} [data.upRideLine]  language key of the top line there once the card is taken
   * @param {string} [data.upLockNote]  language key shown at the block of the way up while the lift is not full
   * @param {{markers?: object[]}} [level]  the level, for its fuel, keycard and elevator markers
   */
  constructor(data = {}, level = {}) {
    super(data, level);
    const {
      to = null, findLine = 'status.keycard.find', rideLine = 'status.elevator.take',
      upstairs = null, upFindLine = 'status.keycard.upstairs', upRideLine = 'status.elevator.upstairs',
      upLockNote = 'prompt.clearWay.needFuel',
    } = data;
    this._upLockNote = String(upLockNote);
    this._findLine = String(findLine);
    this._rideLine = String(rideLine);
    this._upFindLine = String(upFindLine);
    this._upRideLine = String(upRideLine);
    this.target = to === null ? null : String(to);
    this.accessProgress = AccessProgress.NONE;
    this._departure = null;
    this._status = { keycard: false, open: false };
    this.lock = new ElevatorLock([
      { met: () => this.complete, note: 'prompt.elevator.needFuel' },
      { met: () => this.accessProgress.keycard, note: 'prompt.elevator.needKeycard' },
    ]);
    const markers = level.markers ?? [];
    const card = only(markers, KEYCARD_MARKER);
    const lift = only(markers, ELEVATOR_MARKER);
    this._cardMarker = card;
    this._liftMarker = lift;
    this._upstairs = upstairs === null ? null : (markers.find(m => m.id === String(upstairs)) ?? null);
    if (upstairs !== null && !this._upstairs) throw new TypeError('Upstairs marker "' + upstairs + '" is not in the level');
    if (lift && !this.target) throw new TypeError('An elevator needs "to", the level it goes up to');
    this.keycard = card ? new KeycardPickup(card.id, card, {
      taken: () => this.accessProgress.keycard,
      canTake: () => this.complete,
      onTake: (player, ctx) => this.takeKeycard(player.id, ctx),
    }) : null;
    this.elevator = lift ? new ElevatorCall(lift.id, lift, {
      radius: lift.r, lock: this.lock, onRide: (player, ctx) => this.ride(player.id, ctx),
    }) : null;
    this._parts = [this.field, this.keycard, this.elevator].filter(Boolean);
  }

  get statusLine() {
    if (!this.complete) return super.statusLine;
    const card = this.accessProgress.keycard;
    const here = card ? this._liftMarker : this._cardMarker;
    if (!here && this._upstairs) return card ? this._upRideLine : this._upFindLine;
    return card ? this._rideLine : this._findLine;
  }

  /** The card, then the lift, on this floor; the way upstairs when the next one is on another floor. */
  focusMarker() {
    if (!this.complete) return null;
    return (this.accessProgress.keycard ? this._liftMarker : this._cardMarker) ?? this._upstairs;
  }

  get interactions() { return this._parts; }

  /** The way upstairs stays blocked until the lift is full: the fuel is all on this floor. */
  exitLock(exitId) {
    return this._upstairs?.id === exitId && !this.complete ? this._upLockNote : null;
  }

  /** { keycard, open } for the snapshot and the views; the same object every time. */
  get accessStatus() {
    this._status.keycard = this.accessProgress.keycard;
    this._status.open = this.lock.open;
    return this._status;
  }

  takeKeycard(playerId, ctx) {
    this.accessProgress = this.accessProgress.withKeycard(playerId);
    ctx.events.emit(EVENTS.KEYCARD_TAKEN, { ownerId: playerId, keycardId: this.keycard?.id ?? null });
  }

  ride(playerId, ctx) {
    this._departure = { target: this.target };
    ctx.events.emit(EVENTS.ELEVATOR_CALLED, { ownerId: playerId, target: this.target });
  }

  takeDeparture() {
    const departure = this._departure;
    this._departure = null;
    return departure;
  }

  carryState() {
    return { ...super.carryState(), access: this.accessProgress.toJSON() };
  }

  restoreCarry(state, session) {
    super.restoreCarry(state, session);
    const access = AccessProgress.fromJSON(state?.access);
    if (access) this.accessProgress = access;
  }

  dispose() {
    super.dispose();
    this._departure = null;
  }
}
