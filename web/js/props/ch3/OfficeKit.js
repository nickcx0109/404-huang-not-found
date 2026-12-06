import * as THREE from 'three';
import { hash01, glowMaterial, glowing, seedParts, part, DEG } from './Shared.js';

/**
 * The office kit: pieces that turn a bare wall or a bare column into a room of the headquarters.
 * They are dressing, laid against the walls the level already has: none of them needs a collider.
 * Each stands with its back (+Z) on the wall and its face toward -Z, origin on the floor.
 */
export class OfficeKit {
  /**
   * A stretch of wall lining, `size.w` long: skirting board, a rail at chair height, a joint strip
   * every two metres and a shadow gap under the ceiling. `size.d` is how far it stands off the wall.
   */
  static wall(ctx) {
    const { factory, size, prop } = ctx;
    seedParts(prop);
    const { w, h, d } = size;
    const wall = new THREE.Group();
    const z = d / 2;
    wall.add(part(factory, 'ch3KitTrim', w, 0.12, d, 0, 0, 0));
    wall.add(part(factory, 'ch3KitRail', w, 0.07, d * 0.8, 0, 0.9, z - d * 0.4));
    wall.add(part(factory, 'ch3KitTrim', w, 0.05, d * 0.6, 0, h - 0.05, z - d * 0.3));
    const joints = Math.max(1, Math.round(w / 2));
    for (let i = 0; i <= joints; i++) {
      wall.add(part(factory, 'ch3KitRail', 0.03, h - 0.17, d * 0.4, -w / 2 + (w * i) / joints, 0.12, z - d * 0.2));
    }
    wall.traverse((child) => { child.castShadow = false; });
    return wall;
  }

  /**
   * An office door in its frame: a slim window beside the handle, a kick plate, a name plate at
   * eye level and a card reader on the frame whose lamp is still red. One door in four stands
   * ajar with nothing but dark behind it. `size` is the frame; the leaf is a little smaller.
   */
  static door(ctx) {
    const { factory, size, prop } = ctx;
    seedParts(prop);
    const { w, h, d } = size;
    const door = new THREE.Group();
    const jamb = 0.07;
    [-1, 1].forEach((side) => door.add(part(factory, 'ch3KitTrim', jamb, h, d, side * (w / 2 - jamb / 2), 0, 0)));
    door.add(part(factory, 'ch3KitTrim', w, jamb, d, 0, h - jamb, 0));
    door.add(part(factory, 'ch3Void', w - jamb * 2, h - jamb, 0.02, 0, 0, d / 2 - 0.01));

    const leafW = w - jamb * 2 - 0.01;
    const leafH = h - jamb - 0.01;
    const leaf = new THREE.Group();
    // Built from its hinge edge (x = 0) so that it can swing.
    leaf.add(part(factory, 'ch3KitDoor', leafW, leafH, 0.045, leafW / 2, 0, 0));
    leaf.add(part(factory, 'ch3KitRail', leafW, 0.24, 0.05, leafW / 2, 0, 0));
    leaf.add(part(factory, 'ch3Void', 0.12, leafH * 0.42, 0.05, leafW * 0.78, leafH * 0.46, 0));
    leaf.add(part(factory, 'ch3KitRail', 0.03, 0.03, 0.07, leafW * 0.9, 1.0, -0.035));
    leaf.add(part(factory, 'ch3KitRail', 0.13, 0.025, 0.02, leafW * 0.9 - 0.05, 1.0, -0.075));
    leaf.add(part(factory, 'ch3Ceramic', 0.24, 0.07, 0.05, leafW * 0.4, 1.52, -0.003));
    const ajar = hash01(prop, 1) < 0.25;
    leaf.position.set(-leafW / 2, 0, -d / 2 + 0.03);
    if (ajar) leaf.rotation.y = (18 + 30 * hash01(prop, 2)) * DEG;
    door.add(leaf);

    door.add(part(factory, 'ch3KitRail', 0.07, 0.11, 0.025, w / 2 - jamb / 2, 1.1, -d / 2 - 0.012));
    const lamp = glowing(new THREE.BoxGeometry(0.02, 0.02, 0.012), glowMaterial(factory, 'ch3Locked'));
    lamp.position.set(w / 2 - jamb / 2, 1.24, -d / 2 - 0.03);
    door.add(lamp);
    return door;
  }

  /**
   * Cladding for a square column or an outside corner: a plinth, a steel guard on each edge up to
   * trolley height, and a collar under the ceiling. `size` is a little larger than what it wraps.
   */
  static corner(ctx) {
    const { factory, size, prop } = ctx;
    seedParts(prop);
    const { w, h, d } = size;
    const corner = new THREE.Group();
    const ring = (y, height, grow, key) => {
      [-1, 1].forEach((side) => {
        corner.add(part(factory, key, w + grow, height, 0.03, 0, y, side * (d / 2 + grow / 2 - 0.015)));
        corner.add(part(factory, key, 0.03, height, d + grow, side * (w / 2 + grow / 2 - 0.015), y, 0));
      });
    };
    ring(0, 0.14, 0.03, 'ch3KitTrim');
    ring(h - 0.1, 0.1, 0.03, 'ch3KitTrim');
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
      corner.add(part(factory, 'ch3KitRail', 0.06, 1.15, 0.06, sx * (w / 2 - 0.02), 0.14, sz * (d / 2 - 0.02)));
    }));
    corner.traverse((child) => { child.castShadow = false; });
    return corner;
  }

  /**
   * The opening of a corridor, `size.w` wide: a pilaster on each side, a bulkhead across the top
   * down to door height and under it a hanging sign box, dead. Stands across the passage.
   */
  static corridor(ctx) {
    const { factory, size, prop } = ctx;
    seedParts(prop);
    const { w, h, d } = size;
    const portal = new THREE.Group();
    const head = Math.min(2.35, h - 0.4);
    [-1, 1].forEach((side) => {
      portal.add(part(factory, 'ch3KitTrim', 0.14, head, d, side * (w / 2 - 0.07), 0, 0));
      portal.add(part(factory, 'ch3KitRail', 0.16, 0.14, d + 0.03, side * (w / 2 - 0.07), 0, 0));
    });
    portal.add(part(factory, 'ch3KitTrim', w, h - head, d, 0, head, 0));
    portal.add(part(factory, 'ch3KitRail', w, 0.05, d + 0.03, 0, head, 0));
    const sign = part(factory, 'ch3KitRail', Math.min(1.1, w * 0.4), 0.2, 0.06, 0, head - 0.3, 0);
    if (hash01(prop, 1) < 0.5) sign.rotation.z = 6 * DEG;
    portal.add(sign);
    [-1, 1].forEach((side) => portal.add(part(factory, 'ch3KitRail', 0.012, 0.1, 0.012, side * Math.min(0.45, w * 0.16), head - 0.1, 0)));
    return portal;
  }
}
