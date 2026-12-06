import * as THREE from 'three';
import { DECAL } from '../Ch3Decals.js';
import { Palette } from '../../Palette.js';
import { hash01, glowMaterial, glowing, lightOn, onFloor, part, stick, v3 } from './Shared.js';

/** Aircraft warning light: on for a moment every 1.6 s, never fully dark. */
const blink = (time) => ((time % 1.6) < 0.35 ? 1 : 0.12);

const washed = new WeakMap();

/**
 * A palette colour lit by the roof's searchlights: the same material with some of the
 * searchlight colour as its own glow. Without greybox.ch3Searchlight.wash it is the plain colour.
 * `share` is how much of the wash reaches it: 1 for what the lamps are aimed at, less for what
 * only stands near.
 */
function washedMaterial(factory, key, share = 1) {
  const spec = factory.greybox.ch3Searchlight;
  const base = factory.material(key);
  if (!spec || !(spec.wash > 0) || !base.emissive) return base;
  let cache = washed.get(factory);
  if (!cache) {
    cache = new Map();
    washed.set(factory, cache);
  }
  const id = key + ':' + share;
  let material = cache.get(id);
  if (!material) {
    material = base.clone();
    material.name = 'washed:' + id;
    material.emissive = Palette.color(spec.color).multiply(base.color).multiplyScalar(spec.wash * share);
    cache.set(id, material);
  }
  return material;
}

/** Two lamps that are never in step: on while two unrelated beats agree, dim otherwise. */
const chatter = (fast, slow) => (time) => (Math.sin(time * fast) + Math.sin(time * slow + 1.3) > 0.25 ? 1 : 0.18);

/** Server racks: height of one bay in metres, the share of racks without power, how strong the green on the floor in front of a running rack is, and how each kind of lamp behaves. */
const RACK = {
  pitch: 0.2,
  dead: 0.3,
  spill: 0.05,
  levels: {
    ch3Led: undefined,
    ch3LedBusy: chatter(23, 7.3),
    ch3LedBusyB: chatter(17, 5.1),
    ch3LedFault: (time) => ((time % 1.2) < 0.6 ? 1 : 0.1),
  },
};

/** Small lamps as one geometry: a quad facing -Z for every [x, y, z, width, height]. */
function lampQuads(lamps) {
  const positions = [];
  const normals = [];
  const uvs = [];
  lamps.forEach(([x, y, z, width, height]) => {
    const quad = new THREE.PlaneGeometry(width, height).toNonIndexed();
    quad.rotateY(Math.PI);
    quad.translate(x, y, z);
    positions.push(...quad.attributes.position.array);
    normals.push(...quad.attributes.normal.array);
    uvs.push(...quad.attributes.uv.array);
    quad.dispose();
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

/** The things the story is about: server rack, freight elevator, rocket, launch pad and cage (the fuel barrel is in Barrels.js). */
export class SetPieces {
  /**
   * Server rack, front toward -Z: a frame with two rails and a handle, the bays between them filled
   * with servers of slightly different depth (some bays are empty), a vent panel on the back.
   * About one rack in three has lost power. The others still run: every server shows a steady
   * power lamp and a few activity lamps that chatter, and now and then an amber fault lamp.
   * All lamps of one kind share one material, so 120 racks animate four colours, not 2000 meshes.
   */
  static serverRack(ctx) {
    const { factory, size, prop } = ctx;
    const { w, h, d } = size;
    const rack = new THREE.Group();
    const front = -d / 2;
    rack.add(factory.box(size, 'ch3Rack'));
    rack.add(part(factory, 'ch3RackTrim', w * 1.02, 0.05, d * 1.02, 0, h, 0));
    rack.add(part(factory, 'ch3RackTrim', w * 1.02, 0.07, d * 1.02, 0, 0, 0));
    rack.add(part(factory, 'ch3RackTrim', w * 0.86, h * 0.8, 0.02, 0, h * 0.1, d / 2));
    [-1, 1].forEach((side) => rack.add(part(factory, 'ch3RackTrim', 0.045, h - 0.14, 0.035, side * (w / 2 - 0.03), 0.07, front - 0.017)));
    rack.add(part(factory, 'ch3Rack', 0.02, 0.22, 0.03, w / 2 - 0.03, h * 0.5, front - 0.05));

    const live = hash01(prop, 3) >= RACK.dead;
    const lamps = { ch3Led: [], ch3LedBusy: [], ch3LedBusyB: [], ch3LedFault: [] };
    const slots = Math.floor((h - 0.2) / RACK.pitch);
    const unitW = w - 0.14;
    for (let i = 0; i < slots; i++) {
      const roll = hash01(prop, 10 + i);
      if (roll < 0.16) continue; // an empty bay
      const y = 0.1 + i * RACK.pitch;
      const proud = 0.012 + 0.02 * hash01(prop, 40 + i);
      rack.add(part(factory, 'ch3RackUnit', unitW, RACK.pitch - 0.03, proud, 0, y, front - proud / 2));
      rack.add(part(factory, 'ch3Rack', unitW * 0.55, 0.035, 0.006, unitW * 0.16, y + 0.03, front - proud - 0.003));
      if (!live) continue;
      const z = front - proud - 0.004;
      const first = -unitW / 2 + 0.04;
      lamps.ch3Led.push([first, y + 0.12, z, 0.024, 0.016]);
      const busy = roll > 0.55 ? lamps.ch3LedBusy : lamps.ch3LedBusyB;
      const count = 2 + Math.floor(hash01(prop, 60 + i) * 4);
      for (let k = 1; k <= count; k++) busy.push([first + 0.045 * k, y + 0.12, z, 0.018, 0.014]);
      if (hash01(prop, 80 + i) < 0.07) lamps.ch3LedFault.push([first, y + 0.07, z, 0.024, 0.016]);
    }
    Object.keys(lamps).forEach((key) => {
      if (lamps[key].length > 0) rack.add(glowing(lampQuads(lamps[key]), glowMaterial(factory, key, RACK.levels[key])));
    });
    // What the lamps of a running rack throw on the floor in front of it. One rack is barely
    // there; a row of them turns the aisle green. Faked: the racks carry no light.
    if (live && RACK.spill > 0) {
      rack.add(onFloor(DECAL.glow, w * 2.6, 2.2, lightOn(factory, 'ch3Led', RACK.spill), 0, front - 0.7, 0, 0.021 - (prop.y || 0)));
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

    // What makes it a goods lift: a chevron strip under the lintel, bumper rails at trolley height
    // along both walls, the guide rails on the back wall, and one tube in the roof that still
    // gives a little light, so the open car can be told from a dark doorway.
    lift.add(part(factory, 'ch3Hazard', w - t * 2, 0.09, 0.02, 0, h * 0.82 - 0.09, -d / 2 - 0.012));
    [-1, 1].forEach((side) => {
      lift.add(part(factory, 'ch3LiftLeaf', 0.04, 0.12, d - t - 0.5, side * (w / 2 - t - 0.02), 0.85, 0.1));
      lift.add(part(factory, 'ch3LiftDark', 0.07, h - t - 0.1, 0.05, side * w * 0.28, 0.05, d / 2 - t - 0.025));
    });
    const tube = glowing(new THREE.BoxGeometry(w * 0.34, 0.03, 0.14), glowMaterial(factory, 'ch3TubeFaint'));
    tube.position.set(0, h - t - 0.02, 0);
    lift.add(tube);
    // Floor indicator over the door: a dark window with one lit bar.
    lift.add(part(factory, 'ch3LiftDark', 0.5, 0.16, 0.03, 0, h * 0.9, -d / 2 - 0.015));
    const bar = glowing(new THREE.BoxGeometry(0.16, 0.05, 0.02), factory.emitters.screenMaterial());
    bar.position.set(-0.12, h * 0.9 + 0.08, -d / 2 - 0.035);
    lift.add(bar);

    // Call panel on the right door post: where the "3/10" barrel count will be shown.
    lift.add(part(factory, 'ch3LiftDark', 0.34, 0.5, 0.06, w / 2 - 0.32, 1.1, -d / 2 - 0.03));
    const screen = glowing(new THREE.BoxGeometry(0.22, 0.14, 0.02), factory.emitters.screenMaterial());
    screen.position.set(w / 2 - 0.32, 1.44, -d / 2 - 0.07);
    lift.add(screen);
    return lift;
  }

  /**
   * The rocket: engine skirt, a wide first stage with roll-pattern panels, a dark interstage, a
   * slimmer upper stage with the crew hatch (toward the service tower, -X), an ogive nose and a
   * blinking beacon on its tip. Four swept fins. The pale skin is washed by the searchlights
   * (palette greybox.ch3Searchlight.wash): a faked light, so the roof keeps its four real ones.
   */
  static rocket(ctx) {
    const { factory, size } = ctx;
    const r = Math.min(size.w, size.d) / 2;
    const h = size.h;
    const rocket = new THREE.Group();
    const skin = washedMaterial(factory, 'ch3Rocket');
    const dark = factory.material('ch3RocketDark');
    const lathe = (profile, material) => {
      const mesh = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 16), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };
    const upper = r * 0.84;
    rocket.add(lathe([[r * 0.7, 0], [r * 0.97, h * 0.055], [r, h * 0.07]], dark));
    rocket.add(lathe([[r, h * 0.07], [r, h * 0.5]], skin));
    rocket.add(lathe([[r * 1.02, h * 0.5], [r * 1.02, h * 0.53], [upper * 1.02, h * 0.56]], dark));
    rocket.add(lathe([[upper, h * 0.56], [upper, h * 0.77]], skin));
    const nose = [];
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      nose.push([upper * Math.pow(Math.cos(t * Math.PI / 2), 0.75) + 0.03 * (1 - t), h * (0.77 + 0.2 * t)]);
    }
    rocket.add(lathe(nose, skin));
    rocket.add(lathe([[upper * 1.015, h * 0.765], [upper * 1.015, h * 0.778]], dark));
    rocket.add(lathe([[0.09, h * 0.965], [0.03, h * 0.975], [0.02, h]], dark));

    // Company colours: one broad band under the interstage, one thin one under the nose.
    const band = factory.material('ch3RocketBand');
    rocket.add(lathe([[r * 1.012, h * 0.44], [r * 1.012, h * 0.475]], band));
    rocket.add(lathe([[upper * 1.012, h * 0.735], [upper * 1.012, h * 0.748]], band));
    // Roll pattern: two opposite dark quarters low on the first stage.
    [0, Math.PI].forEach((start) => {
      const panel = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.008, r * 1.008, h * 0.13, 6, 1, true, start + Math.PI / 4, Math.PI / 2), dark);
      panel.position.y = h * 0.165;
      rocket.add(panel);
    });
    // Cable raceways up the first stage, front and back.
    [-1, 1].forEach((side) => rocket.add(part(factory, 'ch3RocketDark', 0.16, h * 0.4, 0.09, 0, h * 0.09, side * r * 1.0)));

    // Crew hatch on the tower side: a dark frame, the door, and a window with the cabin light on.
    const hatchY = h * 0.615;
    rocket.add(part(factory, 'ch3RocketDark', 0.1, 1.7, 1.1, -upper * 0.99, hatchY, 0));
    const window_ = glowing(new THREE.BoxGeometry(0.04, 0.34, 0.34), glowMaterial(factory, 'ch3LiftLamp'));
    window_.position.set(-upper * 0.99 - 0.06, hatchY + 1.15, 0);
    rocket.add(window_);
    [-1, 1].forEach((side) => {
      const port = glowing(new THREE.BoxGeometry(0.3, 0.3, 0.04), glowMaterial(factory, 'ch3LiftLamp'));
      port.position.set(0, h * 0.71, side * (upper + 0.005));
      rocket.add(port);
    });

    // Fins: swept back, thick at the root.
    const outline = new THREE.Shape();
    outline.moveTo(0, h * 0.25);
    outline.lineTo(0, h * 0.04);
    outline.lineTo(r * 0.8, 0);
    outline.lineTo(r * 0.8, h * 0.075);
    outline.closePath();
    for (let i = 0; i < 4; i++) {
      const geometry = new THREE.ExtrudeGeometry(outline, { depth: 0.14, bevelEnabled: false });
      geometry.translate(r * 0.97, 0, -0.07);
      const fin = new THREE.Mesh(geometry, dark);
      fin.rotation.y = (i / 4) * Math.PI * 2 + Math.PI / 4;
      fin.castShadow = true;
      rocket.add(fin);
    }

    const beacon = glowing(new THREE.BoxGeometry(0.12, 0.12, 0.12), glowMaterial(factory, 'ch3Beacon', blink));
    beacon.position.y = h + 0.04;
    rocket.add(beacon);
    return rocket;
  }

  /**
   * Launch pad: a low eight-sided deck with a hazard ring and a lamp at each corner, clamps
   * holding the rocket down, and a service tower on its left (-X): a gangway to the crew hatch,
   * a fuel line sagging to the first stage, a beacon on top.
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
    pad.add(disc(radius * 0.3, 0.05, 'ch3RocketDark', 0.37));

    const lamp = glowMaterial(factory, 'ch3Lamp');
    for (let i = 0; i < 8; i++) {
      const turn = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const at = v3(Math.sin(turn) * radius * 0.93, 0.35, Math.cos(turn) * radius * 0.93);
      pad.add(part(factory, 'ch3RocketDark', 0.22, 0.1, 0.22, at.x, at.y, at.z));
      const bulb = glowing(new THREE.BoxGeometry(0.12, 0.06, 0.12), lamp);
      bulb.position.set(at.x, at.y + 0.13, at.z);
      pad.add(bulb);
    }
    // Hold-down clamps round the engine skirt, between the fins.
    for (let i = 0; i < 4; i++) {
      const turn = (i / 4) * Math.PI * 2;
      const clamp = part(factory, 'ch3RocketDark', 0.5, 0.75, 0.8, 0, 0, 0);
      clamp.position.set(Math.sin(turn) * radius * 0.3, 0.4, Math.cos(turn) * radius * 0.3);
      clamp.rotation.y = turn;
      pad.add(clamp);
    }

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
    // Gangway to the hatch: a deck with a rail each side.
    const gangY = towerHeight * 0.685;
    const gangTo = -radius * 0.2;
    pad.add(part(factory, 'ch3RocketDark', gangTo - (towerX + 0.7), 0.08, 0.9, (towerX + 0.7 + gangTo) / 2, gangY, 0));
    [-1, 1].forEach((side) => {
      pad.add(stick(factory, 'ch3RocketDark', v3(towerX + 0.7, gangY + 1, side * 0.43), v3(gangTo, gangY + 1, side * 0.43), 0.03, 4));
      pad.add(stick(factory, 'ch3RocketDark', v3(gangTo, gangY, side * 0.43), v3(gangTo, gangY + 1, side * 0.43), 0.03, 4));
    });
    // Fuel line: from the tower, sagging, to the first stage.
    const hose = [v3(towerX + 0.7, towerHeight * 0.36, 0.5), v3(towerX + 1.7, towerHeight * 0.3, 0.45), v3(-radius * 0.3, towerHeight * 0.29, 0.3), v3(-radius * 0.225, towerHeight * 0.31, 0.2)];
    for (let i = 1; i < hose.length; i++) pad.add(stick(factory, 'ch3Hazard', hose[i - 1], hose[i], 0.07, 5));

    pad.add(part(factory, 'ch3RocketDark', 1.7, 0.1, 1.7, towerX, towerHeight, 0));
    const beacon = glowing(new THREE.BoxGeometry(0.2, 0.2, 0.2), glowMaterial(factory, 'ch3Beacon', blink));
    beacon.position.set(towerX, towerHeight + 0.2, 0);
    pad.add(beacon);
    return pad;
  }

  /**
   * The cage Huang is kept in: a welded frame on a skid base (corner posts, a ring at the top and
   * one at the waist), round bars all the way around, a plate roof, and on the front (-Z) a door
   * with hinges and a lock box whose lamp shows red. The frame takes a little of the searchlights'
   * wash (no lamp is aimed at it), enough to find the cage from across the roof.
   */
  static cage(ctx) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const cage = new THREE.Group();
    const frame = washedMaterial(factory, 'ch3CageFrame', 0.3);
    const beam = (bw, bh, bd, x, y, z) => cage.add(factory.part(frame, bw, bh, bd, x, y, z));
    const post = 0.09;
    beam(w, 0.1, d, 0, 0, 0);
    cage.add(part(factory, 'ch3Cage', w - 0.04, 0.03, d - 0.04, 0, h - 0.03, 0));
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => beam(post, h, post, sx * (w / 2 - post / 2), 0, sz * (d / 2 - post / 2))));
    const ring = (y, thick) => [-1, 1].forEach((side) => {
      beam(w, thick, post * 0.7, 0, y, side * (d / 2 - post / 2));
      beam(post * 0.7, thick, d, side * (w / 2 - post / 2), y, 0);
    });
    ring(h - 0.09, 0.09);
    ring(h * 0.5, 0.05);

    const bars = (along, fixed, isX) => {
      const count = Math.max(4, Math.round(along * 5));
      for (let i = 1; i < count; i++) {
        const at = -along / 2 + (along * i) / count;
        const x = isX ? at : fixed;
        const z = isX ? fixed : at;
        cage.add(stick(factory, 'ch3Cage', v3(x, 0.1, z), v3(x, h - 0.09, z), 0.02, 5));
      }
    };
    bars(w - post * 2, -d / 2 + post / 2, true);
    bars(w - post * 2, d / 2 - post / 2, true);
    bars(d - post * 2, -w / 2 + post / 2, false);
    bars(d - post * 2, w / 2 - post / 2, false);

    // Door: two stiles in front of the bars, three hinges on the left one, the lock on the right.
    const front = -d / 2 - 0.02;
    const half = Math.min(0.42, w * 0.26);
    [-1, 1].forEach((side) => beam(0.05, h - 0.26, 0.05, side * half, 0.12, front));
    beam(half * 2, 0.05, 0.05, 0, h - 0.19, front);
    beam(half * 2, 0.05, 0.05, 0, 0.12, front);
    [0.22, 0.5, 0.78].forEach((at) => cage.add(part(factory, 'ch3Cage', 0.07, 0.1, 0.07, -half - 0.03, h * at, front)));
    beam(0.16, 0.24, 0.09, half + 0.02, h * 0.44, front - 0.02);
    cage.add(part(factory, 'ch3Hazard', 0.08, 0.1, 0.04, half + 0.02, h * 0.44 - 0.11, front - 0.05));
    const lamp = glowing(new THREE.BoxGeometry(0.035, 0.035, 0.02), glowMaterial(factory, 'ch3Locked'));
    lamp.position.set(half + 0.02, h * 0.44 + 0.19, front - 0.07);
    cage.add(lamp);
    return cage;
  }
}
