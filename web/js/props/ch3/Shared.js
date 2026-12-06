import * as THREE from 'three';
import { Palette } from '../../Palette.js';
import { decalQuad, markMaterial, lightMaterial, signTexture } from '../Ch3Decals.js';

// Helpers shared by the chapter 3 prop groups: box and tube parts, glow and light materials,
// floor and wall decals, flicker curves. Per-factory caches live here so every group reuses them.

/** Deterministic 0..1 number from a prop's position: a level looks the same on every load. */
export function hash01(prop, salt) {
  const s = Math.sin(prop.x * 127.1 + prop.z * 311.7 + salt * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

export const DEG = Math.PI / 180;

/** Factories whose surfaces already carry their roughness maps. */
const weathered = new WeakSet();

/**
 * Adds the roughness maps of this chapter's surfaces (palette greybox.surfaces.<key>.rough,
 * painted by art/textures/ch3/generate.py next to the colour texture), so a stain, a bare patch of
 * plaster or a metal rail answers the flashlight differently from the surface around it.
 *
 * PropFactory only knows colour textures. Until it learns about roughness maps this is done here,
 * once per factory, from the first chapter 3 prop that is built; with textures off (&models=0)
 * nothing happens. The load is also entered in the factory's list of pending textures so that a
 * screenshot waits for it; if that list is ever renamed the maps simply show up a moment later.
 */
export function weatherSurfaces(factory) {
  if (weathered.has(factory)) return;
  weathered.add(factory);
  const surfaces = factory.greybox.surfaces || {};
  Object.keys(surfaces).forEach((key) => {
    const spec = factory.surface(key);
    if (!spec || !/^[a-z0-9_]+$/.test(spec.rough || '')) return;
    const material = factory.material(key);
    const loaded = new Promise((resolve) => {
      const map = new THREE.TextureLoader().load(
        factory.texturesUrl + spec.rough + '.jpg',
        () => {
          material.roughnessMap = map;
          material.needsUpdate = true;
          resolve();
        },
        undefined,
        () => resolve() // missing file: the surface keeps one even roughness
      );
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = 8;
    });
    if (factory._textures instanceof Map) factory._textures.set('rough:' + spec.rough, { loaded });
  });
}

/**
 * Settings of a glowing emitter. When the level is viewed with a palette block that does not
 * define it (e.g. ?palette=blockout), it falls back to that block's accent colour, unlit.
 */
export function glowSpec(factory, key) {
  const spec = factory.greybox[key];
  if (spec && typeof spec.color === 'string') return spec;
  const accent = factory.emitters.accent;
  return { color: accent.color, intensity: accent.intensity, light: null };
}

/** Glowing materials of this chapter's emitters, one set per PropFactory. */
const glowMaterials = new WeakMap();

/**
 * Self-lit material for an emitter (palette greybox.<key>): brighter than 1, so it reads
 * through the haze and feeds the bloom. `levelAt(time)` (optional) animates its brightness.
 */
export function glowMaterial(factory, key, levelAt) {
  let cache = glowMaterials.get(factory);
  if (!cache) {
    cache = new Map();
    glowMaterials.set(factory, cache);
  }
  let material = cache.get(key);
  if (!material) {
    const spec = glowSpec(factory, key);
    const base = Palette.color(spec.color).multiplyScalar(spec.intensity);
    material = new THREE.MeshBasicMaterial({ color: base.clone() });
    material.name = 'glow:' + key;
    cache.set(key, material);
    if (levelAt) animate(factory, (time) => material.color.copy(base).multiplyScalar(levelAt(time)));
  }
  return material;
}

/** Point light of a warm emitter: reaches only a few metres. Null when the palette turns it off. */
export function warmLight(factory, key, levelAt) {
  const spec = glowSpec(factory, key);
  const cfg = spec.light;
  if (!cfg || !(cfg.intensity > 0)) return null;
  const light = new THREE.PointLight(Palette.color(spec.color), cfg.intensity, cfg.distance, cfg.decay);
  light.name = key + '-light';
  if (levelAt) animate(factory, (time) => { light.intensity = cfg.intensity * levelAt(time); });
  return light;
}

/**
 * Runs `step(time)` every frame together with the level's other emitters, so a still frame
 * (?shot=, fixed time) always shows the same state.
 */
export function animate(factory, step) {
  step(0);
  if (factory.emitters) factory.emitters.addAnimation(step);
}

/**
 * A glowing mesh: not part of the shadow pass. It can still be batched with the others of its
 * material, because flicker is animated on the shared material, not on the mesh.
 */
export function glowing(geometry, material) {
  return new THREE.Mesh(geometry, material);
}

/**
 * Where the next parts start on their tiling texture. Each prop sets it from its own position
 * (seedParts), so two desks side by side do not show the same stain in the same place.
 */
let partShift = 0;

export function seedParts(prop) {
  partShift = hash01(prop, 91);
}

/** Box part in a palette colour, placed by its bottom centre. A tiling surface repeats at real size. */
export function part(factory, colorKey, w, h, d, x, y, z) {
  const material = factory.material(colorKey);
  const mesh = factory.part(material, w, h, d, x, y, z);
  const metres = material.userData.metres;
  if (metres) {
    factory.constructor.tileBoxUVs(mesh.geometry, { w, h, d }, metres);
    const uv = mesh.geometry.attributes.uv;
    const du = partShift * 7.3 + x * 0.37;
    const dv = partShift * 3.1 + z * 0.53 + y * 0.29;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv);
  }
  return mesh;
}

/** Upright cylinder (mug, can, pot, bin) in a palette colour, placed by its bottom centre. */
export function tube(factory, colorKey, radius, height, x, y, z, sides) {
  const geometry = new THREE.CylinderGeometry(radius, radius, height, sides || 8);
  geometry.translate(0, height / 2, 0);
  const mesh = new THREE.Mesh(geometry, factory.material(colorKey));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Decal materials of this chapter, one set per PropFactory. */
const markSets = new WeakMap();

/**
 * old / faint: dried blood, dark and dull (faint for foot prints that are wearing off);
 * fresh: the one or two places where it is still red and wet enough to catch the flashlight;
 * plain: soot, bullet holes, cracked glass, dried water in their own colours.
 */
export function marks(factory) {
  let set = markSets.get(factory);
  if (!set) {
    const colour = (key, fallback) => Palette.color(typeof factory.greybox[key] === 'string' ? factory.greybox[key] : fallback);
    set = {
      old: markMaterial('blood-old', colour('ch3BloodOld', '#8a7470'), 0.95),
      faint: markMaterial('blood-faint', colour('ch3BloodOld', '#8a7470'), 0.95, 0.45),
      fresh: markMaterial('blood-fresh', colour('ch3BloodFresh', '#ffd9cf').multiplyScalar(1.3), 0.16),
      plain: markMaterial('plain', new THREE.Color(1, 1, 1), 0.9),
      lights: new Map(),
      signs: null,
    };
    markSets.set(factory, set);
  }
  return set;
}

/**
 * Faked light lying on a surface, in the colour of a palette emitter (greybox.<key>).
 * It costs no real light: the limit of four stays for the flashlight and the three lamps.
 */
export function lightOn(factory, key, strength, levelAt) {
  const set = marks(factory);
  const id = key + ':' + strength + (levelAt ? ':live' : '');
  let material = set.lights.get(id);
  if (!material) {
    const spec = glowSpec(factory, key);
    const base = Palette.color(spec.color).multiplyScalar(spec.intensity * strength);
    material = lightMaterial(id, base.clone());
    set.lights.set(id, material);
    if (levelAt) animate(factory, (time) => material.color.copy(base).multiplyScalar(levelAt(time)));
  }
  return material;
}

/** Material showing the sign image (company sign, whiteboard). */
export function signMaterial(factory) {
  const set = marks(factory);
  if (!set.signs) {
    set.signs = new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.6, metalness: 0 });
    set.signs.name = 'ch3:signs';
  }
  return set.signs;
}

/** Decal on the floor. With turn 0 the top of its image points to -Z; turn spins it (radians). */
export function onFloor(cell, w, d, material, x, z, turn, lift) {
  const quad = decalQuad(cell, w, d, material);
  if (material.isMeshBasicMaterial) {
    // Faked light: kept out of the batch and drawn after every mark, so it also falls on
    // the blood and stains lying in it instead of leaving them as black cut-outs.
    quad.userData.dynamic = true;
    quad.renderOrder = 10;
  }
  quad.rotation.set(-Math.PI / 2, 0, turn || 0);
  quad.position.set(x, lift, z);
  return quad;
}

/** Decal on a wall that lies in the prop's own plane and is seen from -Z; (x, y) is its centre. */
export function onWall(cell, w, h, material, x, y, out) {
  const quad = decalQuad(cell, w, h, material);
  quad.rotation.y = Math.PI;
  quad.position.set(x, y, -(out || 0.012));
  return quad;
}

/** A tube with a failing starter: mostly on, dipping, sometimes almost out. Never regular. */
export function flicker(time) {
  const n = Math.sin(time * 12.9) + Math.sin(time * 7.3 + 1.7) + Math.sin(time * 31.1 + 0.4);
  return n > 0.6 ? 1 : n > -0.5 ? 0.4 : 0.05;
}

/** A candle: small slow waver. */
export function waver(time) {
  return 0.82 + 0.12 * Math.sin(time * 5.1) + 0.06 * Math.sin(time * 17.3 + 1.1);
}

/** Stick between two points, for legs, bars and struts. */
export function stick(factory, colorKey, from, to, radius, sides) {
  const direction = new THREE.Vector3().subVectors(to, from);
  const length = direction.length();
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, length, sides || 5),
    factory.material(colorKey)
  );
  mesh.position.copy(from).addScaledVector(direction, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
