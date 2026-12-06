import * as THREE from 'three';
import { DECAL } from '../Ch3Decals.js';
import { hash01, seedParts, part, tube, marks, onWall, stick, DEG, v3 } from './Shared.js';

/** Clutter and wreckage left after the building was overrun: loose paper, boxes, rubbish, rubble, glass, boards, cables, barricades, a broken door and fallen ceiling tiles. */
export class Wreckage {
  /** Paper all over the floor: thick in the middle of the patch, a few sheets far out, one dropped stack. */
  static papers(ctx) {
    const { factory, size, prop } = ctx;
    seedParts(prop);
    const mess = new THREE.Group();
    const count = 34 + Math.floor(hash01(prop, 1) * 22);
    for (let i = 0; i < count; i++) {
      const x = (hash01(prop, 10 + i) + hash01(prop, 100 + i) - 1) * size.w * 0.55;
      const z = (hash01(prop, 40 + i) + hash01(prop, 130 + i) - 1) * size.d * 0.55;
      const sheet = part(factory, 'ch3Paper', 0.21, 0.003, 0.3, x, 0.014 + (i % 7) * 0.0012, z);
      sheet.rotation.y = hash01(prop, 70 + i) * Math.PI;
      if (hash01(prop, 160 + i) < 0.12) { // curled up, or lying against another sheet
        sheet.rotation.x = (hash01(prop, 190 + i) - 0.5) * 0.6;
        sheet.position.y += 0.03;
      }
      sheet.castShadow = false;
      mess.add(sheet);
    }
    if (hash01(prop, 2) < 0.6) {
      const stack = part(factory, 'ch3Paper', 0.22, 0.04 + 0.05 * hash01(prop, 3), 0.31, (hash01(prop, 4) - 0.5) * size.w * 0.4, 0.012, (hash01(prop, 5) - 0.5) * size.d * 0.4);
      stack.rotation.y = hash01(prop, 6) * 3;
      mess.add(stack);
    }
    return mess;
  }

  /** Cardboard boxes dumped in a heap: some open, one crushed flat, none square to another. */
  static boxPile(ctx) {
    const { factory, prop } = ctx;
    seedParts(prop);
    const r = (salt) => hash01(prop, salt);
    const pile = new THREE.Group();
    const count = 4 + Math.floor(r(1) * 4);
    for (let i = 0; i < count; i++) {
      const bw = 0.35 + 0.3 * r(10 + i);
      const bh = 0.25 + 0.3 * r(20 + i);
      const bd = 0.3 + 0.25 * r(30 + i);
      const stacked = i > 2 && r(40 + i) < 0.5;
      const crushed = !stacked && r(50 + i) < 0.2;
      const box = new THREE.Group();
      box.add(part(factory, 'crate', bw, crushed ? 0.06 : bh, bd, 0, 0, 0));
      if (!crushed && r(60 + i) < 0.5) { // open: two flaps up
        [-1, 1].forEach((side) => {
          const flap = part(factory, 'crate', bw, 0.012, bd * 0.5, 0, 0, 0);
          flap.position.set(0, bh, side * bd * 0.5);
          flap.rotation.x = side * (0.5 + r(70 + i));
          box.add(flap);
        });
      }
      box.position.set((r(80 + i) - 0.5) * 1.5, stacked ? 0.3 : 0, (r(90 + i) - 0.5) * 1.1);
      box.rotation.set(stacked ? (r(100 + i) - 0.5) * 0.3 : 0, r(110 + i) * 3, stacked ? (r(120 + i) - 0.5) * 0.4 : 0);
      pile.add(box);
    }
    return pile;
  }

  /** Waste bin kicked over, its contents across the floor. */
  static trash(ctx) {
    const { factory, prop } = ctx;
    const r = (salt) => hash01(prop, salt);
    const mess = new THREE.Group();
    const bin = tube(factory, 'ch3Bin', 0.15, 0.34, 0, 0.15, 0, 9);
    bin.rotation.set(0, r(1) * 6, Math.PI / 2);
    mess.add(bin);
    for (let i = 0; i < 11; i++) {
      const ball = part(factory, 'ch3Paper', 0.05 + 0.05 * r(10 + i), 0.04, 0.05 + 0.04 * r(20 + i), (r(30 + i) - 0.3) * 1.2, 0.012, (r(40 + i) - 0.5) * 0.9);
      ball.rotation.set(r(50 + i), r(60 + i) * 3, r(70 + i));
      mess.add(ball);
    }
    return mess;
  }

  /**
   * An opening taped shut (it lies in the prop's plane, seen from -Z): two strips of warning tape
   * crossed over it and a third hanging loose. `size` is the opening.
   */
  static tape(ctx) {
    const { factory, size, prop } = ctx;
    const { w, h } = size;
    const tape = new THREE.Group();
    const strip = (x0, y0, x1, y1, sag) => {
      const length = Math.hypot(x1 - x0, y1 - y0);
      const piece = part(factory, 'ch3Hazard', length, 0.07, 0.004, 0, -0.035, 0);
      const holder = new THREE.Group();
      holder.position.set((x0 + x1) / 2, (y0 + y1) / 2 - sag, -0.03 - 0.02 * hash01(prop, Math.round(x0 * 10 + y1 * 7)));
      holder.rotation.z = Math.atan2(y1 - y0, x1 - x0);
      piece.castShadow = false;
      holder.add(piece);
      tape.add(holder);
    };
    strip(-w / 2, 0.35, w / 2, h - 0.3, 0);
    strip(-w / 2, h - 0.45, w / 2, 0.5, 0);
    strip(-w / 2, h * 0.55, w / 2, h * 0.5, 0.05);
    strip(w * 0.1, h * 0.52, w * 0.32, 0.12, 0); // torn end hanging down
    return tape;
  }

  /** Fallen ceiling tiles and broken board on the floor. */
  static debris(ctx) {
    const { factory, size, prop } = ctx;
    const heap = new THREE.Group();
    const count = 5 + Math.floor(hash01(prop, 1) * 5);
    for (let i = 0; i < count; i++) {
      const w = 0.3 + 0.4 * hash01(prop, 10 + i);
      const piece = part(
        factory, hash01(prop, 20 + i) < 0.5 ? 'ch3Debris' : 'ch3Ceiling', w, 0.04, w * (0.6 + 0.6 * hash01(prop, 30 + i)),
        (hash01(prop, 40 + i) - 0.5) * size.w, 0.02 + hash01(prop, 50 + i) * size.h, (hash01(prop, 60 + i) - 0.5) * size.d
      );
      piece.rotation.set((hash01(prop, 70 + i) - 0.5) * 0.7, hash01(prop, 80 + i) * Math.PI, (hash01(prop, 90 + i) - 0.5) * 0.7);
      heap.add(piece);
    }
    return heap;
  }

  /** Loose cables hanging from the ceiling. The origin is at the ceiling. */
  static cables(ctx) {
    const { factory, size, prop } = ctx;
    const group = new THREE.Group();
    const count = 3 + Math.floor(hash01(prop, 1) * 4);
    for (let i = 0; i < count; i++) {
      const x = (hash01(prop, 10 + i) - 0.5) * size.w;
      const z = (hash01(prop, 20 + i) - 0.5) * size.d;
      const drop = size.h * (0.35 + 0.65 * hash01(prop, 30 + i));
      const sway = (hash01(prop, 40 + i) - 0.5) * 0.6;
      const mid = v3(x + sway * 0.5, -drop * 0.55, z);
      group.add(stick(factory, 'ch3Cable', v3(x, 0, z), mid, 0.011, 3));
      group.add(stick(factory, 'ch3Cable', mid, v3(x + sway, -drop, z + sway * 0.4), 0.011, 3));
    }
    group.traverse((object) => { object.castShadow = false; });
    return group;
  }

  /** Heap of broken wall and concrete. */
  static rubble(ctx) {
    const { factory, size, prop } = ctx;
    const heap = new THREE.Group();
    const count = 7 + Math.floor(hash01(prop, 1) * 6);
    for (let i = 0; i < count; i++) {
      const scale = 0.18 + 0.32 * hash01(prop, 10 + i);
      const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(scale, 0), factory.material('ch3Debris'));
      const out = hash01(prop, 20 + i);
      const turn = hash01(prop, 30 + i) * Math.PI * 2;
      chunk.position.set(
        Math.cos(turn) * out * size.w * 0.45, scale * 0.5 + (1 - out) * size.h * 0.6, Math.sin(turn) * out * size.d * 0.45
      );
      chunk.rotation.set(hash01(prop, 40 + i) * 3, hash01(prop, 50 + i) * 3, 0);
      chunk.scale.y = 0.7;
      chunk.castShadow = true;
      chunk.receiveShadow = true;
      heap.add(chunk);
    }
    return heap;
  }

  /** Broken glass scattered on the floor: small pale shards that catch the flashlight. */
  static glass(ctx) {
    const { factory, size, prop } = ctx;
    const shards = new THREE.Group();
    const count = 14 + Math.floor(hash01(prop, 1) * 12);
    for (let i = 0; i < count; i++) {
      const shard = part(
        factory, 'ch3Glass', 0.05 + 0.14 * hash01(prop, 10 + i), 0.004, 0.03 + 0.1 * hash01(prop, 20 + i),
        (hash01(prop, 30 + i) - 0.5) * size.w, 0.003, (hash01(prop, 40 + i) - 0.5) * size.d
      );
      shard.rotation.y = hash01(prop, 50 + i) * Math.PI;
      shard.castShadow = false;
      shards.add(shard);
    }
    return shards;
  }

  /** Planks nailed across an opening or a wall, every one at its own angle. Front toward -Z. */
  static boards(ctx) {
    const { factory, size, prop } = ctx;
    const { w, h } = size;
    const group = new THREE.Group();
    const planks = Math.max(3, Math.round(h / 0.45));
    for (let i = 0; i < planks; i++) {
      const plank = part(factory, 'ch3Board', w * (0.9 + 0.2 * hash01(prop, 10 + i)), 0.16, 0.03, 0, 0, 0);
      plank.position.set((hash01(prop, 20 + i) - 0.5) * 0.2, h * ((i + 0.5) / planks) - 0.08, -0.02 - 0.012 * (i % 2));
      plank.rotation.z = (hash01(prop, 30 + i) - 0.5) * 0.35;
      group.add(plank);
    }
    return group;
  }

  /**
   * Furniture piled up to block a way through: a cabinet on its side, a desk thrown on top,
   * chairs and planks. The level binds it to a collider named "block_<exit marker id>";
   * LevelFlow removes that collider and hides this pile when the player clears it, so every
   * mesh here stays out of the static batch.
   */
  static barricade(ctx) {
    const { factory, size, prop } = ctx;
    const { w, h, d } = size;
    const pile = new THREE.Group();
    pile.add(part(factory, 'ch3Cabinet', w * 0.82, h * 0.42, d * 0.8, -w * 0.06, 0, 0));
    const desk = part(factory, 'ch3Desk', w * 0.7, 0.06, d * 1.1, w * 0.08, h * 0.42, 0);
    desk.rotation.z = (10 + 12 * hash01(prop, 1)) * DEG;
    pile.add(desk);
    const leaning = part(factory, 'ch3Desk', 0.06, h * 0.9, d * 0.9, w * 0.4, 0, 0);
    leaning.rotation.z = -24 * DEG;
    pile.add(leaning);
    [-1, 1].forEach((side) => {
      const chair = part(factory, 'ch3Chair', 0.5, 0.5, 0.5, side * w * 0.26, h * 0.5, side * d * 0.12);
      chair.rotation.set(0.5 * side, hash01(prop, 3 + side) * 2, 0.6);
      pile.add(chair);
    });
    for (let i = 0; i < 3; i++) {
      const plank = part(factory, 'ch3Board', w * 1.05, 0.14, 0.03, 0, 0, 0);
      plank.position.set(0, h * (0.3 + 0.25 * i), -d * 0.5 - 0.02);
      plank.rotation.z = (hash01(prop, 10 + i) - 0.5) * 0.5;
      pile.add(plank);
    }
    pile.traverse((object) => { object.userData.dynamic = true; });
    return pile;
  }

  /** A door torn off its frame: it leans in the opening on one hinge. The opening runs along X. */
  static doorBroken(ctx) {
    const { factory, prop } = ctx;
    seedParts(prop);
    const door = new THREE.Group();
    const leaf = part(factory, 'ch3Desk', 0.9, 2.05, 0.045, 0.45, 0, 0);
    const hinge = new THREE.Group();
    hinge.position.set(-0.5, 0, 0);
    hinge.rotation.set(0.1, 0.9 + hash01(prop, 1) * 0.5, 0.16);
    hinge.add(leaf);
    door.add(hinge);
    door.add(onWall(DECAL.drips, 0.7, 1.3, marks(factory).old, 0, 1.3, 0.03));
    const splinter = part(factory, 'ch3Board', 0.08, 0.02, 0.7, 0.4, 0.014, -0.5);
    splinter.rotation.y = 0.8;
    door.add(splinter);
    return door;
  }

  /**
   * A stretch of ceiling that has come down on one side: a tilted panel, loose tiles and the
   * cables that were above it. The origin is at the ceiling.
   */
  static ceilingFallen(ctx) {
    const { factory, size, prop } = ctx;
    const { w, h, d } = size;
    const group = new THREE.Group();
    const panel = part(factory, 'ch3Ceiling', w, 0.05, d, 0, 0, 0);
    panel.position.set(0, -h * 0.5, 0);
    panel.rotation.z = (hash01(prop, 1) < 0.5 ? 1 : -1) * (24 + 20 * hash01(prop, 2)) * DEG;
    group.add(panel);
    for (let i = 0; i < 4; i++) {
      const x = (hash01(prop, 10 + i) - 0.5) * w;
      const z = (hash01(prop, 20 + i) - 0.5) * d;
      const drop = h * (0.4 + 0.6 * hash01(prop, 30 + i));
      group.add(stick(factory, 'ch3Cable', v3(x, 0, z), v3(x + (hash01(prop, 40 + i) - 0.5) * 0.5, -drop, z), 0.012, 3));
    }
    return group;
  }
}
