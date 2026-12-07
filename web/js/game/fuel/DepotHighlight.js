import { LiftMarker } from './LiftMarker.js';
import { FUEL_RULES } from './FuelRules.js';

/**
 * Whether the place the fuel goes to (chapter 3: the freight lift) should be outlined right now.
 * Pure data: no DOM and no Three.js. It is on while the floor still needs fuel, the same rule as the
 * lift's sign (LiftMarker), and off once enough barrels are in; after that the next step's own outline
 * (FocusOutlineViews) shows the way.
 */
export class DepotHighlight {
  /** @param {{required?: number}} [options]  barrels the depot needs */
  constructor({ required = FUEL_RULES.required } = {}) {
    this.required = required;
    this.visible = true;
  }

  /**
   * @param {{barrels?: object[], delivered?: number}|null} field  a FuelField, or a FuelMirror online
   * @returns {boolean} whether the outline shows
   */
  update(field) {
    this.visible = LiftMarker.readField(field, null).delivered < this.required;
    return this.visible;
  }
}
