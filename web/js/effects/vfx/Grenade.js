// Grenade.js — short, hard cinematic blast (~2 s): warm-white flash with rays, irregular fire
// lobes and a few tall tongues, a ground dust shockwave plus rolling dust, tumbling dirt, bouncing
// sparks, drifting embers, a scorch scar, and grey smoke that dissolves away. Art only.
//
//   createEffect({ THREE, scene, position, radius, duration, quality }) -> { update(dt), dispose() }
//   update(dt) returns true while alive, false when finished (it has already cleaned up then).
//   Extra, optional: effect.light = { intensity, color, position } for the shared light manager.

import { EffectRig } from './burst/EffectRig.js';
import { clamp, smoothstep, lerp } from './burst/core.js';
import { FIRE_BLAST, FIRE_BODY, FIRE_EDGE, DUST_WARM, DIRT, SMOKE_BLAST, SPARK, EMBER, FLASH_WHITE } from './burst/ramps.js';

const TAU = Math.PI * 2;
const CEIL = [2.3, 3.1]; // soft cap (m above the floor) so clouds fade out under a low ceiling instead of being cut

class GrenadeEffect extends EffectRig {
  constructor(THREE, scene, opts) {
    super(THREE, scene, opts, { baseDuration: 2, baseRadius: 5 });
    const R = 5 * this.s;
    this.ring = this.addDecal({ mode: 'ring', halfSize: 1.2 * R, color: [0.5, 0.42, 0.33], renderOrder: 3 });
    this.scorch = this.addDecal({ mode: 'scorch', halfSize: 0.62 * R, color: [0.03, 0.025, 0.02], renderOrder: 4 });
    this.dust = this.addLayer({ mode: 'puff', capacity: 52, lift: 0.42, floorFade: 0.25 * this.s, sort: true, shade: 1, renderOrder: 10, name: 'grenade-dust' });
    this.smoke = this.addLayer({ mode: 'puff', capacity: 16, lift: 0.4, floorFade: 0.9 * this.s, topFade: CEIL, sort: true, shade: 1, renderOrder: 11, name: 'grenade-smoke' });
    this.fire = this.addLayer({ mode: 'puff', capacity: 46, lift: 0.3, floorFade: 0.7 * this.s, topFade: CEIL, sort: true, shade: 0.7, renderOrder: 12, name: 'grenade-fire' });
    this.sparks = this.addLayer({ mode: 'streak', capacity: 48, renderOrder: 13, name: 'grenade-sparks' });
    this.glow = this.addLayer({ mode: 'glow', capacity: 18, floorFade: 1.1 * this.s, topFade: CEIL, renderOrder: 14, name: 'grenade-glow' });

    this.at(0, () => this.flash());
    this.at(0, () => this.sparkBurst(34));
    [0, 0.035, 0.07, 0.11].forEach((t, j) => this.at(t, () => this.fireWave(j)));
    [0.02, 0.08, 0.17].forEach((t) => this.at(t, () => this.dustWave(9)));
    this.at(0.02, () => this.dirt());
    [0.05, 0.16, 0.3, 0.45].forEach((t) => this.at(t, () => this.smokePuffs(3)));
    this.at(0.05, () => this.sparkBurst(10));
    this.at(0.04, () => this.embers());
  }

  flash() {
    const { s, rng, px, pz, gy } = this, g = this.glow;
    // small, short white-gold core: a punch, not a screen-filling cloud
    g.spawn({ x: px, y: gy + 1.0 * s, z: pz, w0: 3.5 * s, w1: 7 * s, life: 0.13, ramp: FLASH_WHITE, add0: 1, variant: 1,
      rot: rng.range(0, TAU), rotV: 0.8, alpha: 0.8 });
    g.spawn({ x: px, y: gy + 1.0 * s, z: pz, w0: 2 * s, w1: 3.4 * s, life: 0.08, ramp: FLASH_WHITE, add0: 1, variant: 0 });
    // hot core of the fireball: orange-gold, mostly alpha-blended so it keeps an outline
    for (let i = 0; i < 2; i++) {
      this.fire.spawn({ x: px + rng.range(-0.4, 0.4) * s, y: gy + rng.range(0.8, 1.3) * s, z: pz + rng.range(-0.4, 0.4) * s,
        life: 0.3, w0: 1.8 * s, w1: rng.range(3.6, 4.6) * s, rot: rng.range(0, TAU), rotV: rng.range(-2, 2),
        ramp: FIRE_BLAST, add0: 0.8, add1: 0.3, er1: 0.75, drag: 2, grav: -2 * s, tint: 1 });
    }
  }

  fireWave(j) {
    const { s, rng, q, px, pz, gy } = this;
    const n = rng.count(4.5 * q.count);
    for (let i = 0; i < n; i++) {
      const ang = rng.range(0, TAU), el = rng.range(0.1, 1.1), sp = rng.range(4.5, 11) * s;
      const dx = Math.cos(ang) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(ang) * Math.cos(el);
      const o = rng.range(0.15, 1) * 0.5 * s;
      this.fire.spawn({ x: px + dx * o, y: gy + rng.range(0.5, 1.2) * s, z: pz + dz * o,
        vx: dx * sp, vy: dy * sp * 0.9 + 1.5 * s, vz: dz * sp, life: rng.range(0.38, 0.75),
        w0: rng.range(1.0, 1.6) * s, w1: rng.range(2.6, 4.2) * s, rot: rng.range(0, TAU), rotV: rng.range(-2.5, 2.5),
        drag: 3.4, grav: -2.6 * s, swirl: 4 * s, swirlF: 0.7, phase: rng.range(0, TAU), er1: 0.92,
        add0: 0.55, add1: 0.15, tint: rng.range(0.85, 1.05), flick: 0.15, ramp: j === 0 ? FIRE_BLAST : j < 3 ? FIRE_BODY : FIRE_EDGE });
    }
    if (j === 1 || j === 2) { // tall tongues licking upward
      for (let i = 0; i < rng.count(2 * q.count); i++) {
        this.fire.spawn({ x: px + rng.range(-1, 1) * s, y: gy + 0.6 * s, z: pz + rng.range(-1, 1) * s,
          vx: rng.range(-1.5, 1.5) * s, vy: rng.range(9, 14) * s, vz: rng.range(-1.5, 1.5) * s, life: rng.range(0.5, 0.8),
          w0: 0.8 * s, w1: 1.7 * s, h0: 1.2 * s, h1: 4.6 * s, rot: rng.range(-0.25, 0.25), rotV: rng.range(-0.8, 0.8),
          drag: 2.2, swirl: 3 * s, phase: rng.range(0, TAU), er1: 0.92, add0: 0.8, add1: 0.3, ramp: FIRE_BODY, flick: 0.2 });
      }
    }
  }

  dustWave(base) {
    const { s, rng, q, px, pz, gy } = this;
    for (let i = 0, n = rng.count(base * q.count); i < n; i++) {
      const ang = rng.range(0, TAU), r0 = rng.range(0.3, 1.2) * s, sp = rng.range(5, 12) * s;
      this.dust.spawn({ x: px + Math.cos(ang) * r0, y: gy + 0.1 * s, z: pz + Math.sin(ang) * r0,
        vx: Math.cos(ang) * sp, vy: rng.range(0.4, 1.8) * s, vz: Math.sin(ang) * sp, drag: 2, grav: -0.35 * s,
        life: this.fit(rng.range(0.9, 1.6)), w0: rng.range(1.0, 1.6) * s, w1: rng.range(3.4, 5.4) * s,
        h0: 0.9 * s, h1: rng.range(2.4, 3.9) * s, rot: rng.range(0, TAU), rotV: rng.range(-0.6, 0.6),
        swirl: 0.8 * s, phase: rng.range(0, TAU), er1: 0.85, ramp: DUST_WARM, alpha: 0.5, tint: rng.range(0.85, 1.1) });
    }
  }

  dirt() {
    if (!this.q.rich) return;
    const { s, rng, px, pz, gy } = this;
    for (let i = 0; i < 8; i++) {
      const ang = rng.range(0, TAU), sp = rng.range(4, 10) * s;
      this.dust.spawn({ x: px, y: gy + 0.3 * s, z: pz, vx: Math.cos(ang) * sp, vy: rng.range(7, 13) * s, vz: Math.sin(ang) * sp,
        drag: 0.3, grav: 18 * s, life: this.fit(rng.range(0.6, 1.1)), w0: rng.range(0.35, 0.7) * s, w1: rng.range(0.25, 0.5) * s,
        rot: rng.range(0, TAU), rotV: rng.range(-6, 6), er1: 0.5, ramp: DIRT });
    }
  }

  smokePuffs(count) {
    const { s, rng, q, px, pz, gy } = this;
    for (let i = 0, n = rng.count(count * q.count); i < n; i++) {
      this.smoke.spawn({ x: px + rng.range(-1, 1) * s, y: gy + rng.range(0.8, 1.8) * s, z: pz + rng.range(-1, 1) * s,
        vx: rng.range(-1.5, 1.5) * s, vy: rng.range(2.8, 5) * s, vz: rng.range(-1.5, 1.5) * s, drag: 0.9, grav: -1.1 * s,
        swirl: 1.2 * s, phase: rng.range(0, TAU), life: this.fit(rng.range(1.3, 1.85)), w0: rng.range(2.6, 3.6) * s,
        w1: rng.range(7, 10) * s, rot: rng.range(0, TAU), rotV: rng.range(-0.35, 0.35), er1: 0.98,
        ramp: SMOKE_BLAST, alpha: 0.45, tint: rng.range(0.85, 1.1) });
    }
  }

  sparkBurst(count) {
    const { s, rng, q, px, pz, gy } = this;
    for (let i = 0, n = rng.count(count * q.count); i < n; i++) {
      const ang = rng.range(0, TAU), el = rng.range(0.1, 1.35), sp = rng.range(9, 26) * s;
      this.sparks.spawn({ x: px, y: gy + 0.4 * s, z: pz, vx: Math.cos(ang) * Math.cos(el) * sp, vy: Math.sin(el) * sp,
        vz: Math.sin(ang) * Math.cos(el) * sp, drag: 0.6, grav: 15 * s, life: rng.range(0.5, 1.3), w0: rng.range(0.05, 0.11) * s,
        h0: 0.15 * s, stretch: 0.055, bounce: 0.38, ramp: SPARK, add0: 1, flick: 0.35, phase: rng.range(0, TAU) });
    }
  }

  embers() {
    if (!this.q.rich) return;
    const { s, rng, px, pz, gy } = this;
    for (let i = 0; i < 10; i++) {
      const ang = rng.range(0, TAU), sp = rng.range(3, 7) * s;
      this.glow.spawn({ x: px, y: gy + 0.6 * s, z: pz, vx: Math.cos(ang) * sp, vy: rng.range(3, 8) * s, vz: Math.sin(ang) * sp,
        drag: 1, grav: -0.4 * s, swirl: 3 * s, phase: rng.range(0, TAU), life: this.fit(rng.range(0.8, 1.6)),
        w0: rng.range(0.2, 0.35) * s, w1: 0.06 * s, ramp: EMBER, add0: 1, variant: 0, flick: 0.6 });
    }
  }

  step(prev, tau) {
    const x = clamp(tau / 0.55), e = 1 - (1 - x) * (1 - x) * (1 - x);
    this.ring.set({ alpha: x < 1 ? 0.4 * (1 - x) * (1 - x) : 0, ring: 0.05 + 0.95 * e, width: 0.24 * (1 - 0.5 * x), time: tau });
    const fadeIn = smoothstep(0, 0.12, tau);
    this.scorch.set({ alpha: 0.8 * fadeIn * (1 - smoothstep(1.2, 1.96, tau)),
      glow: 0.55 * fadeIn * (1 - smoothstep(0.15, 1.3, tau)), time: tau });
    const L = this.light;
    L.intensity = Math.max(Math.exp(-tau * 16), 0.5 * Math.exp(-tau * 3.5)) * (0.92 + 0.08 * Math.sin(tau * 61));
    L.color.setRGB(1, lerp(0.62, 0.95, Math.exp(-tau * 10)), lerp(0.28, 0.75, Math.exp(-tau * 14)));
  }
}

export function createEffect({ THREE, scene, position, radius = 5, duration = 2, quality = 'high', resources }) {
  const fx = new GrenadeEffect(THREE, scene, { position, radius, duration, quality, resources });
  return {
    update: (dt) => fx.update(dt),
    dispose: () => fx.dispose(),
    get light() { return fx.light; },
  };
}
