// Fuel.js — fuel-barrel blowout (~5 s): an orange-gold rolling fireball in three tiers (white-gold
// core, orange body, deep-red edge) that settles into a sustained, tumbling flame bed, thick black
// smoke climbing in a leaning column, drifting embers, and a charred ground scar with cooling
// ember glow. Art only.
//
//   createEffect({ THREE, scene, position, radius, duration, quality }) -> { update(dt), dispose() }
//   update(dt) returns true while alive, false when finished (it has already cleaned up then).
//   Extra, optional: effect.light = { intensity, color, position } for the shared light manager.

import { EffectRig } from './burst/EffectRig.js';
import { smoothstep, lerp } from './burst/core.js';
import { FIRE_CORE, FIRE_BODY, FIRE_EDGE, SMOKE_OIL, SPARK, EMBER, FLASH_ORANGE, DUST_WARM } from './burst/ramps.js';

const TAU = Math.PI * 2;
const CEIL = [2.3, 3.1]; // soft cap (m above the floor) so clouds fade out under a low ceiling instead of being cut

class FuelEffect extends EffectRig {
  constructor(THREE, scene, opts) {
    // Each chapter floor has its own ground plane at y=0. FuelField reports the blast centre at
    // the height of the barrel (including when carried), so the ignition and ground use separate origins.
    super(THREE, scene, opts, { baseDuration: 5, baseRadius: 5, floorY: 0 });
    const R = 5 * this.s, rng = this.rng;
    this.wx = rng.range(-1.1, 1.1) * this.s; // gentle wind that leans the smoke column
    this.wz = rng.range(-1.1, 1.1) * this.s;
    this.ring = this.addDecal({ mode: 'ring', halfSize: 1.05 * R, color: [0.45, 0.38, 0.3], renderOrder: 3 });
    this.scorch = this.addDecal({ mode: 'scorch', halfSize: 0.85 * R, color: [0.025, 0.02, 0.018], renderOrder: 4 });
    this.smoke = this.addLayer({ mode: 'puff', capacity: 56, lift: 0.4, sort: true, shade: 1, renderOrder: 10, floorFade: 0.9 * this.s, topFade: CEIL, name: 'fuel-smoke' });
    this.dust = this.addLayer({ mode: 'puff', capacity: 14, lift: 0.42, floorFade: 0.25 * this.s, sort: true, shade: 1, renderOrder: 11, name: 'fuel-dust' });
    this.fire = this.addLayer({ mode: 'puff', capacity: 92, lift: 0.3, sort: true, shade: 0.7, renderOrder: 12, floorFade: 0.7 * this.s, topFade: CEIL, name: 'fuel-fire' });
    this.sparks = this.addLayer({ mode: 'streak', capacity: 26, renderOrder: 13, name: 'fuel-sparks' });
    this.glow = this.addLayer({ mode: 'glow', capacity: 52, floorFade: 1.1 * this.s, topFade: CEIL, renderOrder: 14, name: 'fuel-glow' });

    this.at(0, () => this.flash());
    this.at(0.02, () => this.droplets());
    this.at(0.01, () => this.dustPuffs());
    [0, 0.06, 0.12, 0.2, 0.3].forEach((t) => this.at(t, () => this.fireball()));
  }

  fireEnv(tau) { return smoothstep(0, 0.3, tau) * (1 - smoothstep(2.4, 3.9, tau)); }

  flash() {
    const { s, rng, px, pz, py, glow } = this;
    glow.spawn({ x: px, y: py + 1.0 * s, z: pz, w0: 3.2 * s, w1: 6.5 * s, life: 0.16, ramp: FLASH_ORANGE, add0: 1, variant: 1,
      rot: rng.range(0, TAU), rotV: 0.5, alpha: 0.8 });
    glow.spawn({ x: px, y: py + 1.0 * s, z: pz, w0: 1.8 * s, w1: 3 * s, life: 0.1, ramp: FLASH_ORANGE, add0: 1, variant: 0 });
  }

  /** One wave of the rolling ignition fireball: tiers core / body / edge. */
  fireball() {
    const { s, rng, q, px, pz, py } = this;
    const tier = (n, ramp, o) => {
      for (let i = 0, c = rng.count(n * q.count); i < c; i++) {
        const ang = rng.range(0, TAU), out = rng.range(o.out[0], o.out[1]) * s;
        const r0 = rng.range(0.1, 1) * s;
        this.fire.spawn({ x: px + Math.cos(ang) * r0, y: py + rng.range(0.4, 1.4) * s, z: pz + Math.sin(ang) * r0,
          vx: Math.cos(ang) * out, vy: rng.range(o.up[0], o.up[1]) * s, vz: Math.sin(ang) * out, drag: o.drag, grav: -3.4 * s,
          swirl: 4.5 * s, swirlF: 0.55, phase: rng.range(0, TAU), life: this.fit(rng.range(o.life[0], o.life[1])),
          w0: rng.range(o.w0[0], o.w0[1]) * s, w1: rng.range(o.w1[0], o.w1[1]) * s, h1: rng.range(o.w1[0], o.w1[1]) * s * 1.25,
          rot: rng.range(0, TAU), rotV: rng.range(-1.8, 1.8), er0: o.er0 ?? 0, er1: 0.93, add0: o.add ?? 0.55, add1: 0.25,
          tint: rng.range(0.85, 1), flick: 0.18, ramp });
      }
    };
    tier(6, FIRE_BODY, { out: [2, 5], up: [3.5, 8], drag: 1.5, life: [0.9, 1.5], w0: [1.4, 2.0], w1: [3.0, 4.6] });
    tier(1.2, FIRE_CORE, { out: [1, 3], up: [4, 9], drag: 1.7, life: [0.55, 0.9], w0: [1.2, 1.8], w1: [2.4, 3.4] });
    tier(4, FIRE_EDGE, { out: [2, 4.5], up: [2.5, 6], drag: 1.2, life: [1.2, 1.9], w0: [1.8, 2.6], w1: [4, 5.4], er0: 0.08, add: 0.4 });
  }

  droplets() {
    const { s, rng, q, px, pz, py } = this;
    for (let i = 0, n = rng.count(20 * q.count); i < n; i++) {
      const ang = rng.range(0, TAU), el = rng.range(0.4, 1.45), sp = rng.range(6, 16) * s;
      this.sparks.spawn({ x: px, y: py + 0.6 * s, z: pz, vx: Math.cos(ang) * Math.cos(el) * sp, vy: Math.sin(el) * sp,
        vz: Math.sin(ang) * Math.cos(el) * sp, drag: 0.5, grav: 13 * s, life: rng.range(0.7, 1.7), w0: rng.range(0.04, 0.08) * s,
        h0: 0.12 * s, stretch: 0.05, bounce: 0.3, ramp: SPARK, add0: 1, flick: 0.35, phase: rng.range(0, TAU) });
    }
  }

  dustPuffs() {
    const { s, rng, q, px, pz, gy } = this;
    for (let i = 0, n = rng.count(8 * q.count); i < n; i++) {
      const ang = rng.range(0, TAU), sp = rng.range(3, 7) * s;
      this.dust.spawn({ x: px + Math.cos(ang) * 0.8 * s, y: gy + 0.1 * s, z: pz + Math.sin(ang) * 0.8 * s,
        vx: Math.cos(ang) * sp, vy: rng.range(0.3, 1.2) * s, vz: Math.sin(ang) * sp, drag: 2, grav: -0.3 * s,
        life: this.fit(rng.range(0.9, 1.6)), w0: rng.range(1, 1.5) * s, w1: rng.range(2.4, 3.6) * s, h0: 0.8 * s, h1: 2.2 * s,
        rot: rng.range(0, TAU), rotV: rng.range(-0.5, 0.5), er1: 0.85, ramp: DUST_WARM, alpha: 0.45, tint: rng.range(0.85, 1.1) });
    }
  }

  flame(E) {
    const { s, rng, px, pz, gy } = this;
    const a = rng.range(0, TAU), r0 = Math.sqrt(rng.next()) * 1.5 * s, pick = rng.next();
    const ramp = pick < 0.22 ? FIRE_CORE : pick < 0.8 ? FIRE_BODY : FIRE_EDGE;
    const k = 0.6 + 0.4 * E, w0 = rng.range(1, 1.6) * s * k, w1 = w0 * rng.range(1.7, 2.4);
    this.fire.spawn({ x: px + Math.cos(a) * r0, y: gy + rng.range(0.15, 0.6) * s, z: pz + Math.sin(a) * r0,
      vx: this.wx * 0.3 + rng.range(-0.6, 0.6) * s, vy: rng.range(2.2, 4.4) * s * (0.7 + 0.3 * E), vz: this.wz * 0.3 + rng.range(-0.6, 0.6) * s,
      drag: 0.9, grav: -2.2 * s, swirl: 2.8 * s, swirlF: 0.8, phase: rng.range(0, TAU), life: this.fit(rng.range(0.75, 1.3)),
      w0, w1, h1: w1 * 1.5, rot: rng.range(-0.3, 0.3), rotV: rng.range(-1.2, 1.2), er1: 0.95, add0: 0.8, add1: 0.3,
      tint: rng.range(0.85, 1), flick: 0.2, ramp });
  }

  smokePuff() {
    const { s, rng, px, pz, gy } = this;
    this.smoke.spawn({ x: px + rng.range(-1.3, 1.3) * s, y: gy + rng.range(1, 1.8) * s, z: pz + rng.range(-1.3, 1.3) * s,
      vx: this.wx + rng.range(-0.5, 0.5) * s, vy: rng.range(4, 7) * s, vz: this.wz + rng.range(-0.5, 0.5) * s,
      drag: 0.35, grav: -1.3 * s, swirl: 1.4 * s, swirlF: 0.5, phase: rng.range(0, TAU), life: this.fit(rng.range(2.3, 3.3)),
      w0: rng.range(2, 2.8) * s, w1: rng.range(5.5, 9) * s, rot: rng.range(0, TAU), rotV: rng.range(-0.3, 0.3), er1: 1,
      ramp: SMOKE_OIL, alpha: 0.8, tint: rng.range(0.85, 1.1) });
  }

  ember() {
    const { s, rng, px, pz, gy } = this;
    const a = rng.range(0, TAU), r0 = Math.sqrt(rng.next()) * 1.8 * s;
    this.glow.spawn({ x: px + Math.cos(a) * r0, y: gy + rng.range(0.3, 1.2) * s, z: pz + Math.sin(a) * r0,
      vx: this.wx * 0.6 + rng.range(-1, 1) * s, vy: rng.range(1.5, 5) * s, vz: this.wz * 0.6 + rng.range(-1, 1) * s,
      drag: 0.6, grav: -0.5 * s, swirl: 3.5 * s, phase: rng.range(0, TAU), life: this.fit(rng.range(1.2, 2.8)),
      w0: rng.range(0.1, 0.2) * s, w1: 0.04 * s, ramp: EMBER, add0: 1, variant: 0, flick: 0.6 });
  }

  step(prev, tau, dE) {
    const q = this.q.count, E = this.fireEnv(tau);
    if (tau > 0.15 && tau < 4) this.emit('flame', 36 * q * E * dE, () => this.flame(E));
    const sEnv = smoothstep(0.12, 0.7, tau) * (1 - smoothstep(3.4, 4.3, tau));
    this.emit('smoke', 14 * q * sEnv * dE, () => this.smokePuff());
    const eEnv = smoothstep(0.1, 0.5, tau) * (1 - smoothstep(2.8, 4, tau));
    this.emit('ember', 13 * q * eEnv * dE, () => this.ember());

    const x = Math.min(1, tau / 0.5), e = 1 - (1 - x) ** 3;
    this.ring.set({ alpha: x < 1 ? 0.3 * (1 - x) ** 2 : 0, ring: 0.05 + 0.95 * e, width: 0.22 * (1 - 0.5 * x), time: tau });
    this.scorch.set({ alpha: 0.9 * smoothstep(0, 0.9, tau) * (1 - smoothstep(4, 4.95, tau)),
      glow: 0.9 * smoothstep(0.3, 1.2, tau) * (1 - smoothstep(1.8, 4.6, tau)), time: tau });

    const L = this.light, flick = 0.88 + 0.12 * Math.sin(tau * 23) * Math.sin(tau * 9.7 + 1.3);
    L.intensity = (Math.exp(-tau * 9) * 0.9 + (0.25 + 0.75 * E) * (1 - smoothstep(3.4, 4.9, tau))) * flick;
    L.color.setRGB(1, lerp(0.5, 0.8, Math.exp(-tau * 6)), lerp(0.18, 0.5, Math.exp(-tau * 9)));
  }
}

export function createEffect({ THREE, scene, position, radius = 5, duration = 5, quality = 'high', resources }) {
  const fx = new FuelEffect(THREE, scene, { position, radius, duration, quality, resources });
  return {
    update: (dt) => fx.update(dt),
    dispose: () => fx.dispose(),
    get light() { return fx.light; },
  };
}
