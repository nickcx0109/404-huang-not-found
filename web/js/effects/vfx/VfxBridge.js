/** Connect game-owned effect records/events to VFX-only modules. Never changes game records. */
export class VfxBridge {
  constructor({ manager, context, events, loaders }) {
    this.manager = manager;
    this.context = context;
    this.loaders = loaders;
    this.fireRecords = new Map();
    this._disposed = false;
    this._unsubscribe = events.on('effect.exploded', detail => this.onExplosion(detail));
  }

  onExplosion(detail) {
    if (this._disposed || !detail || !['grenade', 'fuel'].includes(detail.kind)) return;
    const loader = detail.kind === 'fuel' ? this.loaders.fuel : this.loaders.grenade;
    const position = new this.manager.THREE.Vector3(detail.x, detail.y ?? 0, detail.z);
    this.manager.load(loader, { THREE: this.manager.THREE, scene: this.manager.scene, position,
      radius: detail.radius, duration: detail.kind === 'fuel' ? 5 : 2 },
    { position, radius: detail.radius, duration: detail.kind === 'fuel' ? 5 : 2, light: true })
      .catch(error => console.error('VFX explosion adapter failed to load', error));
  }

  update() {
    if (this._disposed) return;
    const live = new Set(this.context.effects);
    for (const effect of live) {
      if (effect.kind !== 'fire' || this.fireRecords.has(effect)) continue;
      const position = new this.manager.THREE.Vector3(effect.position.x, effect.position.y ?? 0, effect.position.z);
      const duration = Math.max(0.05, effect.endsAt !== undefined && Number.isFinite(this.context.time)
        ? effect.endsAt - this.context.time : effect.seconds ?? 6);
      const pending = { record: null };
      this.fireRecords.set(effect, pending);
      this.manager.load(this.loaders.fire, { THREE: this.manager.THREE, scene: this.manager.scene, position,
        radius: effect.radius ?? 3, duration },
      { position, radius: effect.radius ?? 3, duration, light: true }).then(record => {
        if (!record) return;
        if (this._disposed || !this.context.effects.includes(effect)) this.manager.disposeRecord(record);
        else pending.record = record;
      }).catch(error => console.error('VFX fire adapter failed to load', error));
    }
    for (const [effect, pending] of this.fireRecords) {
      if (live.has(effect)) continue;
      if (pending.record) this.manager.disposeRecord(pending.record);
      this.fireRecords.delete(effect);
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._unsubscribe();
    this.fireRecords.clear();
    this.manager.dispose();
  }
}
