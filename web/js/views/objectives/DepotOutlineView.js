import { DepotHighlight } from '../../game/fuel/DepotHighlight.js';
import { FUEL_RULES } from '../../game/fuel/FuelRules.js';
import { PropCopy } from '../outline/PropCopy.js';

/**
 * The find-it outline of the place the fuel goes to (chapter 3: the freight lift), shown through walls
 * while the floor still needs fuel and gone once it has enough (DepotHighlight decides; this only draws).
 * The level file names the prop: `objective.depotProp`; a floor without one gets no view.
 *
 * Like FocusOutlineViews, the outline is built around a fresh copy of the prop from the PropFactory (the
 * level's own mesh has been merged away by the StaticBatcher), and there is no `three` import: the scene,
 * the factory and `makeOutline` are handed in. `field` is the objective's FuelField in single player or a
 * FuelMirror online, which `applySnapshot` keeps up to date from the server's barrels.
 */
export class DepotOutlineView {
  /**
   * @param {{add(object: object): void, remove(object: object): void}} scene
   * @param {object} level  LevelData: `objective.depotProp`, `objective.required`, `props`, `collider(id)`, `collisionBox(id)`
   * @param {{barrels: object[], delivered?: number, apply?(records: *): *}} field
   * @param {{props: {create(prop: object, collider?: object, box?: object): object}, makeOutline: () => object}} parts
   * @returns {DepotOutlineView|null} null when the level names no depot prop, or names one it does not have
   */
  static create(scene, level, field, { props, makeOutline }) {
    const name = level.objective?.depotProp;
    const prop = name ? level.props?.find(candidate => candidate.name === name) : null;
    if (!prop || !scene || !props || !makeOutline) return null;
    return new DepotOutlineView(scene, level, prop, field, { props, makeOutline });
  }

  constructor(scene, level, prop, field, { props, makeOutline }) {
    this.scene = scene;
    this.field = field;
    this.highlight = new DepotHighlight({ required: level.objective?.required ?? FUEL_RULES.required });
    this.outline = makeOutline();
    this.copy = props.create(prop, prop.collider ? level.collider(prop.collider) : undefined,
      prop.collider ? level.collisionBox(prop.collider) : undefined);
    this.shell = this.outline.around(this.copy);
    this.shell.name = 'depot-outline';
    scene.add(this.shell);
    this.update(0);
  }

  update() {
    this.shell.visible = this.highlight.update(this.field);
  }

  /** Online: the server's word on the barrels and on how many are in. In single player the field is the objective's own. */
  applySnapshot(snapshot) {
    this.field.applySnapshot?.(snapshot);
  }

  dispose() {
    this.scene.remove(this.shell);
    this.outline.dispose();
    PropCopy.release(this.copy);
  }
}
