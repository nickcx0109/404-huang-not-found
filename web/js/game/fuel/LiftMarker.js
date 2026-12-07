import { BARREL_STATE } from './FuelBarrel.js';

/**
 * What the see-through sign over the freight lift should say right now (chapter 3). Pure data: no
 * DOM and no Three.js, so a view only has to draw `visible`, `text` and `emphasis`.
 *
 * It shows while the lift still needs fuel, tells the distance from the local player in whole
 * metres, and is `emphasis` 1 while that player has a barrel on their back (the view only turns its
 * words gold: the tag stays one size) and 0 otherwise. Carrying does not change the words.
 */
export class LiftMarker {
  /**
   * @param {object} options
   * @param {{x: number, z: number}} options.spot  where the lift takes barrels
   * @param {number} [options.height]  metres above the ground the sign hangs
   * @param {number} [options.required]  barrels the lift needs
   */
  constructor({ spot, height = 3.4, required = 10 }) {
    this.spot = Object.freeze({ x: spot.x, y: height, z: spot.z });
    this.required = required;
    this.visible = true;
    this.distance = 0;
    this.emphasis = 0;
  }

  /**
   * Reads what the marker needs out of anything shaped like a FuelField or FuelMirror (`barrels`;
   * a FuelField also counts the whole chapter in `delivered`).
   * @returns {{carrying: boolean, delivered: number}}
   */
  static readField(field, playerId) {
    const barrels = field?.barrels ?? [];
    const carrying = barrels.some(barrel => barrel.state === BARREL_STATE.CARRIED && barrel.carrierId === playerId);
    const delivered = Number.isFinite(field?.delivered)
      ? field.delivered : barrels.filter(barrel => barrel.state === BARREL_STATE.DELIVERED).length;
    return { carrying, delivered };
  }

  /**
   * @param {{x: number, z: number}} position  the local player
   * @param {{carrying: boolean, delivered: number}} fuel  see readField
   * @returns {LiftMarker} this
   */
  update(position, fuel) {
    this.visible = fuel.delivered < this.required;
    this.distance = Math.round(Math.hypot(this.spot.x - position.x, this.spot.z - position.z));
    this.emphasis = fuel.carrying ? 1 : 0;
    return this;
  }

  /** @param {(key: string, params?: object) => string} t  an I18n's translate */
  text(t) {
    return t('marker.fuel.lift') + '  ' + t('marker.distance', { metres: this.distance });
  }
}
