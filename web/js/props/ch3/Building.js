import * as THREE from 'three';
import { Palette } from '../../Palette.js';
import { DECAL, decalQuad } from '../Ch3Decals.js';
import { hash01, weatherSurfaces, glowSpec, glowMaterial, animate, glowing, seedParts, part, marks, lightOn, onFloor, stick, DEG, v3 } from './Shared.js';
import { TorchAir } from './TorchAir.js';

/** The building itself: ceiling, vent, parapet, stairs, stair hole, window, tile floor and glass wall. */
export class Building {
  /**
   * Suspended ceiling. About one tile in six is gone, in patches rather than evenly: the hole
   * shows the black space above, some tiles still hang by one edge, and wires dangle from others.
   */
  static ceiling(ctx) {
    const { factory, size, prop } = ctx;
    weatherSurfaces(factory);
    seedParts(prop);
    const ceiling = new THREE.Group();
    const slab = factory.box(size, 'ch3Ceiling');
    slab.castShadow = false;
    ceiling.add(slab);
    // every office floor has one ceiling, so this is also where the dust in the torch beam is hung
    ceiling.add(TorchAir.create(factory));
    const cell = 0.6;
    const columns = Math.floor(size.w / cell);
    const rows = Math.floor(size.d / cell);
    const at = (a, b, salt) => {
      const s = Math.sin(a * 127.1 + b * 311.7 + salt * 74.7 + prop.y * 13.3) * 43758.5453;
      return s - Math.floor(s);
    };
    const dark = factory.material('ch3Void');
    for (let ix = 0; ix < columns; ix++) {
      for (let iz = 0; iz < rows; iz++) {
        const patch = at(Math.floor(ix / 4), Math.floor(iz / 4), 1) > 0.74;
        if (at(ix, iz, 2) > (patch ? 0.5 : 0.04)) continue;
        const x = (ix + 0.5) * cell - size.w / 2;
        const z = (iz + 0.5) * cell - size.d / 2;
        const hole = new THREE.Mesh(new THREE.PlaneGeometry(cell * 0.95, cell * 0.95), dark);
        hole.rotation.x = Math.PI / 2;
        hole.position.set(x, -0.004, z);
        ceiling.add(hole);
        const kind = at(ix, iz, 3);
        if (kind < 0.3) {
          const tile = part(factory, 'ch3Ceiling', cell * 0.95, 0.015, cell * 0.95, 0, -0.015, cell * 0.475);
          tile.castShadow = false;
          const hinge = new THREE.Group();
          hinge.position.set(x, -0.005, z - cell * 0.475);
          hinge.rotation.set((25 + 55 * at(ix, iz, 4)) * DEG, 0, (at(ix, iz, 5) - 0.5) * 0.5);
          hinge.add(tile);
          ceiling.add(hinge);
        } else if (kind < 0.52) {
          const wires = 1 + Math.floor(at(ix, iz, 6) * 3);
          for (let i = 0; i < wires; i++) {
            const wx = x + (at(ix, iz, 10 + i) - 0.5) * 0.4;
            const wz = z + (at(ix, iz, 20 + i) - 0.5) * 0.4;
            const length = 0.25 + 0.95 * at(ix, iz, 30 + i);
            const wire = stick(
              factory, 'ch3Cable', v3(wx, 0, wz),
              v3(wx + (at(ix, iz, 40 + i) - 0.5) * 0.35, -length, wz + (at(ix, iz, 50 + i) - 0.5) * 0.35), 0.007, 3
            );
            wire.castShadow = false;
            ceiling.add(wire);
          }
        }
      }
    }
    return ceiling;
  }

  /** Rooftop air handler: a big box with a dark fan opening on top. */
  static vent(ctx) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const unit = new THREE.Group();
    unit.add(factory.box(size, 'ch3Vent'));
    const fan = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.min(w, d) * 0.36, Math.min(w, d) * 0.36, 0.06, 12),
      factory.material('ch3LiftDark')
    );
    fan.position.y = h + 0.03;
    unit.add(fan);
    unit.add(part(factory, 'ch3LiftDark', w * 0.8, h * 0.3, 0.03, 0, h * 0.35, -d / 2 - 0.015));
    return unit;
  }

  /** Low wall around the roof edge. */
  static parapet(ctx) {
    return ctx.factory.box(ctx.size, 'ch3Parapet');
  }

  /**
   * One flight of stairs going up: the foot is at the back (+Z) and it rises toward the
   * front (-Z) to the full height of `size`, with a handrail on each side. The engine has no
   * height, so the level blocks the flight with a collider and puts an exit marker at its
   * foot: walking up means loading the next floor.
   */
  static stairs(ctx) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const flight = new THREE.Group();
    const steps = Math.max(4, Math.round(h / 0.2));
    const rise = h / steps;
    const run = d / steps;
    for (let i = 0; i < steps; i++) {
      flight.add(part(factory, 'ch3Stair', w, rise * (i + 1), run, 0, 0, d / 2 - run * (i + 0.5)));
    }
    [-1, 1].forEach((side) => {
      const x = side * (w / 2 - 0.04);
      flight.add(stick(factory, 'ch3Chair', v3(x, 0.95, d / 2), v3(x, h + 0.95, -d / 2), 0.025, 4));
      for (let i = 0; i <= 4; i++) {
        const along = i / 4;
        const z = d / 2 - d * along;
        flight.add(stick(factory, 'ch3Chair', v3(x, h * along, z), v3(x, h * along + 0.95, z), 0.018, 4));
      }
    });
    return flight;
  }

  /**
   * Where a flight of stairs comes up through the floor: a black opening with a rail on
   * three sides and a hazard strip on the open end (the front, -Z), where people step off.
   */
  static stairHole(ctx) {
    const { factory, size } = ctx;
    const { w, d } = size;
    const hole = new THREE.Group();
    const dark = part(factory, 'ch3LiftDark', w, 0.02, d, 0, 0.005, 0);
    dark.castShadow = false;
    hole.add(dark);
    hole.add(part(factory, 'ch3Hazard', w, 0.025, 0.2, 0, 0.006, -d / 2 - 0.1));
    const rail = 0.95;
    const corners = [v3(-w / 2, 0, -d / 2), v3(-w / 2, 0, d / 2), v3(w / 2, 0, d / 2), v3(w / 2, 0, -d / 2)];
    for (let i = 0; i < 3; i++) {
      const from = corners[i];
      const to = corners[i + 1];
      const posts = Math.max(2, Math.round(from.distanceTo(to) / 1.1) + 1);
      for (let p = 0; p < posts; p++) {
        const at = from.clone().lerp(to, p / (posts - 1));
        hole.add(stick(factory, 'ch3Chair', at, at.clone().setY(rail), 0.018, 4));
      }
      [rail, rail * 0.5].forEach((y) => {
        hole.add(stick(factory, 'ch3Chair', from.clone().setY(y), to.clone().setY(y), 0.022, 4));
      });
    }
    return hole;
  }

  /**
   * Window in an outer wall; origin at the middle of its lower edge on the wall, the room is -Z.
   * Weak grey-blue moonlight comes through a crooked blind and lies on the floor in bars
   * (a glowing pane and a faked patch of light, no real light). About one in five is boarded up.
   */
  static window(ctx) {
    const { factory, size, prop } = ctx;
    seedParts(prop);
    const { w, h } = size;
    const r = (salt) => hash01(prop, salt);
    const frame = new THREE.Group();
    const boarded = r(1) < 0.22;
    const pane = boarded
      ? new THREE.Mesh(new THREE.PlaneGeometry(w, h), factory.material('ch3Void'))
      : glowing(new THREE.PlaneGeometry(w, h), glowMaterial(factory, 'ch3Moon'));
    pane.rotation.y = Math.PI;
    pane.position.set(0, h / 2, -0.01);
    frame.add(pane);
    frame.add(part(factory, 'ch3Cabinet', w + 0.12, 0.06, 0.08, 0, h, -0.04));
    frame.add(part(factory, 'ch3Cabinet', w + 0.12, 0.06, 0.08, 0, -0.06, -0.04));
    [-1, 1].forEach((side) => frame.add(part(factory, 'ch3Cabinet', 0.06, h, 0.08, side * (w / 2 + 0.03), 0, -0.04)));
    frame.add(part(factory, 'ch3Ceramic', w + 0.24, 0.04, 0.18, 0, -0.1, -0.1)); // the sill
    if (boarded) {
      const planks = 3 + Math.floor(r(2) * 2);
      for (let i = 0; i < planks; i++) {
        const plank = part(factory, 'ch3Board', w * 1.18, 0.17, 0.03, (r(10 + i) - 0.5) * 0.1, (h * (i + 0.4)) / planks, -0.1);
        plank.rotation.z = (r(20 + i) - 0.5) * 0.35;
        frame.add(plank);
      }
      return frame;
    }
    const slats = 18;
    for (let i = 0; i < slats; i++) {
      if (r(30 + i) < 0.08) continue; // a slat that is gone
      const slat = part(factory, 'ch3Ceramic', w * 0.98, 0.006, 0.036, 0, h * 0.06 + (h * 0.9 * i) / slats, -0.07);
      slat.rotation.x = 0.5 + r(50 + i) * 0.7;
      if (r(70 + i) < 0.16) { // hanging by one string
        slat.rotation.z = (r(90 + i) < 0.5 ? 1 : -1) * (0.15 + 0.4 * r(110 + i));
        slat.position.y -= 0.12;
      }
      slat.castShadow = false;
      frame.add(slat);
    }
    frame.add(onFloor(DECAL.stripes, w * 1.5, 3.4, lightOn(factory, 'ch3Moon', 0.3), 0, -1.95, Math.PI, 0.021 - prop.y));
    // Dust hanging in the light that comes in: specks along the shaft from the pane down to the
    // patch on the floor, drifting very slowly. They only exist here, so the dark stays empty.
    const specks = 80;
    const positions = new Float32Array(specks * 3);
    for (let i = 0; i < specks; i++) {
      const along = r(200 + i);
      positions[i * 3] = (r(300 + i) - 0.5) * w * 1.3;
      positions[i * 3 + 1] = h * 0.5 + (0.1 - prop.y - h * 0.5) * along + (r(400 + i) - 0.5) * 0.9;
      positions[i * 3 + 2] = -0.3 - along * 3.2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const set = marks(factory);
    if (!set.dust) {
      const spec = glowSpec(factory, 'ch3Moon');
      set.dust = new THREE.PointsMaterial({
        color: Palette.color(spec.color).multiplyScalar(spec.intensity * 0.9), size: 0.016,
        transparent: true, opacity: 0.6, depthWrite: false,
      });
      set.dust.name = 'ch3:dust';
    }
    const dust = new THREE.Points(geometry, set.dust);
    dust.userData.dynamic = true;
    const phase = r(3) * 6.28;
    animate(factory, (time) => {
      dust.position.set(Math.sin(time * 0.07 + phase * 2) * 0.12, Math.sin(time * 0.13 + phase) * 0.08, Math.sin(time * 0.05 + phase) * 0.1);
    });
    frame.add(dust);
    return frame;
  }

  /** A patch of floor tiles (lift lobby, entrance) lying on top of the carpet. `size` gives its extent. */
  static tileFloor(ctx) {
    const slab = ctx.factory.box({ w: ctx.size.w, h: 0.012, d: ctx.size.d }, 'ch3Tile');
    slab.castShadow = false;
    return slab;
  }

  /**
   * Glass partition in place of a solid wall (bind it to the wall's collider): metal posts and
   * rails, panes you can see through, most of them cracked from one point and grey with dust,
   * about one in five gone with its splinters on the floor. Some carry a hand print.
   */
  static glassWall(ctx) {
    const { factory, size, prop } = ctx;
    seedParts(prop);
    const set = marks(factory);
    if (!set.glass) {
      set.glass = new THREE.MeshStandardMaterial({
        color: Palette.color(typeof factory.greybox.ch3Glass === 'string' ? factory.greybox.ch3Glass : '#8a9da0'),
        transparent: true, opacity: 0.2, roughness: 0.08, metalness: 0, depthWrite: false, side: THREE.DoubleSide,
      });
      set.glass.name = 'ch3:glass';
    }
    const r = (salt) => hash01(prop, salt);
    const alongZ = size.d > size.w;
    const length = alongZ ? size.d : size.w;
    const h = size.h;
    const run = new THREE.Group();
    run.add(part(factory, 'ch3Cabinet', length, 0.08, 0.09, 0, 0, 0));
    run.add(part(factory, 'ch3Cabinet', length, 0.08, 0.09, 0, h - 0.08, 0));
    const panes = Math.max(1, Math.round(length / 0.95));
    const wide = length / panes;
    for (let i = 0; i <= panes; i++) run.add(part(factory, 'ch3Cabinet', 0.05, h, 0.07, -length / 2 + i * wide, 0, 0));
    for (let i = 0; i < panes; i++) {
      const x = -length / 2 + (i + 0.5) * wide;
      const fate = r(10 + i);
      if (fate < 0.22) { // smashed out: splinters on both sides, a jagged strip left in the frame
        for (let k = 0; k < 16; k++) {
          const shard = part(factory, 'ch3Glass', 0.04 + 0.12 * r(100 + i * 20 + k), 0.004, 0.03 + 0.1 * r(400 + i * 20 + k),
            x + (r(700 + i * 20 + k) - 0.5) * wide * 1.3, 0.014, (r(1000 + i * 20 + k) - 0.5) * 1.8);
          shard.rotation.y = r(1300 + i * 20 + k) * 3;
          shard.castShadow = false;
          run.add(shard);
        }
        const stump = new THREE.Mesh(new THREE.PlaneGeometry(wide - 0.06, 0.25 + 0.3 * r(40 + i)), set.glass);
        stump.position.set(x, 0.08 + stump.geometry.parameters.height / 2, 0);
        run.add(stump);
        continue;
      }
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(wide - 0.06, h - 0.16), set.glass);
      pane.position.set(x, h / 2, 0);
      pane.receiveShadow = false;
      run.add(pane);
      const marksOn = (cell, w, tall, material, y, out) => {
        const front = decalQuad(cell, w, tall, material);
        front.rotation.y = Math.PI;
        front.position.set(x, y, -out);
        const back = decalQuad(cell, w, tall, material);
        back.position.set(x, y, out);
        run.add(front, back);
      };
      marksOn(DECAL.grime, wide - 0.08, 1.5, set.plain, 0.85, 0.006);
      if (fate < 0.62) marksOn(DECAL.cracks, wide * 1.1, wide * 1.1, set.plain, 0.8 + 1.4 * r(20 + i), 0.008);
      if (r(30 + i) < 0.3) marksOn(DECAL.hand, 0.28, 0.4, set.old, 1.2 + 0.2 * r(50 + i), 0.01);
    }
    if (alongZ) run.rotation.y = Math.PI / 2;
    const wall = new THREE.Group();
    wall.add(run);
    return wall;
  }
}
