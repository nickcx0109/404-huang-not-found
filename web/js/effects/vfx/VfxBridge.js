/** Connect game-owned effect records/events to VFX-only modules. Never changes game records. */
export class VfxBridge {
  constructor({ manager, context, events, factories, resources }) {
    this.manager = manager;
    this.context = context;
    this.factories = factories;
    this.resources = resources;
    this.fireRecords = new Map();
    this.liveFire = new Set();
    this._disposed = false;
    this._unsubscribe = events.on('effect.exploded', detail => this.onExplosion(detail));
  }

  onExplosion(detail) {
    if (this._disposed || !detail || (detail.kind !== 'grenade' && detail.kind !== 'fuel')) return;
    this._spawn(detail.kind, detail, detail.radius, detail.kind === 'fuel' ? 5 : 2);
  }

  _spawn(kind, origin, radius, duration) {
    const { THREE, scene } = this.manager;
    const position = new THREE.Vector3(origin.x, origin.y ?? 0, origin.z);
    try {
      const effect = this.factories[kind]({ THREE, scene, position, radius, duration, resources: this.resources });
      return this.manager.add(effect, { position, radius, duration });
    } catch (error) {
      console.error(`Could not create ${kind} VFX`, error);
      return null;
    }
  }

  update() {
    if (this._disposed) return;
    const live = this.liveFire;
    live.clear();
    for (const effect of this.context.effects) {
      if (effect.kind !== 'fire') continue;
      live.add(effect);
      if (this.fireRecords.has(effect)) continue;
      const duration = Math.max(0.05, effect.endsAt !== undefined && Number.isFinite(this.context.time)
        ? effect.endsAt - this.context.time : effect.seconds ?? 6);
      this.fireRecords.set(effect, this._spawn('fire', effect.position, effect.radius ?? 3, duration));
    }
    for (const [effect, record] of this.fireRecords) {
      if (live.has(effect)) continue;
      if (record) this.manager.disposeRecord(record);
      this.fireRecords.delete(effect);
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._unsubscribe();
    this.fireRecords.clear();
    this.liveFire.clear();
    this.manager.dispose();
  }
}
