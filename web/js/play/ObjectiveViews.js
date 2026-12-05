import { FuelBarrelViews } from '../views/FuelBarrelViews.js';
import { FuelMirror } from '../net/FuelMirror.js';
import { AccessViews } from '../views/objectives/AccessViews.js';
import { AccessPropViews } from '../views/objectives/AccessPropViews.js';
import { AccessMirror } from '../net/AccessMirror.js';
import { HuangView } from '../views/objectives/HuangView.js';
import { HuangMirror } from '../net/HuangMirror.js';
import { ObjectiveViewGroup } from './ObjectiveViewGroup.js';

/** The barrels, from the objective's own field in single player or from the server's list online. */
const fuelViews = ({ level, root, objective, localId, locate }) =>
  new FuelBarrelViews(root, objective ? objective.field : FuelMirror.fromLevel(level), { localId, locate });

/** The key card and the lift: glows over the two spots, and the level's own card and door following the game. Both read one source. */
function accessViews({ level, root, objective, beacons }) {
  const source = objective ?? new AccessMirror();
  return [new AccessViews(level, source, { beacons }), new AccessPropViews(root, source)];
}

/** Huang after the roof boss: the objective's own Huang in single player, the server's word online. */
const rescueViews = ({ objective, huang }) => new HuangView(objective ?? new HuangMirror(), { figure: huang });

/**
 * What a level's objective shows in the world, by the objective's `type` in the level file.
 * A kind that draws something registers here; single player and online ask the same registry, so
 * neither has to know which objectives exist. A view has `update(dt)`, `applySnapshot(snapshot)`
 * and `dispose()`.
 */
export class ObjectiveViews {
  constructor() {
    this._types = new Map();
  }

  register(type, create) {
    if (this._types.has(type)) throw new Error('Objective view "' + type + '" is already registered');
    this._types.set(type, create);
    return this;
  }

  /**
   * @param {{objective?: {type: string}|null}} level
   * @param {object} parts
   * @param {THREE.Object3D} parts.root  the built level
   * @param {object|null} parts.objective  the session's Objective in single player; null online, where the server's snapshots say what happened
   * @param {string} parts.localId  the player this page belongs to
   * @param {(playerId: string) => {x: number, z: number, yaw?: number}|null} parts.locate
   * @param {(capacity: number) => object} [parts.beacons]  makes a set of glows (PickupBeacons) for kinds that mark spots; without it they draw nothing
   * @param {() => object} [parts.huang]  makes Huang's posable body (HuangFigure in the browser); without it the rescue draws nothing
   * @returns {object|null} the view, or null when this level's objective draws nothing
   */
  create(level, parts) {
    const create = this._types.get(level?.objective?.type);
    return create ? create({ level, ...parts }) : null;
  }

  static standard() {
    return new ObjectiveViews()
      .register('fuel', fuelViews)
      .register('fuel_keycard', parts => new ObjectiveViewGroup([fuelViews(parts), ...accessViews(parts)]))
      .register('boss_rescue', rescueViews);
  }
}
