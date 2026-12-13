/** Owns effect lifetimes and a two-light shared warm-light pool. */
export class VfxManager {
  constructor({ THREE, scene, maxLights = 2, lightColor = 0xffa45f }) {
    this.THREE = THREE;
    this.scene = scene;
    this.maxLights = maxLights;
    this.effects = new Set();
    this.generation = 0;
    this.lights = Array.from({ length: maxLights }, () => {
      const light = new THREE.PointLight(lightColor, 0, 9, 2);
      // Three r128 specializes lit materials on the number of visible lights.
      // An unowned slot stays visible at zero intensity to keep that count stable.
      scene.add(light);
      return { light, owner: null };
    });
  }

  get size() { return this.effects.size; }
  get activeLights() { return this.lights.filter(slot => slot.owner).length; }
  token() { return this.generation; }

  async load(loader, createArgs, options) {
    const token = this.generation;
    const module = await loader();
    if (token !== this.generation) return null;
    if (typeof module.createEffect !== 'function') throw new TypeError('Effect module must export createEffect()');
    const effect = module.createEffect(createArgs);
    if (token !== this.generation) { effect?.dispose?.(); return null; }
    return this.add(effect, options);
  }

  add(effect, { position, radius = 2, duration = 3, light = true } = {}) {
    if (!effect || typeof effect.update !== 'function' || typeof effect.dispose !== 'function') {
      throw new TypeError('Effect must provide update(dt) and dispose()');
    }
    const record = { effect, age: 0, duration: Math.max(0.05, duration), radius,
      position: position.clone ? position.clone() : new this.THREE.Vector3(position.x, position.y, position.z),
      light: null, disposed: false };
    this.effects.add(record);
    if (light) {
      const slot = this.lights.find(candidate => !candidate.owner);
      if (slot) { slot.owner = record; record.light = slot.light; }
    }
    return record;
  }

  update(dt) {
    for (const record of this.effects) {
      record.age += dt;
      let alive = false;
      try { alive = record.effect.update(dt) !== false; }
      catch (error) { this.disposeRecord(record); throw error; }
      if (!alive || record.age >= record.duration) {
        this.disposeRecord(record);
        continue;
      }
      if (record.light) {
        record.light.position.set(record.position.x, record.position.y + 0.55, record.position.z);
        const t = Math.min(record.age / 0.22, (record.duration - record.age) / 0.45, 1);
        record.light.intensity = Math.max(0, t) * Math.min(5.5, 1.2 + record.radius * 0.55);
        record.light.distance = Math.max(3, record.radius * 3.2);
      }
    }
  }

  disposeRecord(record) {
    if (!record || record.disposed) return;
    record.disposed = true;
    this.effects.delete(record);
    const slot = this.lights.find(candidate => candidate.owner === record);
    if (slot) { slot.owner = null; slot.light.intensity = 0; }
    try { record.effect.dispose(); } catch (error) { console.error('Effect disposal failed', error); }
  }

  clear() {
    this.generation++;
    for (const record of [...this.effects]) this.disposeRecord(record);
  }

  dispose() {
    this.clear();
    for (const slot of this.lights) {
      this.scene.remove(slot.light);
      slot.light.dispose?.();
    }
    this.lights.length = 0;
  }
}
