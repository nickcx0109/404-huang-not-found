import * as THREE from 'three';
import { DECAL } from '../Ch3Decals.js';
import { mistTexture } from '../ch1/Weather.js';
import { Palette } from '../../Palette.js';
import { hash01, glowMaterial, glowing, animate, marks, onFloor, part, waver, DEG } from './Shared.js';

const SIDES = 14;

/** One ring or drum around the Y axis, placed by its bottom. */
function drum(material, radius, height, y, open) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, SIDES, 1, Boolean(open)), material);
  mesh.position.y = y + height / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const burnt = new WeakMap();

/**
 * The burnt drum's steel: soot, so fully rough (a smoother black still mirrors the flashlight and
 * reads as pale as clean steel), and seen from both sides, because a torn barrel shows its inside.
 */
function burntMaterial(factory) {
  let material = burnt.get(factory);
  if (!material) {
    material = factory.material('ch3BarrelBurnt').clone();
    material.name = 'ch3BarrelBurnt:both-sides';
    material.side = THREE.DoubleSide;
    material.roughness = 1;
    burnt.set(factory, material);
  }
  return material;
}

const smokes = new WeakMap();

/** Thin dark smoke, one material per PropFactory. */
function smokeMaterial(factory) {
  let material = smokes.get(factory);
  if (!material) {
    const color = typeof factory.greybox.ch3Smoke === 'string' ? factory.greybox.ch3Smoke : '#3c3f40';
    material = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(mistTexture()), color: Palette.color(color),
      transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide,
    });
    material.name = 'ch3:smoke';
    smokes.set(factory, material);
  }
  return material;
}

/** Ribs, rims and bungs that every state of the drum shares. `skin` is the material of the shell. */
function addDrum(barrel, factory, size, skin, open) {
  const radius = Math.min(size.w, size.d) / 2;
  const h = size.h;
  const band = factory.material('ch3BarrelBand');
  barrel.add(drum(skin, radius, h, 0, open));
  // Two rolled ribs and the rims at both ends: what makes a cylinder read as a steel drum.
  [0.3, 0.64].forEach((at) => barrel.add(drum(skin, radius * 1.045, h * 0.035, h * at)));
  barrel.add(drum(band, radius * 1.03, h * 0.035, 0));
  barrel.add(drum(band, radius * 1.03, h * 0.035, h * 0.965, open));
  return radius;
}

/** The fuel barrel in its three states: sound, smoking and burst. */
export class Barrels {
  /**
   * Rocket fuel barrel, the thing the players are looking for: a dull steel drum with a stripe and
   * a cap in the accent colour, which glow through the haze, and a hazard plate on its front (-Z).
   */
  static fuelBarrel(ctx) {
    const { factory, size } = ctx;
    const barrel = new THREE.Group();
    const radius = addDrum(barrel, factory, size, factory.material('ch3Barrel'));
    const h = size.h;
    const accent = factory.emitters.accentMaterial();
    const stripe = glowing(new THREE.CylinderGeometry(radius * 1.02, radius * 1.02, h * 0.14, SIDES, 1, true), accent);
    stripe.position.y = h * 0.47;
    barrel.add(stripe);
    const cap = glowing(new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, 0.02, 10), accent);
    cap.position.y = h + 0.011;
    barrel.add(cap);
    // Two bungs on the lid and the hazard diamond on the front.
    const band = factory.material('ch3BarrelBand');
    [[0.62, 0.05], [-0.6, 0.032]].forEach(([at, r]) => {
      const bung = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 8), band);
      bung.position.set(radius * at, h + 0.015, radius * 0.2);
      barrel.add(bung);
    });
    const plate = part(factory, 'ch3Hazard', radius * 0.5, radius * 0.5, 0.012, 0, 0, 0);
    plate.geometry.translate(0, -radius * 0.25, 0);
    plate.rotation.z = 45 * DEG;
    plate.position.set(0, h * 0.8, -radius * 1.0);
    barrel.add(plate);
    // Kept out of the static batch: with gameplay on, a barrel leaves its spot when a player lifts it
    // (FuelBarrelViews moves or hides this object).
    barrel.traverse((child) => { child.userData.dynamic = true; });
    return barrel;
  }

  /**
   * A barrel that has been in the fire and is still cooking: blackened, leaning, its lid blown off
   * and lying beside it, embers in its mouth and a thread of smoke rising. Scenery, not fuel.
   */
  static fuelBarrelSmoking(ctx) {
    const { factory, size, prop } = ctx;
    const barrel = new THREE.Group();
    const body = new THREE.Group();
    const radius = addDrum(body, factory, size, burntMaterial(factory), true);
    const h = size.h;
    const ember = glowMaterial(factory, 'ch3Ember', (time) => 0.55 + 0.45 * waver(time * 1.7));
    // Open at the top: what is still burning lies a hand below the rim.
    const mouth = glowing(new THREE.CylinderGeometry(radius * 0.97, radius * 0.97, 0.02, SIDES), ember);
    mouth.position.y = h * 0.84;
    body.add(mouth);
    // What is left of the stripe: a few patches where the paint still glows under the soot.
    for (let i = 0; i < 3; i++) {
      const turn = hash01(prop, 20 + i) * Math.PI * 2;
      const patch = glowing(new THREE.CylinderGeometry(radius * 1.02, radius * 1.02, h * 0.1, 3, 1, true, turn, 0.5), ember);
      patch.position.y = h * (0.42 + 0.08 * hash01(prop, 30 + i));
      body.add(patch);
    }
    body.rotation.z = (4 + 5 * hash01(prop, 1)) * DEG;
    barrel.add(body);

    const lid = drum(factory.material('ch3BarrelBand'), radius * 0.98, 0.03, 0);
    lid.position.set(radius * 2.1, 0.02, radius * (hash01(prop, 2) - 0.5) * 2);
    lid.rotation.x = 7 * DEG;
    barrel.add(lid);
    barrel.add(onFloor(DECAL.scorch, radius * 6, radius * 6, marks(factory).plain, 0, 0, hash01(prop, 3) * 6, 0.018));

    const smoke = smokeMaterial(factory);
    const puffs = [];
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), smoke);
      puff.rotation.y = i * 0.8 + hash01(prop, 4) * 3;
      puff.userData.dynamic = true;
      puff.renderOrder = 18;
      puffs.push(puff);
      barrel.add(puff);
    }
    const drift = hash01(prop, 5) - 0.5;
    animate(factory, (time) => puffs.forEach((puff, i) => {
      const rise = (time * 0.13 + i / 4) % 1;
      puff.position.set(drift * rise * 0.9, h + 0.1 + rise * 2.1, rise * 0.3);
      puff.scale.setScalar(0.35 + rise * 1.3);
    }));
    return barrel;
  }

  /**
   * A barrel that went up: the drum lies on its side along X (size.w is its length), split open
   * along the top with the steel peeled back, one end blown off and lying a step away, soot on the
   * floor around it. Nothing glows: there is nothing left to carry.
   */
  static fuelBarrelWrecked(ctx) {
    const { factory, size, prop } = ctx;
    const wreck = new THREE.Group();
    const length = size.w;
    const radius = Math.min(size.h, size.d) / 2;
    const steel = burntMaterial(factory);
    const band = factory.material('ch3BarrelBand');
    const lying = new THREE.Group();
    // The shell with a gap torn in it; the gap faces up and a little to the front.
    const gap = 1.5;
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, SIDES, 1, true, gap / 2, Math.PI * 2 - gap), steel);
    shell.castShadow = true;
    lying.add(shell);
    [-0.2, 0.18].forEach((at) => {
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.045, radius * 1.045, length * 0.035, SIDES, 1, true, gap / 2, Math.PI * 2 - gap), steel);
      rib.position.y = length * at;
      lying.add(rib);
    });
    const end = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.03, radius * 1.03, length * 0.04, SIDES), band);
    end.position.y = -length * 0.48;
    lying.add(end);
    // The steel beside the tear, curled outward.
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 3; i++) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(radius * (0.5 + 0.3 * hash01(prop, 10 + i + side)), length * 0.26, 0.012), steel);
        const turn = side * gap / 2;
        strip.position.set(Math.sin(turn) * radius * 1.25, (i - 1) * length * 0.3, Math.cos(turn) * radius * 1.25);
        strip.rotation.y = turn + side * (0.9 + 0.5 * hash01(prop, 20 + i + side));
        strip.castShadow = true;
        lying.add(strip);
      }
    });
    // Cylinder axis Y -> lying along X, tear turned up.
    lying.rotation.set(-Math.PI / 2 + 0.35, 0, Math.PI / 2, 'ZYX');
    lying.position.y = radius;
    wreck.add(lying);

    const lid = drum(band, radius * 1.0, 0.03, 0);
    lid.position.set(length * 0.95, 0.01, radius * (1.2 + hash01(prop, 2)));
    lid.rotation.z = -5 * DEG;
    wreck.add(lid);
    for (let i = 0; i < 5; i++) {
      const shard = part(factory, 'ch3Void', 0.06 + 0.12 * hash01(prop, 40 + i), 0.012, 0.05 + 0.1 * hash01(prop, 50 + i),
        (hash01(prop, 60 + i) - 0.5) * length * 2.4, 0.004, (hash01(prop, 70 + i) - 0.5) * length * 2);
      shard.rotation.y = hash01(prop, 80 + i) * 3;
      shard.castShadow = false;
      wreck.add(shard);
    }
    wreck.add(onFloor(DECAL.scorch, length * 3.4, length * 3.4, marks(factory).plain, 0, 0, hash01(prop, 3) * 6, 0.018));
    return wreck;
  }
}
