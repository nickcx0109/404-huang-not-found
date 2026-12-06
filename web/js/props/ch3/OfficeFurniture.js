import * as THREE from 'three';
import { DECAL, decalQuad } from '../Ch3Decals.js';
import { hash01, glowing, seedParts, part, tube, marks, lightOn, onFloor, stick, DEG, v3 } from './Shared.js';

/** The pieces of an office chair standing on the origin. */
function chairBody(factory, w, h, d) {
  const chair = new THREE.Group();
  chair.add(part(factory, 'ch3Chair', w, 0.08, d, 0, h * 0.45, 0));
  const back = part(factory, 'ch3Chair', w * 0.92, h * 0.48, 0.06, 0, h * 0.54, d / 2 - 0.03);
  back.rotation.x = 0.1;
  chair.add(back);
  chair.add(part(factory, 'ch3Plastic', 0.06, h * 0.4, 0.06, 0, 0.05, 0));
  [0, 1].forEach((i) => {
    const foot = part(factory, 'ch3Plastic', w * 1.05, 0.035, 0.06, 0, 0.02, 0);
    foot.rotation.y = (i * Math.PI) / 2 + 0.4;
    chair.add(foot);
  });
  [-1, 1].forEach((side) => chair.add(part(factory, 'ch3Plastic', 0.05, 0.03, d * 0.6, side * (w / 2 + 0.01), h * 0.66, 0)));
  return chair;
}

/** A flat monitor on its foot, screen toward -Z. */
function monitorBody(factory, lit, cracked) {
  const monitor = new THREE.Group();
  monitor.add(part(factory, 'ch3Plastic', 0.52, 0.32, 0.035, 0, 0.13, 0));
  monitor.add(part(factory, 'ch3Plastic', 0.05, 0.13, 0.05, 0, 0, 0.03));
  monitor.add(part(factory, 'ch3Plastic', 0.22, 0.012, 0.16, 0, 0, 0.03));
  if (lit) {
    const screen = glowing(new THREE.BoxGeometry(0.47, 0.27, 0.008), factory.emitters.screenMaterial());
    screen.position.set(0, 0.29, -0.02);
    monitor.add(screen);
  }
  if (cracked) {
    const crack = decalQuad(DECAL.cracks, 0.47, 0.27, marks(factory).plain);
    crack.rotation.y = Math.PI;
    crack.position.set(0, 0.29, -0.027);
    monitor.add(crack);
  }
  return monitor;
}

/** Desks, chairs, partitions, cabinets and sofas of the office floors, plus the overturned and broken versions of them. */
export class OfficeFurniture {
  /**
   * A work place: desk with a drawer unit and the computer under it, and on top whatever its owner
   * left when they ran: monitor, keyboard, mouse, phone and two or three things of their own.
   * What is there, what has fallen and where it lies comes from the desk's position, so it is the
   * same on every load and different on every desk. The sitter's side is -Z.
   */
  static desk(ctx) {
    const { factory, size, prop } = ctx;
    seedParts(prop);
    const { w, h, d } = size;
    const r = (salt) => hash01(prop, salt);
    const desk = new THREE.Group();
    desk.add(part(factory, 'ch3Desk', w, 0.05, d, 0, h - 0.05, 0));
    [-1, 1].forEach((side) => desk.add(part(factory, 'ch3Desk', 0.04, h - 0.05, d * 0.94, side * (w / 2 - 0.03), 0, 0)));
    desk.add(part(factory, 'ch3Desk', w * 0.96, h * 0.45, 0.03, 0, h * 0.4, d / 2 - 0.05));

    const side = r(5) < 0.5 ? -1 : 1;
    desk.add(part(factory, 'ch3Cabinet', 0.4, h * 0.6, d * 0.8, side * (w / 2 - 0.27), 0.02, 0.02));
    if (r(6) < 0.6) { // a drawer left pulled out
      const drawer = part(factory, 'ch3Cabinet', 0.36, 0.13, d * 0.7, side * (w / 2 - 0.27), h * 0.34, -(0.1 + 0.3 * r(7)));
      drawer.rotation.y = (r(8) - 0.5) * 0.14;
      desk.add(drawer);
    }
    const tower = part(factory, 'ch3Plastic', 0.18, 0.42, 0.44, -side * (w / 2 - 0.22), 0, 0.05);
    if (r(9) < 0.25) { // kicked over and out from under the desk
      tower.rotation.set(0, r(12) * 3, Math.PI / 2 + (r(10) - 0.5) * 0.3);
      tower.position.set(-side * (w / 2 - 0.3), 0.09, -d / 2 - 0.3 * r(11));
    }
    desk.add(tower);

    const fate = r(1);
    const lit = r(3) < 0.22;
    const cracked = r(13) < 0.4;
    if (fate < 0.52) {
      const monitor = monitorBody(factory, lit, cracked);
      monitor.position.set((r(4) - 0.5) * w * 0.35, h, d * 0.18);
      monitor.rotation.y = (r(2) - 0.5) * 50 * DEG;
      desk.add(monitor);
      // the screen's glow on the desk top in front of it
      if (lit) desk.add(onFloor(DECAL.glow, 1.3, 1.0, lightOn(factory, 'ch3Tube', 0.12), monitor.position.x, -0.05, 0, h + 0.004));
    } else if (fate < 0.66) { // pushed over, face down on the desk
      const monitor = monitorBody(factory, false, cracked);
      monitor.rotation.set(-Math.PI / 2 + 0.06, (r(2) - 0.5) * 1.2, 0);
      monitor.position.set((r(4) - 0.5) * w * 0.3, h + 0.04, d * 0.22);
      desk.add(monitor);
    } else if (fate < 0.77) { // on the floor in front of the desk
      const monitor = monitorBody(factory, false, true);
      monitor.rotation.set(-Math.PI / 2 + (r(14) - 0.5) * 0.3, r(2) * 6, (r(15) - 0.5) * 0.5);
      monitor.position.set((r(4) - 0.5) * w * 0.6, 0.04, -d / 2 - 0.35 - 0.5 * r(16));
      desk.add(monitor);
    }

    const put = (mesh, x, z, turn) => {
      mesh.position.x = x;
      mesh.position.z = z;
      mesh.position.y += h;
      mesh.rotation.y = turn;
      desk.add(mesh);
      return mesh;
    };
    if (r(20) < 0.85) {
      const keyboard = put(part(factory, 'ch3Plastic', 0.44, 0.02, 0.14, 0, 0, 0), (r(21) - 0.5) * w * 0.3, -d * 0.22, (r(22) - 0.5) * 0.7);
      if (r(23) < 0.18) { // half off the edge, hanging by its cable
        keyboard.rotation.x = -1.1;
        keyboard.position.set(keyboard.position.x, h - 0.09, -d / 2 - 0.03);
      }
    }
    if (r(24) < 0.8) put(part(factory, 'ch3Plastic', 0.06, 0.03, 0.1, 0, 0, 0), side * w * 0.3, -d * 0.2 + (r(25) - 0.5) * 0.2, r(26) * 3);
    if (r(27) < 0.7) {
      const px = -side * w * 0.34;
      put(part(factory, 'ch3Plastic', 0.16, 0.05, 0.2, 0, 0, 0), px, d * 0.05, (r(28) - 0.5) * 0.8);
      const handset = part(factory, 'ch3Plastic', 0.05, 0.04, 0.2, 0, 0.05, 0);
      if (r(29) < 0.5) put(handset, px - 0.05, d * 0.05, (r(28) - 0.5) * 0.8);
      else { handset.position.y = 0; put(handset, px + 0.16, -d * 0.1 - 0.1 * r(17), r(18) * 3); } // off the hook
    }
    // things of their own: usually two or three of these five
    if (r(30) < 0.6) {
      const mug = tube(factory, 'ch3Ceramic', 0.04, 0.09, 0, 0, 0);
      put(mug, (r(35) - 0.5) * w * 0.7, (r(36) - 0.3) * d * 0.5, 0);
      if (r(37) < 0.3) { mug.rotation.z = Math.PI / 2; mug.position.y = h + 0.04; }
    }
    if (r(31) < 0.55) {
      const fx = (r(38) - 0.5) * w * 0.6;
      const sheets = 2 + Math.floor(r(39) * 3);
      for (let i = 0; i < sheets; i++) {
        put(part(factory, i % 2 ? 'ch3Paper' : 'ch3Cabinet', 0.24, 0.016, 0.32, 0, i * 0.016, 0), fx + (r(60 + i) - 0.5) * 0.06, d * 0.22, (r(63 + i) - 0.5) * 0.6);
      }
    }
    if (r(32) < 0.45) { // a pot plant, long dead
      const plant = new THREE.Group();
      plant.add(tube(factory, 'ch3Ceramic', 0.07, 0.12, 0, 0, 0));
      for (let i = 0; i < 5; i++) {
        plant.add(stick(factory, 'ch3Soil', v3(0, 0.1, 0), v3((r(70 + i) - 0.5) * 0.3, 0.2 + 0.25 * r(75 + i), (r(80 + i) - 0.5) * 0.3), 0.005, 3));
      }
      put(plant, w * 0.38 * (r(41) < 0.5 ? -1 : 1), d * 0.25, 0);
      if (r(42) < 0.4) { // knocked over, soil spilled
        plant.rotation.z = Math.PI / 2 - 0.1;
        plant.position.y = h + 0.07;
        const soil = tube(factory, 'ch3Soil', 0.14, 0.006, 0, 0, 0, 9);
        soil.scale.z = 0.6;
        put(soil, plant.position.x - 0.16, plant.position.z + 0.03, r(43) * 3);
      }
    }
    if (r(33) < 0.45) {
      const frame = part(factory, 'ch3Plastic', 0.13, 0.18, 0.015, 0, 0, 0);
      put(frame, (r(44) - 0.5) * w * 0.7, d * 0.3, (r(45) - 0.5) * 0.8);
      if (r(46) < 0.45) { frame.rotation.x = Math.PI / 2; frame.position.y = h + 0.012; } else frame.rotation.x = 0.25;
    }
    // months of dust over everything; on a few desks somebody bled over the keyboard
    desk.add(onFloor(DECAL.grime, w * 0.95, d * 0.9, marks(factory).plain, 0, 0, r(111) * 6, h + 0.003));
    if (r(110) < 0.16) {
      desk.add(onFloor(r(112) < 0.5 ? DECAL.splatterA : DECAL.splatterB, 1.0, 1.0, marks(factory).old, (r(113) - 0.5) * w * 0.3, -d * 0.15, r(114) * 6, h + 0.026));
    }
    const loose = 2 + Math.floor(r(34) * 5);
    for (let i = 0; i < loose; i++) {
      const sheet = put(part(factory, 'ch3Paper', 0.21, 0.003, 0.3, 0, 0.002 + i * 0.001, 0), (r(90 + i) - 0.5) * w * 0.8, (r(96 + i) - 0.5) * d * 0.7, r(102 + i) * 3);
      sheet.castShadow = false;
    }
    if (r(40) < 0.1) { // somebody put a chair upside down on it and never took it off again
      const chair = chairBody(factory, 0.5, 0.95, 0.5);
      chair.rotation.set(Math.PI, r(47) * 6, (r(48) - 0.5) * 0.2);
      chair.position.set((r(49) - 0.5) * w * 0.3, h + 0.51, 0);
      desk.add(chair);
    }
    // shoved a little out of line, like everything else here
    desk.rotation.y = (r(55) - 0.5) * 0.2;
    desk.position.set((r(56) - 0.5) * 0.12, 0, (r(57) - 0.5) * 0.12);
    const shoved = new THREE.Group();
    shoved.add(desk);
    return shoved;
  }

  /**
   * Office chair. A little over half still stand, turned and pushed away from where they belong;
   * the rest lie on their side, on their back, or with the legs in the air, each at its own angle.
   */
  static chair(ctx) {
    const { factory, size, prop } = ctx;
    seedParts(prop);
    const { w, h, d } = size;
    const r = (salt) => hash01(prop, salt);
    const lean = (salt) => (r(salt) - 0.5) * 0.4;
    const chair = chairBody(factory, w, h, d);
    const fate = r(1);
    const spin = r(2) * Math.PI * 2;
    if (fate < 0.58) {
      chair.rotation.y = spin;
      chair.position.set(lean(3) * 0.8, 0, lean(4) * 0.8);
      if (r(5) < 0.3) { // a coat still over the back
        const coat = part(factory, 'ch3Cloth', w * 0.98, h * 0.42, 0.11, 0, h * 0.58, d / 2 - 0.02);
        coat.rotation.set(0.1, 0, lean(6) * 0.3);
        chair.add(coat);
      } else if (r(13) < 0.18) { // somebody was sitting here when it happened
        const stain = decalQuad(DECAL.wipe, w * 0.85, h * 0.42, marks(factory).old);
        stain.rotation.set(0.1, Math.PI, 0);
        stain.position.set(0, h * 0.78, d / 2 - 0.075);
        chair.add(stain);
      }
    } else if (fate < 0.8) {
      chair.rotation.set(lean(6), spin, (r(7) < 0.5 ? 1 : -1) * (Math.PI / 2 + lean(8) * 0.4));
      chair.position.y = w / 2;
    } else if (fate < 0.9) {
      chair.rotation.set(Math.PI / 2 + lean(9) * 0.5, spin, lean(10));
      chair.position.y = d / 2;
    } else {
      chair.rotation.set(Math.PI + lean(11) * 0.5, spin, lean(12) * 0.5);
      chair.position.y = h;
    }
    const group = new THREE.Group();
    group.add(chair);
    return group;
  }

  /** Cubicle partition: a thin upholstered panel on a kick plate. */
  static partition(ctx) {
    const { factory, size, prop } = ctx;
    seedParts(prop);
    const { w, h, d } = size;
    const panel = new THREE.Group();
    panel.add(part(factory, 'ch3Partition', w, h - 0.1, d, 0, 0.1, 0));
    panel.add(part(factory, 'ch3Chair', w, 0.1, d * 0.9, 0, 0, 0));
    // leaning and turned a few degrees: nobody has straightened these since
    panel.rotation.set(0, (hash01(prop, 61) - 0.5) * 0.12, (hash01(prop, 62) - 0.5) * 0.07);
    const shoved = new THREE.Group();
    shoved.add(panel);
    return shoved;
  }

  /** Filing cabinet with drawer gaps; the odd drawer hangs open. */
  static cabinet(ctx) {
    const { factory, size, prop } = ctx;
    const { w, h, d } = size;
    const cabinet = new THREE.Group();
    cabinet.add(factory.box(size, 'ch3Cabinet'));
    const drawers = Math.max(2, Math.round(h / 0.45));
    for (let i = 0; i < drawers; i++) {
      const y = (h * i) / drawers;
      cabinet.add(part(factory, 'ch3Chair', w * 0.94, 0.02, 0.02, 0, y + 0.01, -d / 2 - 0.01));
      if (hash01(prop, 10 + i) < 0.4) { // pulled out and left hanging, each one a different way
        const pull = 0.25 + 0.5 * hash01(prop, 20 + i);
        const drawer = part(factory, 'ch3Cabinet', w * 0.9, (h / drawers) * 0.8, d * 0.5, 0, y + 0.04, -d / 2 - d * pull * 0.5);
        drawer.rotation.set((hash01(prop, 30 + i) - 0.3) * 0.25, (hash01(prop, 40 + i) - 0.5) * 0.2, 0);
        cabinet.add(drawer);
      }
    }
    // what was in them, thrown out in front
    const files = 4 + Math.floor(hash01(prop, 2) * 6);
    for (let i = 0; i < files; i++) {
      const file = part(factory, i % 3 ? 'ch3Paper' : 'ch3Cabinet', 0.24, 0.012, 0.32,
        (hash01(prop, 50 + i) - 0.5) * w * 1.6, 0.014 + i * 0.004, -d / 2 - 0.25 - hash01(prop, 60 + i) * 0.8);
      file.rotation.y = hash01(prop, 70 + i) * 3;
      file.castShadow = false;
      cabinet.add(file);
    }
    cabinet.rotation.y = (hash01(prop, 3) - 0.5) * 0.14;
    if (hash01(prop, 4) < 0.3) { // tipped over until something stopped it
      const tip = (hash01(prop, 5) < 0.5 ? 1 : -1) * (0.22 + 0.2 * hash01(prop, 6));
      cabinet.rotation.z = tip;
      cabinet.position.y = Math.abs(Math.sin(tip)) * w * 0.5;
    }
    const shoved = new THREE.Group();
    shoved.add(cabinet);
    return shoved;
  }

  /** Lobby sofa, cushions pulled off and slit. The seat faces -Z. */
  static sofa(ctx) {
    const { factory, prop } = ctx;
    seedParts(prop);
    const sofa = new THREE.Group();
    sofa.add(part(factory, 'ch3Chair', 1.9, 0.38, 0.85, 0, 0, 0));
    sofa.add(part(factory, 'ch3Chair', 1.9, 0.45, 0.22, 0, 0.38, 0.32));
    [-1, 1].forEach((side) => sofa.add(part(factory, 'ch3Chair', 0.2, 0.58, 0.85, side * 0.95, 0, 0)));
    const cushion = part(factory, 'ch3Partition', 0.62, 0.14, 0.6, 0.45, 0.38, -0.2);
    cushion.rotation.set(0.25, 0.5, 0.1);
    sofa.add(cushion);
    const dropped = part(factory, 'ch3Partition', 0.62, 0.14, 0.6, -0.7, 0, -0.95);
    dropped.rotation.set(0, hash01(prop, 1) * 3, 0.12);
    sofa.add(dropped);
    return sofa;
  }

  /** A desk thrown onto its side. */
  static deskFlipped(ctx) {
    const { prop, size } = ctx;
    const desk = OfficeFurniture.desk(ctx);
    desk.rotation.z = (hash01(prop, 7) < 0.5 ? 1 : -1) * (80 + 16 * hash01(prop, 8)) * DEG;
    desk.position.y = size.w * 0.5;
    const group = new THREE.Group();
    group.add(desk);
    return group;
  }

  /** A cubicle partition knocked half over, with a broken-off piece on the floor. */
  static partitionBroken(ctx) {
    const { factory, size, prop } = ctx;
    const { w, h, d } = size;
    const group = new THREE.Group();
    const standing = part(factory, 'ch3Partition', w * 0.55, h, d, -w * 0.22, 0, 0);
    standing.rotation.x = (hash01(prop, 1) - 0.5) * 50 * DEG;
    group.add(standing);
    const fallen = part(factory, 'ch3Partition', w * 0.45, d, h * 0.8, w * 0.3, 0, (hash01(prop, 2) - 0.5) * 1.2);
    fallen.rotation.y = (hash01(prop, 3) - 0.5) * 1.2;
    group.add(fallen);
    return group;
  }
}
