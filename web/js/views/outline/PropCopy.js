/**
 * A fresh copy of a level prop made with the PropFactory for a view of its own (an outline is drawn around
 * it; the level's own mesh has been merged away by the StaticBatcher). A built prop owns the geometry its
 * builder made, and the outline drawn around it shares that geometry, so the view that made the copy gives
 * it back when it is disposed; otherwise every restart leaves the old copies' buffers on the graphics card.
 * A model's parts (`userData.model`, ModelLibrary) share their geometry with every other copy of the model
 * and are left alone. No `three` import: it only walks `children` and calls `dispose()`.
 */
export class PropCopy {
  /** Disposes the geometry `object` built for itself, each geometry once. @param {object|null} object */
  static release(object) {
    const geometries = new Set();
    PropCopy.#collect(object, geometries);
    for (const geometry of geometries) geometry.dispose();
  }

  static #collect(object, geometries) {
    if (!object || object.userData?.model) return;
    if (object.isMesh && typeof object.geometry?.dispose === 'function') geometries.add(object.geometry);
    for (const child of object.children ?? []) PropCopy.#collect(child, geometries);
  }
}
