import { KEYCARD_MARKER } from '../../game/access/KeycardPickup.js';
import { ELEVATOR_MARKER } from '../../game/access/ElevatorCall.js';

export const CARD_COLOR = '#4fa8ff';
export const LOCKED_COLOR = '#ff4a3a';
export const OPEN_COLOR = '#4fa8ff';

/**
 * Shows where the key card and the elevator are (play mode only): a blue glow over the card until it
 * is taken, and a glow at the elevator that is red while it is locked and blue once it opens. The
 * glows come from an injected factory, so this file has no `three`. The browser passes none since the
 * pickup glow orbs (PickupBeacons) were removed: then it draws nothing and only hands the snapshot's
 * `access` to its source.
 */
export class AccessViews {
  /**
   * @param {{markers?: object[]}} level  where the `keycard` and `elevator` markers are
   * @param {{accessStatus: {keycard: boolean, open: boolean}, apply?: (record: object) => boolean}} source
   *   the objective in single player, an AccessMirror online
   * @param {{beacons?: (capacity: number) => object}} [parts]  factory of a set of glows (`add`, `setLit`, `setColor`, `dispose`)
   */
  constructor(level, source, { beacons } = {}) {
    this.source = source;
    const markers = level?.markers ?? [];
    const card = markers.find(marker => marker.type === KEYCARD_MARKER) ?? null;
    const lift = markers.find(marker => marker.type === ELEVATOR_MARKER) ?? null;
    this.beacons = beacons && (card || lift) ? beacons((card ? 1 : 0) + (lift ? 1 : 0)) : null;
    this._card = this.beacons && card ? this.beacons.add(card, { color: CARD_COLOR, height: 1.05, lit: true }) : null;
    this._lift = this.beacons && lift ? this.beacons.add(lift, { color: LOCKED_COLOR, height: 1.6, lit: true }) : null;
    this._open = false;
  }

  update(dt) {
    if (!this.beacons) return;
    const status = this.source.accessStatus;
    if (this._card !== null) this.beacons.setLit(this._card, !status.keycard);
    if (this._lift !== null && status.open !== this._open) {
      this._open = status.open;
      this.beacons.setColor(this._lift, this._open ? OPEN_COLOR : LOCKED_COLOR);
    }
  }

  applySnapshot(snapshot) {
    this.source.apply?.(snapshot?.access);
  }

  dispose() {
    this.beacons?.dispose();
    this.beacons = null;
  }
}
