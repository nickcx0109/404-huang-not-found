import * as THREE from 'three';
import { warmLight, warmMaterial, warmSpec } from './Lighting.js';
import { glowing, hash01, part, stick } from './Shared.js';

export class CampProps {
  /** Small ridge tent with its entrance toward the front (-Z); one side has sagged. */
  static tent(ctx) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const tent = new THREE.Group();
    const slope = Math.hypot(w / 2, h);
    const lean = Math.atan2(w / 2, h);
    [-1, 1].forEach((side) => {
      const sheet = part(factory, 'ch1Tent', 0.04, slope, d, 0, 0, 0);
      sheet.position.set(side * w * 0.5, 0, 0);
      sheet.rotation.z = side * lean * (side > 0 ? 1.08 : 1);
      tent.add(sheet);
    });
    tent.add(stick(factory, 'ch1Pole', new THREE.Vector3(0, 0, -d / 2), new THREE.Vector3(0, h, -d / 2), 0.025));
    tent.add(stick(factory, 'ch1Pole', new THREE.Vector3(0, 0, d / 2), new THREE.Vector3(0, h * 0.9, d / 2), 0.025));
    tent.add(part(factory, 'ch1CabinDark', w * 0.7, 0.03, d * 0.9, 0, 0.01, 0));
    return tent;
  }

  /**
   * Camp fire: a ring of stones, charred logs and a flame that wavers. Warm light 1 of 3.
   * The flame and its light share one flicker so the ground brightens with the fire.
   */
  static campfire(ctx) {
    const { factory, size } = ctx;
    const spec = warmSpec(factory, 'ch1Fire');
    const radius = Math.min(size.w, size.d) / 2;
    const fire = new THREE.Group();

    for (let i = 0; i < 8; i++) {
      const turn = (i / 8) * Math.PI * 2;
      const stone = part(factory, 'ch1Rock', 0.24, 0.16, 0.2, Math.cos(turn) * radius, 0, Math.sin(turn) * radius);
      stone.rotation.y = -turn;
      fire.add(stone);
    }
    for (let i = 0; i < 4; i++) {
      const turn = (i / 4) * Math.PI * 2 + 0.4;
      fire.add(stick(
        factory, 'ch1Ember',
        new THREE.Vector3(Math.cos(turn) * radius * 0.85, 0.05, Math.sin(turn) * radius * 0.85),
        new THREE.Vector3(-Math.cos(turn) * radius * 0.2, 0.32, -Math.sin(turn) * radius * 0.2),
        0.05
      ));
    }

    const f = spec.flicker || { base: 1, slow: 0, fast: 0 };
    const level = (time) => f.base + f.slow * Math.sin(time * 9.7) + f.fast * Math.sin(time * 23.3 + 1.7);
    const flame = warmMaterial(factory, 'ch1Fire', level);
    [[0, 0.55, 0.2], [0.1, 0.4, 0.13], [-0.09, 0.34, 0.11]].forEach(([x, height, width]) => {
      const geometry = new THREE.ConeGeometry(width, height, 5);
      geometry.translate(0, height / 2, 0);
      const tongue = glowing(geometry, flame);
      tongue.position.set(x, 0.1, x * 0.6);
      fire.add(tongue);
    });
    const embers = glowing(new THREE.CylinderGeometry(radius * 0.55, radius * 0.6, 0.06, 8), flame);
    embers.position.y = 0.05;
    fire.add(embers);

    const light = warmLight(factory, 'ch1Fire', level);
    if (light) {
      light.position.set(0, spec.light.height || 0.7, 0);
      fire.add(light);
    }
    return fire;
  }

  /**
   * Roadside cabin with the power still on in one room: the window and the gap under the
   * door glow orange and light the ground in front. Front (door and window) toward -Z.
   * Warm light 2 of 3.
   */
  static cabin(ctx) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const wall = h * 0.68;
    const cabin = new THREE.Group();
    cabin.add(part(factory, 'ch1Cabin', w, wall, d, 0, 0, 0));

    // Pitched roof: two slabs meeting at the ridge, overhanging the walls.
    const rise = h - wall;
    const half = w / 2 + 0.35;
    const slope = Math.hypot(half, rise);
    const pitch = Math.atan2(rise, half);
    [-1, 1].forEach((side) => {
      const slab = part(factory, 'ch1CabinRoof', slope, 0.12, d + 0.7, 0, 0, 0);
      slab.position.set(side * half * 0.5, wall + rise * 0.5 - 0.06, 0);
      slab.rotation.z = -side * pitch;
      cabin.add(slab);
    });
    cabin.add(part(factory, 'ch1Cabin', w * 0.96, rise * 0.55, d * 0.98, 0, wall, 0));

    const front = -d / 2 - 0.02;
    cabin.add(part(factory, 'ch1CabinDark', 0.95, wall * 0.78, 0.06, -w * 0.22, 0, front));
    cabin.add(part(factory, 'ch1CabinRoof', w * 0.5, 0.1, 1.1, -w * 0.2, 0, front - 0.55));

    const glow = warmMaterial(factory, 'ch1Window');
    const windowWidth = Math.min(1.3, w * 0.26);
    const pane = glowing(new THREE.BoxGeometry(windowWidth, wall * 0.3, 0.04), glow);
    pane.position.set(w * 0.2, wall * 0.58, front);
    cabin.add(pane);
    const gap = glowing(new THREE.BoxGeometry(0.85, 0.03, 0.04), glow);
    gap.position.set(-w * 0.22, 0.03, front - 0.03);
    cabin.add(gap);
    // Window bars: two dark strips across the light.
    cabin.add(part(factory, 'ch1CabinDark', 0.05, wall * 0.3, 0.05, w * 0.2, wall * 0.43, front - 0.03));
    cabin.add(part(factory, 'ch1CabinDark', windowWidth, 0.05, 0.05, w * 0.2, wall * 0.56, front - 0.03));

    const light = warmLight(factory, 'ch1Window');
    if (light) {
      light.position.set(w * 0.2, wall * 0.5, front - 1.4);
      cabin.add(light);
    }
    return cabin;
  }

  /**
   * A string of bulbs sagging between two poles, across the width (X) of `size`; some bulbs
   * are dead. Warm light 3 of 3: one light under the middle of the string stands for all.
   */
  static bulbString(ctx) {
    const { factory, size, prop } = ctx;
    const { w, h } = size;
    const string = new THREE.Group();
    [-1, 1].forEach((side) => {
      const lean = side * 0.12;
      string.add(stick(
        factory, 'ch1Pole', new THREE.Vector3(side * w * 0.5, 0, 0), new THREE.Vector3(side * w * 0.5 + lean, h, 0), 0.06
      ));
    });

    const bulbs = Math.max(5, Math.round(w / 0.9));
    const sag = Math.min(1.1, w * 0.1);
    const pointAt = (t) => new THREE.Vector3((t - 0.5) * w, h - 0.15 - sag * 4 * t * (1 - t), 0);
    const glow = warmMaterial(factory, 'ch1Bulb');
    const bulb = new THREE.SphereGeometry(0.07, 6, 5);
    for (let i = 0; i <= bulbs; i++) {
      const from = pointAt(i / (bulbs + 1));
      const to = pointAt((i + 1) / (bulbs + 1));
      const wire = stick(factory, 'ch1Pole', from, to, 0.012, 3);
      wire.castShadow = false;
      string.add(wire);
      if (i === bulbs) break;
      const dead = i % 4 === 2 || hash01(prop, 10 + i) < 0.12;
      const lamp = dead
        ? new THREE.Mesh(bulb, factory.material('ch1Pole'))
        : glowing(bulb, glow);
      lamp.position.copy(to).y -= 0.1;
      string.add(lamp);
    }

    const light = warmLight(factory, 'ch1Bulb');
    if (light) {
      light.position.set(0, h - sag - 0.6, 0);
      string.add(light);
    }
    return string;
  }
}
