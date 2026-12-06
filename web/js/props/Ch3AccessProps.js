import * as THREE from 'three';
import { PropSet } from './PropSet.js';
import { Palette } from '../Palette.js';

// Ch3AccessProps: the two things chapter 3's second floor turns on — the key card lying on a desk
// and the door of the lift to the roof. Same contract as the other prop sets: each builder gets
// { prop, size, factory } and returns an Object3D around the origin — metres, +Y up, front toward
// -Z, origin at bottom centre. Colours come from the palette (art/style/chapters/ch3.json).
//
// Both are built in their resting state (card on the desk, door shut, lamps red), which is what a
// level shows without gameplay. The parts that gameplay changes are listed in `userData.access`,
// so AccessPropViews can move them without knowing how the prop is put together:
//   door: { leaves: [{ object, shutX, openX, openScale }], locked: [objects], open: [objects] }

/** How much of its width a door leaf keeps when it has slid aside. */
const LEAF_OPEN_SCALE = 0.14;

/** A glowing colour of the palette; a palette block without it falls back to its accent colour. */
function glowColor(factory, key) {
  const spec = factory.greybox[key];
  const source = spec && typeof spec.color === 'string' ? spec : factory.emitters.accent;
  return Palette.color(source.color).multiplyScalar(source.intensity);
}

const glowMaterials = new WeakMap();

/** Self-lit material, one per colour key and PropFactory. */
function glow(factory, key) {
  let cache = glowMaterials.get(factory);
  if (!cache) {
    cache = new Map();
    glowMaterials.set(factory, cache);
  }
  let material = cache.get(key);
  if (!material) {
    material = new THREE.MeshBasicMaterial({ color: glowColor(factory, key) });
    material.name = 'glow:' + key;
    cache.set(key, material);
  }
  return material;
}

const solid = (factory, key, w, h, d, x, y, z) => factory.part(factory.material(key), w, h, d, x, y, z);
const lit = (factory, key, w, h, d, x, y, z) => factory.part(glow(factory, key), w, h, d, x, y, z);

/** Gameplay moves or hides these parts, so they stay out of the static batch. */
function keepLoose(object) {
  object.traverse((child) => { child.userData.dynamic = true; });
  return object;
}

export class Ch3AccessProps extends PropSet {
  static id = 'ch3_access';

  static builders = {
    ch3_keycard: Ch3AccessProps.keycard,
    ch3_elevator_door: Ch3AccessProps.elevatorDoor,
  };

  /**
   * A staff pass left on a desk: a pale card in a clear holder, a dark photo square, a contact
   * chip, a stripe in the access colour that glows enough to be found in the dark, and the lanyard
   * it hung from, dropped in a loose loop beside it. `size` is the patch of desk it covers.
   */
  static keycard(ctx) {
    const { factory, size } = ctx;
    const { w, d } = size;
    const card = new THREE.Group();
    const cw = Math.min(w * 0.42, 0.13);
    const cd = cw * 0.63;
    const cx = -w / 2 + cw / 2;

    card.add(solid(factory, 'ch3CardHolder', cw + 0.012, 0.004, cd + 0.012, cx, 0, 0));
    card.add(solid(factory, 'ch3Card', cw, 0.005, cd, cx, 0.004, 0));
    card.add(lit(factory, 'ch3Access', cw, 0.002, cd * 0.24, cx, 0.009, -cd * 0.38));
    card.add(solid(factory, 'ch3CardPhoto', cw * 0.3, 0.002, cd * 0.46, cx - cw * 0.3, 0.009, cd * 0.12));
    card.add(lit(factory, 'ch3Access', cw * 0.13, 0.002, cd * 0.16, cx + cw * 0.3, 0.009, cd * 0.2));
    // Two printed lines where the name and the department were.
    [0.02, 0.2].forEach((at) => card.add(solid(factory, 'ch3CardPhoto', cw * 0.34, 0.002, cd * 0.07, cx + cw * 0.04, 0.009, cd * at)));

    // Clip, then the lanyard: short straight pieces laid end to end in a loop that closes on the clip.
    card.add(solid(factory, 'ch3CardPhoto', 0.018, 0.008, 0.022, cx + cw / 2 + 0.012, 0, 0));
    const from = { x: cx + cw / 2 + 0.02, z: 0 };
    const reach = w - cw - 0.03;
    const pieces = 9;
    let last = from;
    for (let i = 1; i <= pieces; i++) {
      const turn = (i / pieces) * Math.PI * 2;
      const next = i === pieces ? from : {
        x: from.x + reach * (0.5 * (1 - Math.cos(turn)) + 0.07 * Math.sin(turn * 3)),
        z: d * (0.4 * Math.sin(turn) * (1 - 0.3 * Math.sin(turn * 0.5)) + 0.09 * Math.sin(turn * 2)),
      };
      const length = Math.hypot(next.x - last.x, next.z - last.z);
      const strap = solid(factory, 'ch3Lanyard', length + 0.004, 0.003, 0.012, (last.x + next.x) / 2, 0, (last.z + next.z) / 2);
      strap.rotation.y = -Math.atan2(next.z - last.z, next.x - last.x);
      card.add(strap);
      last = next;
    }
    card.traverse((child) => { child.castShadow = false; });
    return keepLoose(card);
  }

  /**
   * The door of the passenger lift, standing against a wall (its back is the wall's face): steel
   * frame, two leaves that meet in the middle, a floor display on the lintel, a card reader beside
   * it, and a worn hazard strip on the sill. Shut and locked it shows red at the display and the
   * reader. The other state is built too and left hidden: the same lamps in the access colour and
   * the lit inside of the car behind the leaves.
   */
  static elevatorDoor(ctx) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const door = new THREE.Group();
    const post = 0.13;
    const lintel = Math.min(0.34, h * 0.14);
    const front = -d / 2;
    const openW = w - post * 2 - 0.34; // the reader's wall plate takes the right-hand end
    const left = -w / 2 + post;
    const mid = left + openW / 2;
    const openH = h - lintel;

    // Frame: two posts and the lintel, standing proud of the leaves.
    door.add(solid(factory, 'ch3Lift', post, h, d, left - post / 2, 0, 0));
    door.add(solid(factory, 'ch3Lift', post, h, d, left + openW + post / 2, 0, 0));
    door.add(solid(factory, 'ch3Lift', openW + post * 2, lintel, d, mid, openH, 0));
    door.add(solid(factory, 'ch3LiftDark', openW + post * 2 + 0.04, 0.03, d + 0.03, mid, h - 0.03, -0.015));
    // The shaft behind the leaves, and the sill.
    door.add(solid(factory, 'ch3LiftDark', openW, openH, 0.02, mid, 0, d / 2 - 0.01));
    door.add(solid(factory, 'ch3LiftDark', openW, 0.012, d * 0.6, mid, 0, -d * 0.1));
    door.add(solid(factory, 'ch3Hazard', openW + post * 2, 0.014, 0.16, mid, 0, front - 0.08));

    // Leaves: brushed steel, a dark kick plate, and a dark rubber edge where they meet.
    const leafW = openW / 2;
    const leaves = [-1, 1].map((side) => {
      const leaf = new THREE.Group();
      leaf.add(solid(factory, 'ch3LiftLeaf', leafW - 0.004, openH - 0.01, 0.035, 0, 0, 0));
      leaf.add(solid(factory, 'ch3LiftDark', leafW - 0.004, 0.22, 0.04, 0, 0, 0));
      leaf.add(solid(factory, 'ch3LiftDark', 0.014, openH - 0.01, 0.042, -side * (leafW / 2 - 0.009), 0, 0));
      // A long dent's worth of scuffing: two slim dark rails at hand and trolley height.
      [0.92, 1.05].forEach((y) => leaf.add(solid(factory, 'ch3Lift', leafW - 0.06, 0.018, 0.04, 0, y, -0.002)));
      const shutX = mid + side * leafW / 2;
      leaf.position.set(shutX, 0, front + d * 0.42);
      door.add(keepLoose(leaf));
      const openX = mid + side * (openW / 2 - (leafW * LEAF_OPEN_SCALE) / 2);
      return { object: leaf, shutX, openX, openScale: LEAF_OPEN_SCALE };
    });

    // Floor display on the lintel: a dark window with one bar lit.
    const displayY = openH + lintel * 0.3;
    door.add(solid(factory, 'ch3LiftDark', 0.46, lintel * 0.42, 0.02, mid, displayY, front - 0.01));
    // Card reader on a plate to the right of the frame: status lamp, slot, call button.
    const readerX = left + openW + post + 0.17;
    door.add(solid(factory, 'ch3Lift', 0.34, h, d * 0.3, readerX, 0, d / 2 - d * 0.15));
    door.add(solid(factory, 'ch3LiftDark', 0.17, 0.36, 0.035, readerX, 1.02, d / 2 - d * 0.3 - 0.035));
    const readerFront = d / 2 - d * 0.3 - 0.045;
    door.add(solid(factory, 'ch3CardPhoto', 0.1, 0.012, 0.02, readerX, 1.17, readerFront - 0.01));
    door.add(solid(factory, 'ch3LiftLeaf', 0.05, 0.05, 0.02, readerX, 1.06, readerFront - 0.01));

    const lamps = (key) => {
      const set = [
        lit(factory, key, 0.3, lintel * 0.16, 0.012, mid, displayY + lintel * 0.13, front - 0.024),
        lit(factory, key, 0.1, 0.03, 0.012, readerX, 1.3, readerFront - 0.01),
        lit(factory, key, 0.022, 0.022, 0.012, readerX, 1.215, readerFront - 0.01),
      ];
      set.forEach((lamp) => door.add(keepLoose(lamp)));
      return set;
    };
    const locked = lamps('ch3Locked');
    const open = lamps('ch3Access');

    // Inside the car, seen once the leaves part: a pale back wall, a handrail, a light in the roof.
    const car = new THREE.Group();
    car.add(lit(factory, 'ch3LiftCar', openW - 0.02, openH - 0.02, 0.012, mid, 0.01, d / 2 - 0.03));
    [-1, 1].forEach((side) => car.add(solid(factory, 'ch3LiftDark', 0.012, openH - 0.14, 0.016, mid + side * openW * 0.17, 0.1, d / 2 - 0.045)));
    car.add(solid(factory, 'ch3LiftDark', openW - 0.16, 0.035, 0.03, mid, 0.95, d / 2 - 0.06));
    car.add(solid(factory, 'ch3LiftDark', openW - 0.02, 0.1, 0.03, mid, 0.01, d / 2 - 0.06));
    car.add(lit(factory, 'ch3LiftLamp', openW * 0.6, 0.03, d * 0.4, mid, openH - 0.05, d * 0.05));
    door.add(keepLoose(car));
    open.push(car);

    open.forEach((object) => { object.visible = false; });
    door.userData.access = { leaves, locked, open };
    return door;
  }
}
