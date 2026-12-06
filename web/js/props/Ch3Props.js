import * as THREE from 'three';
import { PropSet } from './PropSet.js';
import { hash01, glowMaterial, glowing, part, stick, v3 } from './ch3/Shared.js';
import { OfficeFurniture } from './ch3/OfficeFurniture.js';
import { OfficeFixtures } from './ch3/OfficeFixtures.js';
import { Wreckage } from './ch3/Wreckage.js';
import { Stains } from './ch3/Stains.js';
import { Lighting } from './ch3/Lighting.js';
import { Camp } from './ch3/Camp.js';
import { Building } from './ch3/Building.js';

// Ch3Props: greybox stand-ins for chapter 3 (the blacked-out office tower, server room and
// rooftop launch pad).
// Same contract as CommonProps.js: each builder gets { prop, size, factory } and returns an
// Object3D around the origin — metres, +Y up, front toward -Z, origin at bottom centre.
// Colours come from the palette (factory.material('key') reads greybox.<key>, defined in
// art/style/chapters/ch3.json). A name may only be registered by one file.
//
// Glow in this chapter: fuel barrels wear the accent colour, emergency lamps use the alarm
// colour, and the two warm lights (campfire, work lamp) plus the rack LEDs are the palette's
// greybox.ch3Fire / ch3Lamp / ch3Led.
//
// Chapter 3 files only; shared stand-ins belong in CommonProps.js.

export class Ch3Props extends PropSet {
  static id = 'ch3';

  static builders = {
    fuel_barrel: Ch3Props.fuelBarrel,
    server_rack: Ch3Props.serverRack,
    freight_elevator: Ch3Props.freightElevator,
    rocket: Ch3Props.rocket,
    launch_pad: Ch3Props.launchPad,
    cage: Ch3Props.cage,
    ch3_ceiling: Building.ceiling,
    ch3_ceiling_lamp: Lighting.ceilingLamp,
    ch3_desk: OfficeFurniture.desk,
    ch3_chair: OfficeFurniture.chair,
    ch3_partition: OfficeFurniture.partition,
    ch3_cabinet: OfficeFurniture.cabinet,
    ch3_papers: Wreckage.papers,
    ch3_debris: Wreckage.debris,
    ch3_campfire: Camp.campfire,
    ch3_emergency_light: Lighting.emergencyLight,
    ch3_work_lamp: Lighting.workLamp,
    ch3_vent: Building.vent,
    ch3_parapet: Building.parapet,
    ch3_stairs: Building.stairs,
    ch3_stair_hole: Building.stairHole,
    ch3_blood_pool: Stains.bloodPool,
    ch3_blood_trail: Stains.bloodTrail,
    ch3_blood_smear: Stains.bloodSmear,
    ch3_desk_flipped: OfficeFurniture.deskFlipped,
    ch3_partition_broken: OfficeFurniture.partitionBroken,
    ch3_ceiling_fallen: Wreckage.ceilingFallen,
    ch3_cables: Wreckage.cables,
    ch3_rubble: Wreckage.rubble,
    ch3_glass: Wreckage.glass,
    ch3_boards: Wreckage.boards,
    ch3_barricade: Wreckage.barricade,
    ch3_exit_sign: Lighting.exitSign,
    ch3_window: Building.window,
    ch3_tile_floor: Building.tileFloor,
    ch3_scorch: Stains.scorch,
    ch3_bullet_holes: Stains.bulletHoles,
    ch3_copier: OfficeFixtures.copier,
    ch3_vending: OfficeFixtures.vending,
    ch3_water_cooler: OfficeFixtures.waterCooler,
    ch3_sofa: OfficeFurniture.sofa,
    ch3_whiteboard: OfficeFixtures.whiteboard,
    ch3_logo_wall: OfficeFixtures.logoWall,
    ch3_clock: OfficeFixtures.clock,
    ch3_camp: Camp.camp,
    ch3_box_pile: Wreckage.boxPile,
    ch3_door_broken: Wreckage.doorBroken,
    ch3_extinguisher: OfficeFixtures.extinguisher,
    ch3_trash: Wreckage.trash,
    ch3_glass_wall: Building.glassWall,
    ch3_tape: Wreckage.tape,
  };

  /**
   * Rocket fuel barrel, the thing the players are looking for: a dull drum with a band and
   * a lid in the accent colour, which glow through the haze.
   */
  static fuelBarrel(ctx) {
    const { factory, size } = ctx;
    const radius = Math.min(size.w, size.d) / 2;
    const barrel = new THREE.Group();
    barrel.add(factory.cylinder(size, 'ch3Barrel', 12));
    [0.22, 0.7].forEach((at) => {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.04, radius * 1.04, size.h * 0.05, 12),
        factory.material('ch3BarrelBand')
      );
      band.position.y = size.h * at;
      band.castShadow = true;
      barrel.add(band);
    });
    const accent = factory.emitters.accentMaterial();
    const stripe = glowing(new THREE.CylinderGeometry(radius * 1.03, radius * 1.03, size.h * 0.14, 12, 1, true), accent);
    stripe.position.y = size.h * 0.46;
    barrel.add(stripe);
    const lid = glowing(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, 0.02, 10), accent);
    lid.position.y = size.h + 0.011;
    barrel.add(lid);
    // Kept out of the static batch: with gameplay on, a barrel leaves its spot when a player lifts it
    // (FuelBarrelViews moves or hides this object).
    barrel.traverse((part) => { part.userData.dynamic = true; });
    return barrel;
  }

  /** Server rack, dead except for a few status LEDs on its front (-Z). */
  static serverRack(ctx) {
    const { factory, size, prop } = ctx;
    const { w, h, d } = size;
    const rack = new THREE.Group();
    rack.add(factory.box(size, 'ch3Rack'));
    rack.add(part(factory, 'ch3RackTrim', w * 1.02, 0.06, d * 1.02, 0, h, 0));
    rack.add(part(factory, 'ch3RackTrim', w * 0.9, h * 0.9, 0.03, 0, h * 0.05, -d / 2 - 0.015));
    const led = glowMaterial(factory, 'ch3Led');
    const rows = Math.max(3, Math.floor(h / 0.3));
    for (let i = 0; i < rows; i++) {
      if (hash01(prop, 10 + i) < 0.62) continue;
      const lamp = glowing(new THREE.BoxGeometry(0.035, 0.02, 0.02), led);
      lamp.position.set((hash01(prop, 30 + i) - 0.5) * w * 0.7, h * 0.12 + (i / rows) * h * 0.8, -d / 2 - 0.04);
      rack.add(lamp);
    }
    return rack;
  }

  /**
   * Freight lift standing open: back and side walls, a lintel, doors slid aside, a hazard
   * strip on the sill and a call panel whose little screen still glows. It carries the fuel
   * barrels from the ground floor to the roof; people take the stairs. Opening toward -Z.
   */
  static freightElevator(ctx) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const lift = new THREE.Group();
    const t = 0.14;
    lift.add(part(factory, 'ch3Lift', w, h, t, 0, 0, d / 2 - t / 2));
    [-1, 1].forEach((side) => {
      lift.add(part(factory, 'ch3Lift', t, h, d, side * (w / 2 - t / 2), 0, 0));
      // Door leaves pushed back into the walls, leaving the middle open.
      lift.add(part(factory, 'ch3LiftDark', w * 0.16, h * 0.82, 0.07, side * (w / 2 - w * 0.08 - t), 0, -d / 2 + 0.06));
    });
    lift.add(part(factory, 'ch3Lift', w, h * 0.18, t * 1.5, 0, h * 0.82, -d / 2 + t * 0.75));
    lift.add(part(factory, 'ch3Lift', w, t, d, 0, h - t, 0));
    lift.add(part(factory, 'ch3LiftDark', w - t * 2, 0.03, d - t, 0, 0.005, 0));
    lift.add(part(factory, 'ch3Hazard', w * 0.66, 0.035, 0.28, 0, 0.006, -d / 2 + 0.16));

    // Mesh gate folded against the left wall.
    for (let i = 0; i < 7; i++) {
      const z = -d / 2 + 0.5 + i * 0.13;
      lift.add(stick(factory, 'ch3LiftDark', v3(-w / 2 + t + 0.06, 0.05, z), v3(-w / 2 + t + 0.06, h * 0.8, z), 0.015, 4));
    }

    // Call panel on the right door post: where the "3/10" barrel count will be shown.
    lift.add(part(factory, 'ch3LiftDark', 0.34, 0.5, 0.06, w / 2 - 0.32, 1.1, -d / 2 - 0.03));
    const screen = glowing(new THREE.BoxGeometry(0.22, 0.14, 0.02), factory.emitters.screenMaterial());
    screen.position.set(w / 2 - 0.32, 1.44, -d / 2 - 0.07);
    lift.add(screen);
    return lift;
  }

  /** The rocket: a tall body with a nose cone, dark bands, four fins and an engine bell. */
  static rocket(ctx) {
    const { factory, size } = ctx;
    const radius = Math.min(size.w, size.d) / 2;
    const h = size.h;
    const rocket = new THREE.Group();
    const cylinder = (rTop, rBottom, height, key, y, sides) => {
      const geometry = new THREE.CylinderGeometry(rTop, rBottom, height, sides || 14);
      geometry.translate(0, height / 2, 0);
      const mesh = new THREE.Mesh(geometry, factory.material(key));
      mesh.position.y = y;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };
    rocket.add(cylinder(radius * 0.55, radius * 0.8, h * 0.07, 'ch3RocketDark', 0));
    rocket.add(cylinder(radius, radius, h * 0.66, 'ch3Rocket', h * 0.07));
    rocket.add(cylinder(radius * 1.06, radius * 1.06, h * 0.035, 'ch3RocketDark', h * 0.3));
    rocket.add(cylinder(radius * 1.06, radius * 1.06, h * 0.035, 'ch3RocketDark', h * 0.56));
    rocket.add(cylinder(0.02, radius, h * 0.27, 'ch3Rocket', h * 0.73));
    for (let i = 0; i < 4; i++) {
      const turn = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const fin = part(factory, 'ch3RocketDark', 0.1, h * 0.2, radius * 1.1, 0, 0, 0);
      fin.position.set(Math.sin(turn) * radius * 1.35, h * 0.07, Math.cos(turn) * radius * 1.35);
      fin.rotation.y = turn;
      rocket.add(fin);
    }
    return rocket;
  }

  /**
   * Launch pad: a low eight-sided deck with a hazard ring, and a service tower on its left
   * (-X) with an arm reaching toward the rocket in the middle.
   */
  static launchPad(ctx) {
    const { factory, size } = ctx;
    const radius = Math.min(size.w, size.d) / 2;
    const pad = new THREE.Group();
    const disc = (r, height, key, y) => {
      const geometry = new THREE.CylinderGeometry(r, r * 1.03, height, 8);
      geometry.translate(0, height / 2, 0);
      const mesh = new THREE.Mesh(geometry, factory.material(key));
      mesh.position.y = y;
      mesh.rotation.y = Math.PI / 8;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      return mesh;
    };
    pad.add(disc(radius, 0.35, 'ch3Pad', 0));
    pad.add(disc(radius * 0.78, 0.03, 'ch3Hazard', 0.35));
    pad.add(disc(radius * 0.7, 0.04, 'ch3Pad', 0.36));

    const towerX = -radius * 0.82;
    const towerHeight = size.h;
    [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]].forEach(([x, z]) => {
      pad.add(stick(factory, 'ch3RocketDark', v3(towerX + x, 0.35, z), v3(towerX + x, towerHeight, z), 0.07, 4));
    });
    for (let y = 2.4; y < towerHeight; y += 2.6) {
      pad.add(part(factory, 'ch3RocketDark', 1.6, 0.08, 1.6, towerX, y, 0));
      pad.add(stick(factory, 'ch3RocketDark', v3(towerX - 0.7, y - 2.2, 0.7), v3(towerX + 0.7, y, 0.7), 0.035, 4));
      pad.add(stick(factory, 'ch3RocketDark', v3(towerX + 0.7, y - 2.2, -0.7), v3(towerX - 0.7, y, -0.7), 0.035, 4));
    }
    pad.add(stick(factory, 'ch3RocketDark', v3(towerX + 0.7, towerHeight * 0.62, 0), v3(-radius * 0.24, towerHeight * 0.6, 0), 0.09, 5));
    return pad;
  }

  /** Steel cage, big enough for one person: bars all round and a flat roof. */
  static cage(ctx) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const cage = new THREE.Group();
    cage.add(part(factory, 'ch3Cage', w, 0.08, d, 0, 0, 0));
    cage.add(part(factory, 'ch3Cage', w, 0.08, d, 0, h - 0.08, 0));
    const bars = (count, along, fixed, isX) => {
      for (let i = 0; i <= count; i++) {
        const at = -along / 2 + (along * i) / count;
        const x = isX ? at : fixed;
        const z = isX ? fixed : at;
        cage.add(stick(factory, 'ch3Cage', v3(x, 0.08, z), v3(x, h - 0.08, z), 0.022, 4));
      }
    };
    const perMetre = 5;
    bars(Math.max(4, Math.round(w * perMetre)), w - 0.06, -d / 2 + 0.03, true);
    bars(Math.max(4, Math.round(w * perMetre)), w - 0.06, d / 2 - 0.03, true);
    bars(Math.max(4, Math.round(d * perMetre)), d - 0.06, -w / 2 + 0.03, false);
    bars(Math.max(4, Math.round(d * perMetre)), d - 0.06, w / 2 - 0.03, false);
    return cage;
  }

  // ---- wreckage: what the building looks like after it was overrun ----------------------

}
