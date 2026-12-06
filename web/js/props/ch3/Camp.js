import * as THREE from 'three';
import { DECAL } from '../Ch3Decals.js';
import { hash01, glowSpec, glowMaterial, warmLight, glowing, seedParts, part, tube, lightOn, onFloor, flicker, waver } from './Shared.js';

/** Fires: the campfire and the survivors' camp on the rooftop. */
export class Camp {
  /**
   * Small campfire someone made on the floor: a scorch mark, a few charred planks lying in a
   * low pile, short wide flames and a bed of embers. Warm light 1 of 2: the flames and the
   * light share one flicker, so the walls brighten and darken with the fire. Low and wide,
   * with nothing upright, so it cannot be mistaken for a barrel or a pickup.
   */
  static campfire(ctx) {
    const { factory, size, prop } = ctx;
    seedParts(prop);
    const spec = glowSpec(factory, 'ch3Fire');
    const fire = new THREE.Group();
    const reach = Math.min(size.w, size.d) / 2;

    const scorch = new THREE.Mesh(new THREE.CylinderGeometry(reach * 1.15, reach * 1.15, 0.01, 14), factory.material('ch3Debris'));
    scorch.position.y = 0.005;
    scorch.receiveShadow = true;
    fire.add(scorch);

    // Charred planks leaning on each other, no two pointing the same way.
    for (let i = 0; i < 5; i++) {
      const length = reach * (1.2 + 0.7 * hash01(prop, 100 + i));
      const plank = part(factory, 'ch3Debris', length, 0.05, 0.11, 0, 0.04 + 0.04 * (i % 3), 0);
      const angle = (i / 5) * Math.PI + (hash01(prop, 110 + i) - 0.5) * 0.4;
      plank.position.set(Math.cos(angle + 1.2) * reach * 0.12, plank.position.y, Math.sin(angle + 1.2) * reach * 0.12);
      plank.rotation.set(0, angle, (hash01(prop, 120 + i) - 0.5) * 0.25);
      fire.add(plank);
    }

    const f = spec.flicker || { base: 1, slow: 0, fast: 0 };
    const level = (time) => f.base + f.slow * Math.sin(time * 9.7) + f.fast * Math.sin(time * 23.3 + 1.7);
    const flame = glowMaterial(factory, 'ch3Fire', level);
    // Short, wide tongues that lean a little: flames, not a column.
    [[0, 0, 0.3, 0.38], [0.14, 0.05, 0.2, 0.26], [-0.13, -0.06, 0.2, 0.24], [0.02, -0.15, 0.16, 0.2]].forEach(([x, z, width, height]) => {
      const geometry = new THREE.ConeGeometry(width, height, 5);
      geometry.translate(0, height / 2, 0);
      const tongue = glowing(geometry, flame);
      tongue.position.set(x, 0.1, z);
      tongue.rotation.set(z * 0.8, x * 3, -x * 1.2);
      fire.add(tongue);
    });
    const embers = glowing(new THREE.CylinderGeometry(reach * 0.75, reach * 0.85, 0.03, 10), flame);
    embers.position.y = 0.035;
    fire.add(embers);

    const light = warmLight(factory, 'ch3Fire', level);
    if (light) {
      light.position.set(0, (spec.light && spec.light.height) || 0.9, 0);
      fire.add(light);
    }
    return fire;
  }

  /**
   * Where someone hid for a while: sleeping bag, empty tins, bottles, a note, and one candle that
   * is somehow still burning. The candle is the warm spot of this floor: a small flame and a faked
   * pool of warm light two or three metres wide, no real light.
   */
  static camp(ctx) {
    const { factory, prop } = ctx;
    seedParts(prop);
    const r = (salt) => hash01(prop, salt);
    const camp = new THREE.Group();
    const bag = part(factory, 'ch3Cloth', 0.7, 0.09, 1.9, 0, 0.012, 0);
    bag.rotation.y = 0.2;
    camp.add(bag);
    const pillow = part(factory, 'ch3Partition', 0.5, 0.1, 0.32, 0.12, 0.1, 0.78);
    pillow.rotation.y = 0.5;
    camp.add(pillow);
    for (let i = 0; i < 7; i++) {
      const tin = tube(factory, 'ch3Cabinet', 0.04, 0.11, 0.7 + r(10 + i) * 0.8, 0.012, (r(20 + i) - 0.5) * 1.6, 8);
      if (r(30 + i) < 0.6) { tin.rotation.set(0, r(40 + i) * 6, Math.PI / 2); tin.position.y = 0.052; }
      camp.add(tin);
    }
    for (let i = 0; i < 3; i++) {
      const bottle = tube(factory, 'ch3Glass', 0.035, 0.24, -0.6 - r(50 + i) * 0.4, 0.012, (r(55 + i) - 0.5) * 1.4, 7);
      if (i === 0) { bottle.rotation.z = Math.PI / 2; bottle.position.y = 0.047; }
      camp.add(bottle);
    }
    const note = part(factory, 'ch3Paper', 0.15, 0.003, 0.21, 0.45, 0.014, -0.5);
    note.rotation.y = 0.7;
    camp.add(note);
    camp.add(tube(factory, 'ch3Ceramic', 0.02, 0.07, 0.6, 0.012, -0.45, 7));
    const flame = glowing(new THREE.SphereGeometry(0.014, 6, 5), glowMaterial(factory, 'ch3Candle', waver));
    flame.scale.y = 1.8;
    flame.position.set(0.6, 0.105, -0.45);
    camp.add(flame);
    camp.add(onFloor(DECAL.glow, 5.2, 5.2, lightOn(factory, 'ch3Candle', 0.04, waver), 0.6, -0.45, 0, 0.024));
    // the ground floor has one of its four real lights to spare: the candle takes it, so the things
    // around the sleeping bag are really lit and throw their shadows away from the flame
    const glow = warmLight(factory, 'ch3Candle', waver);
    if (glow) {
      glow.position.set(0.6, 0.22, -0.45);
      camp.add(glow);
    }
    return camp;
  }
}
