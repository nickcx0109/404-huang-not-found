/** One owned template per item id. Instances share the template's render resources. */
export class PickupModelLibrary {
  constructor(build, release) {
    this.build = build;
    this.release = release;
    this.templates = new Map();
    this.disposed = false;
  }

  get(id) {
    if (this.disposed) return Promise.resolve(null);
    if (!this.templates.has(id)) {
      const pending = Promise.resolve().then(() => this.build(id)).then(template => {
        if (!this.disposed) return template;
        if (template) this.release(template);
        return null;
      });
      this.templates.set(id, pending);
    }
    return this.templates.get(id);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const pending of this.templates.values()) {
      pending.then(template => {
        if (template) this.release(template);
      }, () => {});
    }
    this.templates.clear();
  }
}

/** Fit the model uniformly to the catalogue length and centre its footprint at ground level. */
export function pickupPlacement({ min, max }, length, clearance) {
  const width = max.x - min.x;
  const depth = max.z - min.z;
  const scale = length / Math.max(width, depth);
  return {
    scale,
    x: -(min.x + max.x) * scale / 2,
    y: clearance - min.y * scale,
    z: -(min.z + max.z) * scale / 2,
    width: width * scale,
    depth: depth * scale,
  };
}
