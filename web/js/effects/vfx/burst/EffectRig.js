// burst/EffectRig.js — the shared skeleton of a one-shot effect: owns the layers/decals, converts
// real seconds to the effect's authored timeline, runs scheduled emissions, and cleans up.
//
// An effect is authored in "base seconds" at "base radius"; `duration` stretches time by
// k = duration / baseDuration and `radius` scales size and speed by s = radius / baseRadius.

import { clamp, makeRng, qualityOf } from './core.js';
import { getPuffAtlas } from './textures.js';
import { ParticleLayer } from './ParticleLayer.js';
import { GroundDecal } from './GroundDecal.js';

export class EffectRig {
  constructor(THREE, scene, { position, radius, duration, quality }, { baseDuration, baseRadius, floorY }) {
    this.THREE = THREE; this.scene = scene;
    this.px = position?.x ?? 0; this.py = position?.y ?? 0; this.pz = position?.z ?? 0;
    this.floorY = floorY ?? this.py;
    this.q = qualityOf(quality);
    this.s = (radius > 0 ? radius : baseRadius) / baseRadius;
    this.base = baseDuration;
    this.duration = duration > 0 ? duration : baseDuration;
    this.k = this.duration / baseDuration;
    this.t = 0; this.tau = 0; this.alive = true;
    this.rng = makeRng((Math.random() * 4294967296) >>> 0);
    this.atlas = getPuffAtlas(THREE);
    this.layers = []; this.decals = [];
    this._events = []; this._carry = Object.create(null);
    this._disposed = false;
    /** Read-only hint for the shared light manager: 0..1+ strength, warm colour, a point above the blast. */
    this.light = { intensity: 0, color: new THREE.Color(1, 0.7, 0.35), position: new THREE.Vector3(this.px, this.py + 1.2 * this.s, this.pz) };
  }

  get gy() { return this.floorY; }

  /** `capacity` is given for 'high'; scaled down with quality. */
  addLayer(o) {
    const capacity = Math.max(4, Math.ceil(o.capacity * this.q.count) + 2);
    const layer = new ParticleLayer(this.THREE, this.scene, {
      map: this.atlas, floorY: this.gy, ...o, capacity, sort: !!o.sort && this.q.sort,
    });
    this.layers.push(layer);
    return layer;
  }

  addDecal(o) {
    const d = new GroundDecal(this.THREE, this.scene, { x: this.px, y: this.gy, z: this.pz, ...o });
    this.decals.push(d);
    return d;
  }

  /** Runs fn once when the timeline reaches `at` base-seconds. */
  at(at, fn) { this._events.push({ at, fn, done: false }); }

  /** Spawns about `amount` particles over this step through fn (carries the fraction). */
  emit(key, amount, fn) {
    let c = (this._carry[key] || 0) + amount;
    while (c >= 1) { fn(); c -= 1; }
    this._carry[key] = c;
  }

  /** Caps a particle lifetime so it is gone before the effect ends (nothing pops out at the end). */
  fit(life) { return Math.max(0.05, Math.min(life, this.base - 0.04 - this.tau)); }

  /** Subclass hook: emissions, decals, light. tau/prev in base seconds, dE the step in base seconds. */
  step() {}

  /** Advance by dt real seconds. Returns true while alive, false once finished (already disposed). */
  update(dt) {
    if (!this.alive) return false;
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    this.t += dt;
    const prev = this.tau;
    this.tau = Math.min(this.t / this.k, this.base);
    const dE = this.tau - prev;
    for (const e of this._events) if (!e.done && e.at <= this.tau) { e.done = true; e.fn(); }
    this.step(prev, this.tau, dE);
    for (const l of this.layers) l.update(dE);
    if (this.t >= this.duration) {
      this.alive = false;
      this.dispose();
      return false;
    }
    return true;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.alive = false;
    for (const l of this.layers) l.dispose();
    for (const d of this.decals) d.dispose();
    this.layers.length = 0; this.decals.length = 0; this._events.length = 0;
    this.light.intensity = 0;
  }
}
