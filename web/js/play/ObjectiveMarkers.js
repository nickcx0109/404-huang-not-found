import { FuelLiftMarkerView } from '../views/FuelLiftMarkerView.js';
import { LiftMarker } from '../game/fuel/LiftMarker.js';
import { FuelMirror } from '../net/FuelMirror.js';
import { FUEL_RULES } from '../game/fuel/FuelRules.js';

/** Chapter 3: the sign over the freight lift the fuel goes to; none on a floor without the lift. */
function fuelLiftMarker({ level, scene, objective, localId, position, i18n }) {
  const spot = (level.markers ?? []).find(marker => marker.id === level.objective.depot);
  if (!spot) return null;
  const required = level.objective.required ?? FUEL_RULES.required;
  return new FuelLiftMarkerView(scene, new LiftMarker({ spot, required }),
    { field: objective ? objective.field : FuelMirror.fromLevel(level), localId, position, i18n });
}

/**
 * The signs a level's objective hangs in the world that show through walls, by the objective's
 * `type` in the level file (chapter 3: where to deliver the fuel). Like ObjectiveViews, a kind
 * that draws one registers here and single player and online ask the same registry. A view has
 * `update(dt)`, `applySnapshot(snapshot)` and `dispose()`.
 */
export class ObjectiveMarkers {
  constructor() {
    this._types = new Map();
  }

  register(type, create) {
    if (this._types.has(type)) throw new Error('Objective marker "' + type + '" is already registered');
    this._types.set(type, create);
    return this;
  }

  /**
   * @param {{objective?: {type: string}|null, markers?: object[]}} level
   * @param {object} parts
   * @param {THREE.Object3D} parts.scene
   * @param {object|null} parts.objective  the session's Objective in single player; null online
   * @param {string} parts.localId
   * @param {() => {x: number, z: number}} parts.position  where the local player stands
   * @param {{t: Function}} parts.i18n
   * @returns {object|null} the view, or null when this level's objective hangs no sign
   */
  create(level, parts) {
    const create = this._types.get(level?.objective?.type);
    return create ? create({ level, ...parts }) : null;
  }

  static standard() {
    // A key card floor (fuel_keycard) runs the same fuel delivery first, so it hangs the same sign.
    return new ObjectiveMarkers().register('fuel', fuelLiftMarker).register('fuel_keycard', fuelLiftMarker);
  }
}
