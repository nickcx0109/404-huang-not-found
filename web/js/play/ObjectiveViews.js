import { FuelBarrelViews } from '../views/FuelBarrelViews.js';
import { FuelMirror } from '../net/FuelMirror.js';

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
   * (the view also gets `outline`: the OutlineShell made for this objective type, or null)
   * @returns {object|null} the view, or null when this level's objective draws nothing
   */
  create(level, parts) {
    const create = this._types.get(level?.objective?.type);
    return create ? create({ level, outline: this._outlines[level.objective.type]?.() ?? null, ...parts }) : null;
  }

  static standard(outlines = {}) {
    return new ObjectiveViews(outlines)
      .register('fuel', ({ level, root, objective, localId, locate, outline }) =>
        new FuelBarrelViews(root, objective ? objective.field : FuelMirror.fromLevel(level), { localId, locate, outline }));
  }
}
