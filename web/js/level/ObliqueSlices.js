// ObliqueSlices: collision boxes for a prop drawn turned by something other than a quarter turn.
// A collision box cannot turn, so the one box around a car drawn at 40° is far bigger than the car:
// its empty corners are invisible walls the player bumps into (B32). Cutting the turned model into
// a grid of cells and boxing each cell follows the car's outline with steps of a few tens of
// centimetres instead. Every slice box still covers the part of the model it came from, so
// the union is never smaller than the model.
// Pure data, no three.js: LevelData (and a Node server) use it.
import { ColliderFootprint } from './ColliderFootprint.js';

const QUARTER_EPSILON = 1e-6; // sin or cos this small counts as a quarter turn
const DEG2RAD = Math.PI / 180;

export class ObliqueSlices {
  /** Longest side of a cell, in metres (before scale). */
  static get SLICE_LENGTH() { return 0.7; }

  /** True when the prop is turned so far from a quarter turn that one box would leave air. */
  static isOblique(rotY) {
    const angle = (rotY || 0) * DEG2RAD;
    return Math.abs(Math.sin(angle)) > QUARTER_EPSILON && Math.abs(Math.cos(angle)) > QUARTER_EPSILON;
  }

  /**
   * The boxes ({ minX, maxX, minZ, maxZ } in level space) that cover `local` (a box in the prop's
   * own space) once the prop stands at (x, z), scaled and turned by rotY: the model is cut into a
   * grid of cells no longer than `sliceLength` either way and each cell is boxed, then boxes that
   * lie inside another are dropped. A quarter turn (or none) gives one box, the same as
   * ColliderFootprint.placedExtent.
   * @param {{minX:number, maxX:number, minZ:number, maxZ:number}} local
   * @param {number} [sliceLength] longest cell side, before scale
   */
  static boxes(local, x, z, rotY, scale = 1, sliceLength = ObliqueSlices.SLICE_LENGTH) {
    if (!ObliqueSlices.isOblique(rotY)) return [ColliderFootprint.placedExtent(local, x, z, rotY, scale)];
    const columns = Math.max(1, Math.ceil((local.maxX - local.minX) / sliceLength - 1e-9));
    const rows = Math.max(1, Math.ceil((local.maxZ - local.minZ) / sliceLength - 1e-9));
    const cells = [];
    for (let i = 0; i < columns; i++) {
      for (let j = 0; j < rows; j++) {
        const part = {
          minX: local.minX + ((local.maxX - local.minX) * i) / columns,
          maxX: local.minX + ((local.maxX - local.minX) * (i + 1)) / columns,
          minZ: local.minZ + ((local.maxZ - local.minZ) * j) / rows,
          maxZ: local.minZ + ((local.maxZ - local.minZ) * (j + 1)) / rows,
        };
        cells.push(ColliderFootprint.placedExtent(part, x, z, rotY, scale));
      }
    }
    return cells.filter((c, i) => !cells.some((o, k) => k !== i && ObliqueSlices._holds(o, c, k < i)));
  }

  /** Does `outer` hold `inner`? Equal boxes count once: the earlier one is kept (`earlier`). */
  static _holds(outer, inner, earlier) {
    const EPS = 1e-9;
    const holds = outer.minX <= inner.minX + EPS && outer.maxX >= inner.maxX - EPS &&
      outer.minZ <= inner.minZ + EPS && outer.maxZ >= inner.maxZ - EPS;
    if (!holds) return false;
    const same = Math.abs(outer.minX - inner.minX) < EPS && Math.abs(outer.maxX - inner.maxX) < EPS &&
      Math.abs(outer.minZ - inner.minZ) < EPS && Math.abs(outer.maxZ - inner.maxZ) < EPS;
    return !same || earlier;
  }

  /**
   * The collision boxes (same fields as a LevelData collider, same id) for a collider whose bound
   * prop asks for `collision: "oriented"`. `box` is the collider's ordinary collision box; its
   * height and base are kept. Returns [box] when the prop is not turned obliquely.
   */
  static solids(box, prop, collider) {
    if (!prop || !ObliqueSlices.isOblique(prop.rotY)) return [box];
    const local = ColliderFootprint.localBox(prop, collider);
    const scale = prop.scale === undefined ? 1 : prop.scale;
    return ObliqueSlices.boxes(local, prop.x, prop.z, prop.rotY, scale).map((e) => Object.freeze({
      id: box.id,
      x: (e.minX + e.maxX) / 2,
      z: (e.minZ + e.maxZ) / 2,
      w: e.maxX - e.minX,
      d: e.maxZ - e.minZ,
      h: box.h,
      y: box.y,
      visible: box.visible,
    }));
  }
}
