import * as THREE from 'three';
import { DECAL, decalQuad } from '../Ch3Decals.js';
import { hash01, seedParts, part, tube, marks, signMaterial, onFloor } from './Shared.js';

/** Appliances and wall dressing of the office: copier, vending machine, water cooler, whiteboard, company sign, clock and fire extinguisher. */
export class OfficeFixtures {
  /** Photocopier with its lid up, a tray hanging off and the last job spilled in front of it. Front is -Z. */
  static copier(ctx) {
    const { factory, prop } = ctx;
    seedParts(prop);
    const copier = new THREE.Group();
    copier.add(part(factory, 'ch3Ceramic', 0.7, 0.95, 0.62, 0, 0, 0));
    copier.add(part(factory, 'ch3Plastic', 0.66, 0.02, 0.56, 0, 0.95, 0));
    const lid = part(factory, 'ch3Ceramic', 0.66, 0.03, 0.56, 0, 0, -0.28);
    const hinge = new THREE.Group();
    hinge.position.set(0, 0.97, 0.28);
    hinge.rotation.x = 1.0;
    hinge.add(lid);
    copier.add(hinge);
    const tray = part(factory, 'ch3Ceramic', 0.42, 0.02, 0.3, -0.52, 0.52, 0);
    tray.rotation.z = -0.35;
    copier.add(tray);
    copier.add(part(factory, 'ch3Plastic', 0.3, 0.04, 0.1, 0.15, 0.95, -0.3));
    for (let i = 0; i < 16; i++) {
      const sheet = part(factory, 'ch3Paper', 0.21, 0.003, 0.3, -0.5 + (hash01(prop, 10 + i) - 0.5) * 1.3, 0.014 + i * 0.001, -0.6 - hash01(prop, 30 + i) * 1.1);
      sheet.rotation.y = hash01(prop, 50 + i) * 3;
      sheet.castShadow = false;
      copier.add(sheet);
    }
    return copier;
  }

  /** Vending machine, front (-Z) smashed in, leaning where someone tried to tip it. */
  static vending(ctx) {
    const { factory, prop } = ctx;
    seedParts(prop);
    const machine = new THREE.Group();
    machine.add(part(factory, 'ch3Cabinet', 0.95, 1.85, 0.8, 0, 0, 0));
    machine.add(part(factory, 'ch3Void', 0.62, 1.3, 0.02, -0.12, 0.42, -0.41));
    const crack = decalQuad(DECAL.cracks, 0.62, 1.1, marks(factory).plain);
    crack.rotation.y = Math.PI;
    crack.position.set(-0.12, 1.1, -0.425);
    machine.add(crack);
    machine.add(part(factory, 'ch3Plastic', 0.18, 0.5, 0.02, 0.33, 0.9, -0.41));
    for (let i = 0; i < 5; i++) {
      const can = tube(factory, 'ch3Cabinet', 0.033, 0.12, (hash01(prop, 10 + i) - 0.5) * 1.2, 0.045, -0.7 - hash01(prop, 20 + i) * 0.8, 7);
      can.rotation.set(0, hash01(prop, 30 + i) * 6, Math.PI / 2);
      machine.add(can);
    }
    machine.rotation.z = 0.07;
    return machine;
  }

  /** Water cooler; the bottle has rolled away and what was in it dried into the floor. */
  static waterCooler(ctx) {
    const { factory, prop } = ctx;
    seedParts(prop);
    const cooler = new THREE.Group();
    cooler.add(part(factory, 'ch3Ceramic', 0.34, 1.0, 0.34, 0, 0, 0));
    cooler.add(part(factory, 'ch3Plastic', 0.2, 0.08, 0.04, 0, 0.7, -0.19));
    const bottle = tube(factory, 'ch3Glass', 0.13, 0.42, 0.5 + 0.4 * hash01(prop, 1), 0.13, -0.5, 9);
    bottle.rotation.set(0, hash01(prop, 2) * 3, Math.PI / 2);
    cooler.add(bottle);
    cooler.add(onFloor(DECAL.water, 1.9, 1.9, marks(factory).plain, 0.3, -0.5, hash01(prop, 3) * 6, 0.016));
    return cooler;
  }

  /** Whiteboard on a wall (seen from -Z), hanging crooked: the last meeting half wiped off, a tally of days, one line in a hurry. */
  static whiteboard(ctx) {
    const { factory, prop } = ctx;
    seedParts(prop);
    const board = new THREE.Group();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), signMaterial(factory));
    const uv = face.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.5);
    face.rotation.y = Math.PI;
    face.position.set(0, 0, -0.03);
    face.receiveShadow = true;
    board.add(face);
    board.add(part(factory, 'ch3Cabinet', 1.96, 0.04, 0.04, 0, 0.475, -0.02));
    board.add(part(factory, 'ch3Cabinet', 1.96, 0.06, 0.08, 0, -0.53, -0.04));
    board.rotation.z = (hash01(prop, 1) - 0.5) * 0.16;
    const hung = new THREE.Group();
    hung.add(board);
    return hung;
  }

  /** The company's name on the lobby wall (seen from -Z), one letter knocked loose. */
  static logoWall(ctx) {
    const { factory } = ctx;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7), signMaterial(factory));
    const uv = sign.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 0.5 + uv.getY(i) * 0.5);
    sign.rotation.y = Math.PI;
    sign.position.z = -0.03;
    sign.receiveShadow = true;
    const wall = new THREE.Group();
    wall.add(sign);
    return wall;
  }

  /** Wall clock (seen from -Z), stopped. */
  static clock(ctx) {
    const { factory } = ctx;
    const clock = new THREE.Group();
    const face = tube(factory, 'ch3Ceramic', 0.17, 0.03, 0, 0, 0, 14);
    face.rotation.x = Math.PI / 2;
    face.position.z = -0.03;
    clock.add(face);
    const hour = part(factory, 'ch3Plastic', 0.014, 0.09, 0.006, 0, 0, -0.04);
    hour.rotation.z = -1.9;
    const minute = part(factory, 'ch3Plastic', 0.01, 0.14, 0.006, 0, 0, -0.045);
    minute.rotation.z = 1.3;
    clock.add(hour, minute);
    return clock;
  }

  /** Fire extinguisher: on its bracket or, more often, on the floor where it was dropped. */
  static extinguisher(ctx) {
    const { factory, prop } = ctx;
    const body = new THREE.Group();
    body.add(tube(factory, 'ch3Blood', 0.07, 0.42, 0, 0, 0, 9));
    body.add(tube(factory, 'ch3Plastic', 0.025, 0.1, 0, 0.42, 0, 6));
    const group = new THREE.Group();
    if (hash01(prop, 1) < 0.6) {
      body.rotation.set(0, hash01(prop, 2) * 6, Math.PI / 2);
      body.position.set(0.2, 0.08, -0.4);
    } else {
      body.position.set(0, 0.5, -0.09);
    }
    group.add(body);
    return group;
  }
}
