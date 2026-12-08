import * as THREE from 'three';
import { Palette } from '../../Palette.js';
import { CommonProps } from '../CommonProps.js';
import { MARK, QuadSheet, markMaterial, waterMaterial } from './Decals.js';
import { forestOf } from './ForestProps.js';
import { blink, emitterColor, glowSheetMaterial, lampMaterial } from './Lighting.js';
import { DEG, animate, hash01, paintedOnce, part, scatter, seeded, stick, wetMaterial } from './Shared.js';
import { Shell, buildCar, carMaterials, cargoTextures, wheelGeometries } from './VehicleModel.js';
import { lightCone, mistTexture } from './Weather.js';

/** Dull colours for abandoned cars: every one greyed down, none bright. */
function carColor(factory, index) {
  const list = Array.isArray(factory.greybox.ch1CarColors) ? factory.greybox.ch1CarColors : ['#4a5356', '#5a4f48', '#3c4440', '#57595a', '#44464d', '#5c5348'];
  return Palette.color(list[index % list.length]);
}

/** What lies around and on a car that has stood out here: oil under it, mud behind the wheels, leaves and rain on top. */
function dressCar(factory, group, built, prop, options) {
  const marks = new QuadSheet();
  const water = new QuadSheet();
  const r = (salt) => hash01(prop, 500 + salt);
  marks.floor(MARK.oil, 0, 0, built.half * 2 + 1.6, built.length + 1.4, 0, 0.045);
  // mud thrown up behind each wheel, on both flanks
  [-1, 1].forEach((side) => {
    [-1, 1].forEach((end) => {
      const z = end * built.length * 0.3 + 0.45;
      const x = side * (built.half + 0.012);
      marks.add(MARK.splash, [x, 0.3, z + side * 0.4], [x, 0.3, z - side * 0.4], [x, 0.95, z - side * 0.4], [x, 0.95, z + side * 0.4], [side, 0, 0]);
    });
  });
  if (!options.clean) {
    // leaves stuck to the bonnet and the roof, rain standing on the roof
    marks.floor(MARK.leaves, (r(1) - 0.5) * 0.5, -built.length * 0.33, 1.3, 1.0, r(2) * 6, built.bodyTop + 0.04);
    marks.floor(MARK.leaves, (r(3) - 0.5) * 0.4, built.length * 0.08, 1.2, 1.1, r(4) * 6, built.roof + 0.03);
    water.floor(MARK.puddleB, (r(5) - 0.5) * 0.4, built.length * 0.1, 0.9, 0.7, r(6) * 6, built.roof + 0.035);
  }
  if (options.glassOnGround) marks.floor(MARK.glass, options.glassOnGround[0], options.glassOnGround[1], 2.2, 2.2, r(7) * 6, 0.05);
  const markMesh = marks.mesh(markMaterial(factory));
  markMesh.renderOrder = 3;
  group.add(markMesh);
  if (!water.empty) {
    const waterMesh = water.mesh(waterMaterial(factory));
    waterMesh.renderOrder = 4;
    group.add(waterMesh);
  }
}

export class Vehicles {
  /** Loose tyre lying flat. */
  static tire(ctx) {
    const { factory, size, prop } = ctx;
    const radius = Math.min(size.w, size.d) / 2;
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, size.h, 10), factory.material('tire'));
    tyre.position.y = size.h / 2;
    tyre.rotation.z = (hash01(prop, 1) - 0.5) * 12 * DEG;
    tyre.castShadow = true;
    tyre.receiveShadow = true;
    const group = new THREE.Group();
    group.add(tyre);
    return group;
  }

  /** Shared by the car builders: the car, with what lies under, on and around it. */
  static carOf(ctx, options) {
    const { factory, size, prop } = ctx;
    const built = buildCar(factory, Object.assign({ w: size.w, d: size.d, seed: Math.floor(hash01(prop, 9) * 1e6) + 1 }, options));
    const group = new THREE.Group();
    group.add(built.car);
    dressCar(factory, group, built, prop, options);
    return { group, built };
  }

  /**
   * Ran off the road and hit a sign post: nose pushed in, bonnet sprung, windscreen gone, a thin
   * thread of smoke, and the black marks of the tyres leading up to it from behind.
   */
  static carCrashed(ctx) {
    const { factory, size, prop } = ctx;
    const { group, built } = Vehicles.carOf(ctx, {
      color: carColor(factory, 0), crush: 0.9, hoodUp: true, flat: 1, brokenGlass: 'front', steer: -0.4,
      glassOnGround: [0.2, -size.d / 2 - 0.6],
    });
    const skid = new QuadSheet().floor(MARK.skid, 0.2, size.d / 2 + 4.6, 2.6, 9, 0, 0.048);
    const skidMesh = skid.mesh(markMaterial(factory));
    skidMesh.renderOrder = 2;
    group.add(skidMesh);
    // the post it hit, bent over the bonnet
    const post = stick(factory, 'ch1Pole', new THREE.Vector3(0.25, 0, built.front - 0.1), new THREE.Vector3(0.5, 1.5, built.front + 0.9), 0.04, 5);
    group.add(post);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.02), carMaterials(factory).bright);
    plate.position.set(0.56, 1.62, built.front + 1.05);
    plate.rotation.set(0.9, 0.3, 0.78);
    plate.userData.dynamic = true;
    group.add(plate);
    // smoke: four thin puffs rising from under the bonnet, one after the other
    const smoke = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(mistTexture()), color: emitterColor(factory, 'ch1Smoke', '#4a4f4e'),
      transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide,
    });
    smoke.name = 'ch1:smoke';
    const puffs = [];
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), smoke);
      puff.rotation.y = i * 0.8;
      puff.userData.dynamic = true;
      puff.renderOrder = 18;
      puffs.push(puff);
      group.add(puff);
    }
    const drift = hash01(prop, 2) - 0.5;
    animate(factory, (time) => puffs.forEach((puff, i) => {
      const rise = (time * 0.16 + i / 4) % 1;
      puff.position.set(drift * rise * 1.2, built.bodyTop + 0.2 + rise * 2.6, built.front + 0.9 + rise * 0.4);
      puff.scale.setScalar(0.5 + rise * 1.6);
    }));
    return group;
  }

  /** Left in a hurry: every door open, the boot up, cases, clothes and shoes strewn across the road behind it. */
  static carOpen(ctx) {
    const { factory, size, prop } = ctx;
    const { group } = Vehicles.carOf(ctx, {
      color: carColor(factory, 1), shape: 'hatch', doors: [1.1, 1.25, 0.9, 1.05], trunkUp: true, flat: 2,
    });
    // with the doors open the cabin lamp stays on: a small warm point, and its light on the road around the car
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.1), lampMaterial(factory, 'ch1Dome', '#ffd6a0'));
    dome.position.set(0, 1.27, 0.2);
    group.add(dome);
    const spill = new QuadSheet().floor(MARK.soft, 0, 0.2, 7.5, 8.5, 0, 0.058);
    const spillMesh = spill.mesh(glowSheetMaterial(factory, 'ch1Dome', '#ffd6a0', 0.03));
    spillMesh.renderOrder = 7;
    group.add(spillMesh);
    const r = (salt) => hash01(prop, salt);
    for (let i = 0; i < 4; i++) { // cases, one burst open
      const open = i === 0;
      const w = 0.5 + 0.25 * r(10 + i);
      const suitcase = part(factory, i % 2 ? 'ch1Trash' : 'crate', w, open ? 0.1 : 0.22, 0.36, (r(20 + i) - 0.5) * 3.4, 0.03, size.d / 2 + 0.6 + r(30 + i) * 3.2);
      suitcase.rotation.set(0, r(40 + i) * 3, (r(50 + i) - 0.5) * 0.3);
      group.add(suitcase);
      if (open) {
        const lid = part(factory, 'crate', w, 0.03, 0.36, suitcase.position.x, 0.13, suitcase.position.z + 0.3);
        lid.rotation.set(-0.9, suitcase.rotation.y, 0);
        group.add(lid);
      }
    }
    for (let i = 0; i < 9; i++) { // clothes, flat on the wet road
      const cloth = part(factory, ['ch1TrashPale', 'ch1Tent', 'ch1Trash'][i % 3], 0.35 + 0.4 * r(60 + i), 0.015, 0.25 + 0.35 * r(70 + i),
        (r(80 + i) - 0.5) * 4.2, 0.035, size.d / 2 + 0.3 + r(90 + i) * 4.5);
      cloth.rotation.y = r(100 + i) * 3;
      cloth.castShadow = false;
      group.add(cloth);
    }
    for (let i = 0; i < 3; i++) { // shoes, never as a pair
      const shoe = part(factory, 'ch1Trash', 0.1, 0.08, 0.27, (r(110 + i) - 0.5) * 4.6, 0.03, size.d / 2 + 1 + r(120 + i) * 5);
      shoe.rotation.set(0, r(130 + i) * 6, i === 1 ? 1.4 : 0);
      group.add(shoe);
    }
    return group;
  }

  /**
   * Stopped across the road: the driver's window is cracked, there is a bloody hand on the inside
   * of the glass, the driver's door hangs open and something was dragged away from it.
   */
  static carBlocking(ctx) {
    const { factory, size } = ctx;
    const { group, built } = Vehicles.carOf(ctx, {
      color: carColor(factory, 2), doors: [0.5], flat: 3, glassOnGround: [-size.w / 2 - 0.9, -0.4],
    });
    const sheet = new QuadSheet();
    const x = built.half * 0.845;
    const y = (built.bodyTop + built.roof) / 2;
    // cracks on the passenger window, seen from outside; the hand is on the inside of the same glass
    sheet.add(MARK.cracks, [x + 0.012, y - 0.2, 0.55], [x + 0.012, y - 0.2, -0.25], [x + 0.012, y + 0.22, -0.25], [x + 0.012, y + 0.22, 0.55], [1, 0, 0]);
    sheet.add(MARK.hand, [x + 0.006, y - 0.2, 0.3], [x + 0.006, y - 0.2, 0.0], [x + 0.006, y + 0.2, 0.0], [x + 0.006, y + 0.2, 0.3], [1, 0, 0]);
    sheet.floor(MARK.blood, -built.half - 1.3, 0.2, 0.8, 2.6, Math.PI / 2, 0.047);
    sheet.floor(MARK.blood, -built.half - 3.7, 0.5, 0.7, 2.6, Math.PI / 2 + 0.15, 0.047);
    const marks = sheet.mesh(markMaterial(factory));
    marks.renderOrder = 6;
    group.add(marks);
    // somebody emptied a magazine from behind the open door
    const brass = new THREE.CylinderGeometry(0.006, 0.006, 0.024, 5);
    brass.rotateZ(Math.PI / 2);
    const cases = seeded(4411);
    group.add(scatter(brass, factory.material('ch1Brass'), 14, (o) => {
      o.position.set(-built.half - 0.4 - cases() * 1.6, 0.045, -1.2 + cases() * 1.8);
      o.rotation.set(0, cases() * 6.28, 0);
    }));
    return group;
  }

  /** Hazard lights still blinking, orange and regular: the one thing on this stretch you see from far off. */
  static carHazard(ctx) {
    const { factory, size } = ctx;
    const blinking = lampMaterial(factory, 'ch1Hazard', '#ff9a2a', blink);
    const { group } = Vehicles.carOf(ctx, { color: carColor(factory, 3), shape: 'suv', indicators: blinking, flat: 0, steer: 0.3 });
    const pools = new QuadSheet();
    [-1, 1].forEach((side) => [-1, 1].forEach((end) => pools.floor(MARK.soft, side * (size.w / 2 + 0.7), end * (size.d / 2 + 0.3), 4.2, 4.2, 0, 0.06)));
    const light = pools.mesh(glowSheetMaterial(factory, 'ch1Hazard', '#ff9a2a', 0.05, blink));
    light.renderOrder = 7;
    group.add(light);
    return group;
  }

  /** A van with its headlamps still on, nearly spent: two weak cones pushing into the fog ahead of it. */
  static carLights(ctx) {
    const { factory, size } = ctx;
    const lamps = lampMaterial(factory, 'ch1Headlamp', '#ffe2b0');
    const { group, built } = Vehicles.carOf(ctx, { color: carColor(factory, 4), shape: 'pickup', headlamps: lamps, flat: 2, doors: [0, 0.7] });
    const colour = emitterColor(factory, 'ch1Headlamp', '#ffe2b0');
    [-1, 1].forEach((side) => {
      const cone = lightCone(colour, 12, 2.3, 0.0035);
      cone.position.set(side * built.half * 0.62, built.lampY, built.front - 0.05);
      cone.rotation.x = -0.05;
      group.add(cone);
    });
    const pool = new QuadSheet().floor(MARK.soft, 0, built.front - 5.5, 6, 11, 0, 0.06);
    const light = pool.mesh(glowSheetMaterial(factory, 'ch1Headlamp', '#ffe2b0', 0.028));
    light.renderOrder = 7;
    group.add(light);
    return group;
  }

  /** Rolled into the ditch and came to rest on its roof: only the underside and the wheels show. */
  static carFlipped(ctx) {
    if (forestOf(ctx.factory).roads.length === 0) return Vehicles.carFlippedLegacy(ctx);
    const { factory, size, prop } = ctx;
    const built = buildCar(factory, {
      w: size.w, d: size.d, shape: hash01(prop, 3) < 0.5 ? 'hatch' : 'suv', color: carColor(factory, 5), flat: -1, brokenGlass: 'left',
      seed: 77 + Math.floor(hash01(prop, 9) * 1000),
    });
    built.car.add(part(factory, 'ch1Rust', 0.08, 0.08, size.d * 0.7, 0.32, 0.2, 0.1));
    [-1, 1].forEach((end) => built.car.add(part(factory, 'ch1Rust', size.w * 0.9, 0.07, 0.07, 0, 0.27, end * size.d * 0.3)));
    built.car.rotation.set((hash01(prop, 2) - 0.5) * 0.1, 0, Math.PI + (hash01(prop, 1) - 0.5) * 16 * DEG);
    built.car.position.y = built.roof - 0.28; // sunk into the soft ground of the ditch
    const group = new THREE.Group();
    group.add(built.car);
    const sheet = new QuadSheet().floor(MARK.oil, 0, 0, size.w + 2.4, size.d + 1.6, 0, 0.045)
      .floor(MARK.glass, -size.w / 2 - 0.5, 0.3, 2, 2, 1, 0.05);
    group.add(sheet.mesh(markMaterial(factory)));
    const water = new QuadSheet().floor(MARK.puddleA, 0.2, 0.3, size.w + 2.2, size.d + 1.0, 0.4, 0.046);
    const waterMesh = water.mesh(waterMaterial(factory));
    waterMesh.renderOrder = 4;
    group.add(waterMesh);
    return group;
  }

  /**
   * The car the players are looking for, and the only one out here that still looks as if it would
   * start: clean paint, four good tyres, whole glass, red tail lights glowing toward the road (+Z).
   */
  static escapeCar(ctx) {
    if (forestOf(ctx.factory).roads.length === 0) return Vehicles.escapeCarLegacy(ctx);
    const { factory, size } = ctx;
    const colour = Palette.color(typeof factory.greybox.ch1EscapeCar === 'string' ? factory.greybox.ch1EscapeCar : '#7a8386');
    const { group, built } = Vehicles.carOf(ctx, { color: colour, clean: true, taillamps: factory.emitters.accentMaterial() });
    Vehicles.addTailGlow(factory, size, group, built.lampY);
    return group;
  }

  static addTailGlow(factory, size, group, lampY) {
    const glow = factory.emitters.accentLight();
    if (glow) {
      glow.position.set(0, lampY, size.d / 2 + 0.7);
      group.add(glow);
    }
    // the red of the lamps lying on the wet road behind it
    const pool = new QuadSheet().floor(MARK.soft, 0, size.d / 2 + 1.8, 5, 4.5, 0, 0.06);
    const light = pool.mesh(glowSheetMaterial(factory, 'ch1TailGlow', '#ff3b2f', 0.06));
    light.renderOrder = 7;
    light.userData.outline = false; // light on the road, not part of the car: the boarding outline skips it
    group.add(light);
  }

  /** The escape car as it was before the road was rebuilt; levels without a chapter 1 road still get it. */
  static escapeCarLegacy(ctx) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const car = CommonProps.carBody(ctx);
    [-1, 1].forEach((side) => {
      const geometry = new THREE.BoxGeometry(w * 0.28, h * 0.11, 0.05);
      const lamp = new THREE.Mesh(geometry, factory.emitters.accentMaterial());
      lamp.position.set(side * w * 0.33, h * 0.5, d / 2 + 0.02);
      car.add(lamp);
    });
    const glow = factory.emitters.accentLight();
    if (glow) {
      glow.position.set(0, h * 0.5, d / 2 + 0.7);
      car.add(glow);
    }
    return car;
  }

  /** The overturned car as it was before; levels without a chapter 1 road still get it. */
  static carFlippedLegacy(ctx) {
    const { prop, size } = ctx;
    const car = CommonProps.carBody(ctx);
    car.rotation.z = Math.PI + (hash01(prop, 1) - 0.5) * 10 * DEG;
    car.position.y = size.h * 0.98;
    const group = new THREE.Group();
    group.add(car);
    return group;
  }

  /**
   * A box lorry: a rounded cab-over cab (built like the cars, from a curved side outline) and,
   * a hand's width behind it, a taller load box with ribbed sides, edge trim with rivets and a
   * roller door; two frame rails underneath with tank, battery box, exhaust and spare wheel;
   * six wheels, the rear ones doubled. About 7 m long, front toward -Z, origin at the bottom centre.
   *
   * story 'blocking': left slewed across the road, driver's door open, one front tyre flat,
   *                   indicators still blinking, something dragged from the door toward the trees.
   * story 'looted':   roller door forced half up and boxes pulled out, long claw marks and a dent
   *                   in the box, windscreen cracked, one headlamp smashed.
   */
  static boxTruck(ctx, story) {
    const { factory, prop } = ctx;
    const looted = story === 'looted';
    const r = (salt) => hash01(prop, 700 + salt);
    const cargo = cargoTextures();
    const parts = Object.assign({}, carMaterials(factory, false), {
      steel: wetMaterial(factory, 'cargo', () => ({
        map: cargo.map, roughnessMap: cargo.roughnessMap, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.6,
      })),
      alu: wetMaterial(factory, 'truck-alu', () => ({ color: new THREE.Color(0.2, 0.21, 0.21), roughness: 0.48, metalness: 0.75, envMapIntensity: 0.8 })),
    });
    const truck = new THREE.Group();

    // ---- cab ------------------------------------------------------------------------------------
    const blinking = looted ? null : lampMaterial(factory, 'ch1Hazard', '#ff9a2a', blink);
    const cab = buildCar(factory, {
      shape: 'cab', w: 2.3, d: 2.0, color: carColor(factory, looted ? 4 : 1), seed: looted ? 31 : 17,
      doors: looted ? [] : [1.15], flat: looted ? -1 : 0, steer: looted ? 0 : 0.35,
      indicators: blinking, brokenLamp: looted ? 1 : -1,
    });
    cab.car.position.z = -2.5;
    truck.add(cab.car);

    // ---- load box, chassis and everything bolted to them ---------------------------------------------
    const shell = new Shell();
    // kept dark: at arm's length the torch burns anything paler out to white
    shell.tint = looted ? [0.06, 0.068, 0.078] : [0.095, 0.09, 0.078];
    const z0 = -1.38;
    const z1 = 3.42;
    const y0 = 0.86;
    const y1 = 3.2;
    const hw = 1.15;
    const mid = (z0 + z1) / 2;
    const shift = looted ? 0.37 : 0;
    // the box's texture runs once along its length and once up its height; the two sides are mirrored
    shell.mapUv = (x, y, z) => [((z - z0) / (z1 - z0)) * (x < 0 ? 1 : -1) + shift, (y - y0) / (y1 - y0)];
    const dent = looted ? [1.3, 2.0] : null;
    [-1, 1].forEach((side) => {
      const ribs = 24;
      const pitch = (z1 - z0) / ribs;
      const rows = dent && side > 0 ? [y0, y0 + 0.6, y0 + 1.2, y0 + 1.8, y1] : [y0, y1];
      const xAt = (z, y, deep) => {
        let x = side * (hw - (deep ? 0.028 : 0));
        if (dent && side > 0) x -= 0.17 * Math.exp(-((z - dent[0]) ** 2 + (y - dent[1]) ** 2) / 0.35); // pushed in
        return x;
      };
      for (let i = 0; i < ribs; i++) { // ribbed sheet: flat, step in, flat, step out
        const a = z0 + i * pitch;
        const stops = [[a, false], [a + pitch * 0.34, false], [a + pitch * 0.48, true], [a + pitch * 0.86, true], [a + pitch, false]];
        for (let s = 0; s < stops.length - 1; s++) {
          for (let row = 0; row < rows.length - 1; row++) {
            const [za, da] = stops[s];
            const [zb, db] = stops[s + 1];
            const ya = rows[row];
            const yb = rows[row + 1];
            const p = [[xAt(za, ya, da), ya, za], [xAt(zb, ya, db), ya, zb], [xAt(zb, yb, db), yb, zb], [xAt(za, yb, da), yb, za]];
            if (side > 0) shell.quad('steel', p[1], p[0], p[3], p[2]);
            else shell.quad('steel', p[0], p[1], p[2], p[3]);
          }
        }
      }
      // inside walls, dark: what you see through the open door
      shell.quad('black', [side * (hw - 0.05), y0, z0 + 0.04], [side * (hw - 0.05), y0, z1], [side * (hw - 0.05), y1 - 0.04, z1], [side * (hw - 0.05), y1 - 0.04, z0 + 0.04]);
      // edge trim: rails along the bottom and top, posts at the corners
      shell.box('alu', side * hw, y0 + 0.05, mid, 0.07, 0.1, z1 - z0 + 0.04);
      shell.box('alu', side * hw, y1 - 0.05, mid, 0.07, 0.1, z1 - z0 + 0.04);
      [z0, z1].forEach((z) => shell.box('alu', side * hw, (y0 + y1) / 2, z, 0.08, y1 - y0, 0.08));
      // door posts, mud flap, tail lamp, step, hinges, mirror on its arms
      shell.box('alu', side * (hw - 0.07), (y0 + y1) / 2, z1 + 0.01, 0.1, y1 - y0 - 0.1, 0.05);
      shell.box('black', side * (hw - 0.3), 0.5, 2.66, 0.56, 0.5, 0.02);
      shell.box('lensRed', side * (hw - 0.22), 0.73, z1 + 0.05, 0.28, 0.1, 0.03);
      shell.box('lensAmber', side * (hw - 0.22), 0.62, z1 + 0.05, 0.28, 0.07, 0.03);
      shell.box('black', side * 1.13, 0.56, -2.35, 0.3, 0.05, 0.52);
      shell.box('black', side * 1.02, 0.64, -2.35, 0.05, 0.2, 0.06);
      [1.25, 1.95].forEach((y) => shell.box('chrome', side * 1.135, y, -3.34, 0.03, 0.1, 0.05));
      shell.omitFromFootprint(() => {
        [1.78, 2.12].forEach((y) => shell.box('chrome', side * 1.3, y, -3.12, 0.34, 0.022, 0.022));
        shell.box('black', side * 1.5, 1.95, -3.12, 0.07, 0.42, 0.2);
        shell.box('chrome', side * 1.5, 1.95, -3.012, 0.05, 0.36, 0.008);
      });
    });
    shell.quad('steel', [-hw, y1, z0], [-hw, y1, z1], [hw, y1, z1], [hw, y1, z0]);
    shell.quad('steel', [hw, y0, z0], [-hw, y0, z0], [-hw, y1, z0], [hw, y1, z0]);
    shell.quad('black', [-hw + 0.05, y1 - 0.04, z0 + 0.04], [hw - 0.05, y1 - 0.04, z0 + 0.04], [hw - 0.05, y1 - 0.04, z1], [-hw + 0.05, y1 - 0.04, z1]);
    shell.quad('black', [-hw + 0.05, y0, z0 + 0.04], [hw - 0.05, y0, z0 + 0.04], [hw - 0.05, y1, z0 + 0.04], [-hw + 0.05, y1, z0 + 0.04]);
    shell.box('black', 0, y0 - 0.03, mid, hw * 2, 0.06, z1 - z0);
    [z0, z1].forEach((z) => {
      shell.box('alu', 0, y1 - 0.04, z, hw * 2, 0.08, 0.07);
      shell.box('alu', 0, y0 + 0.04, z, hw * 2, 0.08, 0.07);
    });
    // roller door: slats from the top; where it has been forced up the lower ones are gone
    const doorHeight = y1 - y0 - 0.18;
    const slats = 10;
    const open = looted ? 0.5 : 0;
    let lowest = y1 - 0.09;
    for (let i = 0; i < slats; i++) {
      const bottom = y1 - 0.09 - ((i + 1) * doorHeight) / slats;
      if ((bottom - (y0 + 0.09)) / doorHeight < open - 0.01) break;
      shell.box('alu', 0, bottom + doorHeight / slats / 2, z1 - 0.015 + (i % 2) * 0.008, hw * 2 - 0.3, (doorHeight / slats) * 0.9, 0.025);
      lowest = bottom;
    }
    shell.box('black', 0, lowest + 0.03, z1 + 0.005, hw * 2 - 0.3, 0.07, 0.04); // bottom bar
    shell.box('chrome', 0, lowest + 0.06, z1 + 0.04, 0.28, 0.03, 0.05);          // handle
    shell.box('chrome', 0.5, lowest + 0.05, z1 + 0.03, 0.06, 0.12, 0.03);        // latch
    // behind and below: under-run bar on two struts, reflectors, cross members, frame rails
    shell.box('black', 0, 0.55, z1 + 0.08, hw * 2 - 0.1, 0.1, 0.08);
    [-0.7, 0.7].forEach((x) => shell.box('black', x, 0.7, z1 + 0.02, 0.06, 0.3, 0.06));
    for (let i = -3; i <= 3; i++) shell.box('bright', i * 0.3, 0.55, z1 + 0.125, 0.16, 0.05, 0.006);
    for (let z = z0 + 0.3; z < z1; z += 0.55) shell.box('black', 0, y0 - 0.1, z, hw * 2 - 0.1, 0.09, 0.06);
    [-0.42, 0.42].forEach((x) => shell.box('black', x, 0.66, 0.35, 0.09, 0.2, 6.1));
    // hung on the frame: fuel tank, battery box, exhaust, spare wheel carrier
    const along = new THREE.Matrix4().makeRotationX(Math.PI / 2);
    shell.add('alu', new THREE.CylinderGeometry(0.27, 0.27, 1.0, 12), along.clone().setPosition(0.84, 0.6, -0.5));
    [-0.82, -0.18].forEach((z) => shell.box('black', 0.84, 0.6, z, 0.58, 0.58, 0.04));
    shell.box('black', -0.84, 0.6, -0.55, 0.5, 0.42, 0.62);
    shell.box('alu', -0.84, 0.82, -0.55, 0.52, 0.03, 0.64);
    shell.add('black', new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8), along.clone().setPosition(-0.62, 0.45, 1.0));
    shell.add('alu', new THREE.CylinderGeometry(0.13, 0.13, 0.6, 10), along.clone().setPosition(-0.62, 0.45, 0.2));
    // on the cab roof: a row of small marker lamps
    for (let i = -2; i <= 2; i++) shell.box('lensAmber', i * 0.42, 2.54, -3.02, 0.1, 0.045, 0.06);
    shell.meshes(parts).forEach((mesh) => {
      mesh.userData.vehicleFootprint = true;
      truck.add(mesh);
    });

    // ---- rear wheels (two side by side on each end of the axle) and the spare ----------------------------
    const wheels = wheelGeometries();
    const tyres = new THREE.InstancedMesh(wheels.tyre, parts.tyre, 5);
    const rims = new THREE.InstancedMesh(wheels.rim, parts.rim, 4);
    const dummy = new THREE.Object3D();
    [[-1, 0.14], [-1, 0.42], [1, 0.14], [1, 0.42]].forEach(([side, inset], index) => {
      dummy.position.set(side * (hw - inset), 0.45, 2.0);
      dummy.rotation.set(0, side > 0 ? 0 : Math.PI, 0);
      dummy.scale.setScalar(0.45);
      dummy.updateMatrix();
      tyres.setMatrixAt(index, dummy.matrix);
      rims.setMatrixAt(index, dummy.matrix);
    });
    dummy.position.set(0, 0.6, 2.95);
    dummy.rotation.set(0, 0, Math.PI / 2);
    dummy.updateMatrix();
    tyres.setMatrixAt(4, dummy.matrix);
    // rivets along the trim: one tiny shape, copied
    const rivetShape = paintedOnce('rivet', () => new THREE.TetrahedronGeometry(0.016));
    const spots = [];
    [-1, 1].forEach((side) => {
      for (let z = z0 + 0.15; z < z1; z += 0.3) spots.push([side * (hw + 0.036), y0 + 0.05, z], [side * (hw + 0.036), y1 - 0.05, z]);
      [z0, z1].forEach((z) => { for (let y = y0 + 0.3; y < y1 - 0.2; y += 0.33) spots.push([side * (hw + 0.04), y, z]); });
    });
    const rivets = new THREE.InstancedMesh(rivetShape, parts.alu, spots.length);
    spots.forEach((spot, index) => {
      dummy.position.set(spot[0], spot[1], spot[2]);
      dummy.rotation.set(index, index * 2.1, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      rivets.setMatrixAt(index, dummy.matrix);
    });
    [tyres, rims, rivets].forEach((mesh) => {
      mesh.frustumCulled = false;
      mesh.castShadow = mesh !== rivets;
      mesh.userData.dynamic = true;
      mesh.userData.vehicleFootprint = true;
      truck.add(mesh);
    });

    // ---- what the weather and the night did to it ---------------------------------------------------------
    const marks = new QuadSheet();
    const water = new QuadSheet();
    marks.floor(MARK.oil, 0, 0, 3.8, 8.4, 0, 0.045);
    [-1, 1].forEach((side) => { // mud thrown up behind the rear wheels, onto the box
      const x = side * (hw + 0.035);
      marks.add(MARK.splash, [x, y0, 2.9 + side * 0.6], [x, y0, 2.9 - side * 0.6], [x, y0 + 1.1, 2.9 - side * 0.6], [x, y0 + 1.1, 2.9 + side * 0.6], [side, 0, 0]);
    });
    marks.floor(MARK.leaves, 0.2, 0.8, 2.0, 2.6, r(1) * 6, y1 + 0.012);
    marks.floor(MARK.leaves, -0.3, 2.6, 1.6, 1.4, r(2) * 6, y1 + 0.013);
    water.floor(MARK.puddleA, -0.2, 1.7, 1.7, 1.2, r(3) * 6, y1 + 0.016);
    const glow = new QuadSheet();
    if (looted) {
      // something clawed its way along the left side
      [0.1, 1.3, 2.5].forEach((z, i) => {
        const x = -hw - 0.035;
        const low = 1.3 + 0.3 * r(10 + i);
        marks.add(MARK.claw, [x, low, z - 0.8], [x, low, z + 0.8], [x, low + 1.5, z + 0.8], [x, low + 1.5, z - 0.8], [-1, 0, 0]);
      });
      // the windscreen took a hit
      marks.add(MARK.cracks, [0.55, 1.58, -3.475], [-0.55, 1.58, -3.475], [-0.55, 2.3, -3.235], [0.55, 2.3, -3.235], [0, 0.3, -1]);
      // boxes pulled out of the back, some trodden flat
      for (let i = 0; i < 9; i++) {
        const flat = i % 3 === 0;
        const carton = part(factory, 'crate', 0.4 + 0.3 * r(20 + i), flat ? 0.05 : 0.28 + 0.25 * r(30 + i), 0.4 + 0.2 * r(40 + i),
          (r(50 + i) - 0.5) * 3.2, 0.03, z1 + 0.5 + r(60 + i) * 2.6);
        carton.rotation.set(0, r(70 + i) * 3, flat ? 0 : (r(80 + i) - 0.5) * 0.3);
        truck.add(carton);
      }
      const hanging = part(factory, 'crate', 0.5, 0.4, 0.5, 0.4, y0 - 0.02, z1 - 0.3); // one still on the sill
      hanging.rotation.set(0.3, 0.4, 0);
      truck.add(hanging);
    } else {
      // blood on the step and under the open door, and a trail dragged forward toward the trees
      marks.floor(MARK.blood, -1.13, -2.35, 0.3, 0.5, 0, 0.59);
      marks.floor(MARK.blood, -1.5, -2.6, 0.9, 1.4, 0.4, 0.047);
      marks.floor(MARK.blood, -1.75, -4.4, 0.7, 2.4, 0.1, 0.047);
      marks.floor(MARK.blood, -1.95, -6.5, 0.6, 2.4, -0.05, 0.047);
      marks.floor(MARK.blood, -1.9, -8.4, 0.5, 2.2, 0.08, 0.047);
      // the indicators' light lying on the wet road at each corner
      [[-1, -3.5], [1, -3.5], [-1, 3.5], [1, 3.5]].forEach(([side, z]) => glow.floor(MARK.soft, side * 1.5, z, 4, 4, 0, 0.06));
    }
    const markMesh = marks.mesh(markMaterial(factory));
    markMesh.renderOrder = 3;
    const waterMesh = water.mesh(waterMaterial(factory));
    waterMesh.renderOrder = 4;
    truck.add(markMesh, waterMesh);
    if (!glow.empty) {
      const light = glow.mesh(glowSheetMaterial(factory, 'ch1Hazard', '#ff9a2a', 0.05, blink));
      light.renderOrder = 7;
      truck.add(light);
    }

    let triangles = cab.triangles + (wheels.tyre.index.count / 3) * 5 + (wheels.rim.attributes.position.count / 3) * 4 + spots.length * 4;
    truck.traverse((mesh) => {
      if (mesh.isMesh && !mesh.isInstancedMesh && !cab.car.getObjectById(mesh.id) && mesh !== markMesh && mesh !== waterMesh) {
        triangles += mesh.geometry.attributes.position.count / 3;
      }
    });
    // the first one was not parked: it stands slewed across the road
    if (!looted) truck.rotation.y = -0.2;
    const placed = new THREE.Group();
    placed.add(truck);
    placed.userData.triangles = Math.round(triangles);
    return placed;
  }
}
