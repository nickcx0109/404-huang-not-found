import { FuelBarrelViews } from '../views/FuelBarrelViews.js';
import { FuelMirror } from '../net/FuelMirror.js';
import { AccessPropViews } from '../views/objectives/AccessPropViews.js';
import { AccessMirror } from '../net/AccessMirror.js';
import { HuangView } from '../views/objectives/HuangView.js';
import { HuangMirror } from '../net/HuangMirror.js';
import { FocusMirror } from '../net/FocusMirror.js';
import { FocusOutlineViews } from '../views/objectives/FocusOutlineViews.js';
import { DepotOutlineView } from '../views/objectives/DepotOutlineView.js';
import { ObjectiveViewGroup } from './ObjectiveViewGroup.js';

/** The barrels, from the objective's own field in single player or from the server's list online. */
const fuelViews = ({ level, root, objective, localId, locate, outline }) =>
  new FuelBarrelViews(root, objective ? objective.field : FuelMirror.fromLevel(level), { localId, locate, outline });

/**
 * The key card and the lift: the level's own card and door following the game; online AccessPropViews also
 * keeps the AccessMirror up to date from the snapshots.
 */
function accessViews({ root, objective }) {
  return [new AccessPropViews(root, objective ?? new AccessMirror())];
}

/** The blue outline of the next step's prop (FocusOutlineViews); nothing without the parts it needs or a focusProps table. */
const focusViews = ({ level, scene, props, objective, makeOutline, makeBeacon, makeBeaconOutline }) =>
  scene && props && makeOutline && level.objective?.focusProps
    ? new FocusOutlineViews(scene, level, objective ?? new FocusMirror(), { props, makeOutline, makeBeacon, makeBeaconOutline })
    : null;

/**
 * The outline of the prop the fuel goes to (`objective.depotProp`, chapter 3: the freight lift) while the
 * floor still needs fuel; it reads the same barrels as the lift's sign. Nothing without a depot prop or the
 * parts it needs.
 */
const depotViews = ({ level, scene, props, objective, makeOutline }) =>
  level.objective?.depotProp && scene && props && makeOutline
    ? DepotOutlineView.create(scene, level, objective ? objective.field : FuelMirror.fromLevel(level), { props, makeOutline })
    : null;

/** A fuel floor's barrels, plus the depot's outline when the level names one. */
function fuelFloorViews(parts, outlines) {
  const barrels = fuelViews(parts);
  const depot = depotViews({ ...parts, makeOutline: outlines.depot ?? null });
  return depot ? new ObjectiveViewGroup([barrels, depot]) : barrels;
}

/** The focus parts of an outline table (see standardObjectiveOutlines). */
const focusParts = outlines => ({ makeOutline: outlines.focus ?? null, makeBeacon: outlines.focusBeacon ?? null,
  makeBeaconOutline: outlines.focusBeaconOutline ?? undefined });

/** Huang after the roof boss: the objective's own Huang in single player, the server's word online. */
const rescueViews = ({ objective, huang }) => new HuangView(objective ?? new HuangMirror(), { figure: huang });

/**
 * What a level's objective shows in the world, by the objective's `type` in the level file.
 * A kind that draws something registers here; single player and online ask the same registry, so
 * neither has to know which objectives exist. A view has `update(dt)`, `applySnapshot(snapshot)`
 * and `dispose()`.
 */
export class ObjectiveViews {
  /** @param {Object<string, () => object>} [outlines]  by objective type, makes the OutlineShell its view draws with */
  constructor(outlines = {}) {
    this._types = new Map();
    this._outlines = outlines;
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
   * @param {{add(object: object): void, remove(object: object): void}} [parts.scene]  where the focus outlines are added
   * @param {{create(prop: object, collider?: object, box?: object): object}} [parts.props]  the PropFactory the focus outlines copy props with
   * @param {() => object} [parts.huang]  makes Huang's posable body (HuangFigure in the browser); without it the rescue draws nothing
   * (the view also gets `outline`: the OutlineShell made for this objective type, or null)
   * @returns {object|null} the view, or null when this level's objective draws nothing
   */
  create(level, parts) {
    const create = this._types.get(level?.objective?.type);
    return create ? create({ level, outline: this._outlines[level.objective.type]?.() ?? null, ...parts }) : null;
  }

  static standard(outlines = {}) {
    return new ObjectiveViews(outlines)
      .register('fuel', parts => fuelFloorViews(parts, outlines))
      // The fuel run of a key card floor draws with the same outline as a plain fuel floor.
      .register('fuel_keycard', parts => new ObjectiveViewGroup([
        fuelViews({ ...parts, outline: outlines.fuel?.() ?? null }), ...accessViews(parts),
        focusViews({ ...parts, ...focusParts(outlines) }),
        depotViews({ ...parts, makeOutline: outlines.depot ?? null })]))
      .register('boss_rescue', parts => {
        const huang = rescueViews(parts);
        const focus = focusViews({ ...parts, ...focusParts(outlines) });
        return focus ? new ObjectiveViewGroup([huang, focus]) : huang;
      });
  }
}
