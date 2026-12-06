import * as THREE from 'three';
import { DECAL } from '../Ch3Decals.js';
import { hash01, part, tube, marks, onFloor, onWall } from './Shared.js';

/** Marks painted on floors and walls: blood pools, trails and smears, scorching and bullet holes. */
export class Stains {
  /**
   * Where somebody bled out: a pool that dried dark at the rim, what sprayed around it, and often
   * the prints of someone who walked out of it, fainter with every step. One pool in ten is recent:
   * redder and still wet enough to catch the flashlight.
   */
  static bloodPool(ctx) {
    const { factory, size, prop } = ctx;
    const set = marks(factory);
    const r = (salt) => hash01(prop, salt);
    const reach = Math.max(0.9, Math.min(size.w, size.d)) * 0.62;
    const group = new THREE.Group();
    if (r(66) < 0.45) { // nothing happened here but a spill, long dried
      group.add(onFloor(DECAL.water, reach * 1.6, reach * 1.6, set.plain, 0, 0, r(3) * 6.28, 0.016));
      group.add(onFloor(DECAL.grime, reach * 1.2, reach * 1.2, set.plain, 0, 0, r(4) * 6.28, 0.017));
      return group;
    }
    // paper lying in it soaked it up and went dark
    for (let i = 0; i < 4; i++) {
      const sheet = part(factory, 'ch3Blood', 0.21, 0.003, 0.3, (r(70 + i) - 0.5) * reach * 1.3, 0.022 + i * 0.001, (r(75 + i) - 0.5) * reach * 1.3);
      sheet.rotation.y = r(80 + i) * 3;
      sheet.castShadow = false;
      group.add(sheet);
    }
    group.add(onFloor(r(2) < 0.5 ? DECAL.poolA : DECAL.poolB, reach * 1.25, reach * 1.25, r(143) < 0.2 ? set.fresh : set.old, 0, 0, r(3) * 6.28, 0.016));
    const sprays = 1 + Math.floor(r(4) * 2);
    for (let i = 0; i < sprays; i++) {
      const spread = reach * (0.9 + r(10 + i));
      group.add(onFloor(i % 2 ? DECAL.splatterA : DECAL.splatterB, spread, spread, set.old, (r(20 + i) - 0.5) * reach * 1.4, (r(30 + i) - 0.5) * reach * 1.4, r(40 + i) * 6.28, 0.018 + i * 0.001));
    }
    if (r(5) < 0.55) {
      const heading = r(6) * 6.28;
      const steps = 6 + Math.floor(r(7) * 5);
      for (let i = 0; i < steps; i++) {
        const along = 0.5 + i * 0.62;
        const aside = (i % 2 ? 1 : -1) * 0.11;
        const x = -Math.sin(heading) * along + Math.cos(heading) * aside;
        const z = -Math.cos(heading) * along - Math.sin(heading) * aside;
        const fade = 1 - (i / steps) * 0.25;
        group.add(onFloor(DECAL.foot, 0.13 * fade, 0.3 * fade, i < 3 ? set.old : set.faint, x, z, heading + (r(50 + i) - 0.5) * 0.3, 0.02));
      }
    }
    return group;
  }

  /** Something heavy was dragged: a streak along the longer side of `size`, uneven and broken, from a pool. */
  static bloodTrail(ctx) {
    const { factory, size, prop } = ctx;
    const set = marks(factory);
    const alongZ = size.d >= size.w;
    const length = alongZ ? size.d : size.w;
    const width = Math.max(0.5, Math.min(0.9, alongZ ? size.w : size.d));
    const trail = new THREE.Group();
    const pieces = Math.max(3, Math.round(length / 1.1));
    const step = length / pieces;
    for (let i = 0; i < pieces; i++) {
      if (hash01(prop, 10 + i) < 0.12) continue;
      const along = -length / 2 + (i + 0.5) * step;
      const across = (hash01(prop, 30 + i) - 0.5) * width * 0.25;
      const wide = width * (0.55 + 0.6 * hash01(prop, 50 + i));
      const skew = (hash01(prop, 70 + i) - 0.5) * 0.12;
      trail.add(alongZ
        ? onFloor(DECAL.trail, wide, step * 1.08, set.old, across, along, skew, 0.017)
        : onFloor(DECAL.trail, wide, step * 1.08, set.old, along, across, Math.PI / 2 + skew, 0.017));
    }
    trail.add(onFloor(DECAL.poolB, width * 1.4, width * 1.4, set.old, alongZ ? 0 : -length / 2, alongZ ? length / 2 : 0, hash01(prop, 3) * 6.28, 0.016));
    return trail;
  }

  /**
   * Blood on a wall, in the wall's plane and seen from -Z: either a burst (a dense middle, fine
   * drops thinning outwards) with what ran down from it, or the broad smear of someone sliding down.
   * About half have a hand print that slid off.
   */
  static bloodSmear(ctx) {
    const { factory, size, prop } = ctx;
    const set = marks(factory);
    const { w, h } = size;
    const r = (salt) => hash01(prop, salt);
    const smear = new THREE.Group();
    if (r(64) < 0.4) { // only damp and dirt on this stretch of wall
      smear.add(onWall(DECAL.water, Math.max(w, 1.2), h * 0.9, set.plain, 0, h * 0.6, 0.012));
      smear.add(onWall(DECAL.grime, Math.max(w, 1.2) * 1.2, h * 0.7, set.plain, 0, h * 0.3, 0.013));
      return smear;
    }
    if (r(1) < 0.55) {
      const burst = Math.max(w, 1.1) * (1 + 0.5 * r(2));
      smear.add(onWall(r(3) < 0.5 ? DECAL.splatterA : DECAL.splatterB, burst, burst, set.old, (r(4) - 0.5) * w * 0.2, h * 0.72, 0.012));
      smear.add(onWall(DECAL.drips, burst * 0.6, h * 0.6, set.old, (r(5) - 0.5) * w * 0.2, h * 0.4, 0.014));
    } else {
      smear.add(onWall(DECAL.wipe, Math.max(w, 1.2) * 1.2, h * 0.75, set.old, 0, h * 0.5, 0.012));
      smear.add(onWall(DECAL.drips, w * 0.5, h * 0.4, set.old, (r(7) - 0.5) * w * 0.4, h * 0.22, 0.014));
    }
    if (r(8) < 0.55) {
      smear.add(onWall(DECAL.hand, 0.3, 0.42, r(9) < 0.12 ? set.fresh : set.old, (r(10) < 0.5 ? -1 : 1) * w * 0.45, h * 0.62, 0.016));
    }
    return smear;
  }

  /** Something burned against the wall (the wall is at the origin, the room is -Z): soot fanning out, a burnt-out bin and a computer case. */
  static scorch(ctx) {
    const { factory, prop } = ctx;
    const set = marks(factory);
    const burn = new THREE.Group();
    burn.add(onWall(DECAL.scorch, 2.6, 2.6, set.plain, 0, 1.15, 0.012));
    burn.add(onFloor(DECAL.scorch, 2.2, 2.2, set.plain, 0, -0.75, 0, 0.019));
    burn.add(tube(factory, 'ch3Void', 0.16, 0.34, 0.25, 0, -0.4, 10));
    const tower = part(factory, 'ch3Void', 0.18, 0.42, 0.44, -0.45, 0, -0.42);
    tower.rotation.set(0.12, hash01(prop, 1), -0.2);
    burn.add(tower);
    for (let i = 0; i < 9; i++) {
      const ash = part(factory, 'ch3Void', 0.05 + 0.12 * hash01(prop, 10 + i), 0.01, 0.05 + 0.1 * hash01(prop, 20 + i), (hash01(prop, 30 + i) - 0.5) * 1.6, 0.02, -0.2 - hash01(prop, 40 + i) * 1.3);
      ash.rotation.y = hash01(prop, 50 + i) * 3;
      ash.castShadow = false;
      burn.add(ash);
    }
    return burn;
  }

  /** A burst of gunfire into a wall (wall at the origin, room toward -Z) and the spent cases below. */
  static bulletHoles(ctx) {
    const { factory, prop } = ctx;
    const set = marks(factory);
    const r = (salt) => hash01(prop, salt);
    const burst = new THREE.Group();
    const groups = 2 + Math.floor(r(1) * 2);
    for (let i = 0; i < groups; i++) {
      const holes = onWall(DECAL.bullets, 0.95, 0.95, set.plain, (r(10 + i) - 0.5) * 1.8, 1.0 + r(20 + i) * 0.8, 0.012);
      holes.rotation.z = r(30 + i) * 6.28;
      burst.add(holes);
    }
    const cases = 9 + Math.floor(r(2) * 8);
    for (let i = 0; i < cases; i++) {
      const brass = tube(factory, 'ch3Brass', 0.006, 0.024, (r(40 + i) - 0.5) * 2.4, 0.02, -0.5 - r(60 + i) * 2.2, 5);
      brass.rotation.set(0, r(80 + i) * 6.28, Math.PI / 2);
      brass.castShadow = false;
      burst.add(brass);
    }
    return burst;
  }
}
