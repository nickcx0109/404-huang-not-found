import * as THREE from 'three';
import { Palette } from '../../Palette.js';

/** Deterministic 0..1 number from a prop's position: a level looks the same on every load. */
export function hash01(prop, salt) {
  const s = Math.sin(prop.x * 127.1 + prop.z * 311.7 + salt * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

export const DEG = Math.PI / 180;

/** Small repeatable random generator (mulberry32): returns a function giving numbers in [0, 1). */
export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smoothstep = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Smooth noise 0..1 that wraps around at the edges of a width x height image. */
function wrapNoise(width, height, cellsX, cellsY, rnd) {
  const lattice = new Float32Array(cellsX * cellsY);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rnd();
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const fy = (y / height) * cellsY;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    const row0 = (y0 % cellsY) * cellsX;
    const row1 = ((y0 + 1) % cellsY) * cellsX;
    for (let x = 0; x < width; x++) {
      const fx = (x / width) * cellsX;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const a = x0 % cellsX;
      const b = (x0 + 1) % cellsX;
      const top = lattice[row0 + a] + (lattice[row0 + b] - lattice[row0 + a]) * sx;
      const bottom = lattice[row1 + a] + (lattice[row1 + b] - lattice[row1 + a]) * sx;
      out[y * width + x] = top + (bottom - top) * sy;
    }
  }
  return out;
}

/** Several layers of wrapping noise added up, 0..1: broad shapes with finer and finer detail. */
export function cloud(width, height, cellsX, cellsY, octaves, seed) {
  const rnd = seeded(seed);
  const total = new Float32Array(width * height);
  let weight = 1;
  let sum = 0;
  for (let octave = 0; octave < octaves; octave++) {
    const layer = wrapNoise(width, height, cellsX << octave, cellsY << octave, rnd);
    for (let i = 0; i < total.length; i++) total[i] += layer[i] * weight;
    sum += weight;
    weight *= 0.5;
  }
  for (let i = 0; i < total.length; i++) total[i] /= sum;
  return total;
}

export function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function colourTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.encoding = THREE.sRGBEncoding;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export function dataTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** Painted images, built once and shared by every material that uses them. */
const painted = new Map();
export function paintedOnce(name, paint) {
  if (!painted.has(name)) painted.set(name, paint());
  return painted.get(name);
}

/**
 * What a wet surface mirrors: not the real scene (too expensive), only a small picture of it:
 * fog above, darker woods at the horizon, a hint of warm lamps low down.
 */
function skyTexture() {
  return paintedOnce('sky', () => {
    const canvas = makeCanvas(256, 128);
    const g = canvas.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, 128);
    sky.addColorStop(0, '#56635f');
    sky.addColorStop(0.42, '#465350');
    sky.addColorStop(0.5, '#1c2422');
    sky.addColorStop(1, '#070908');
    g.fillStyle = sky;
    g.fillRect(0, 0, 256, 128);
    [[40, '#ffb060'], [150, '#ff9a50'], [215, '#ffcf8a']].forEach(([x, colour]) => {
      const lamp = g.createRadialGradient(x, 60, 0, x, 60, 9);
      lamp.addColorStop(0, colour);
      lamp.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = lamp;
      g.globalAlpha = 0.5;
      g.fillRect(x - 9, 51, 18, 18);
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.mapping = THREE.EquirectangularReflectionMapping;
    return texture;
  });
}

/** Materials of this chapter that are built from painted textures, one set per PropFactory. */
const wetSets = new WeakMap();
export function wetSet(factory) {
  if (!wetSets.has(factory)) wetSets.set(factory, new Map());
  return wetSets.get(factory);
}

/** Palette colour that only tints a painted texture (white leaves it as painted). */
export function tint(factory, key) {
  return Palette.color(typeof factory.greybox[key] === 'string' ? factory.greybox[key] : '#ffffff');
}

/**
 * A rain-wet surface: colour and roughness from painted textures, and a faint mirror image of
 * the foggy sky that gets sharper where the roughness map says "water".
 */
export function wetMaterial(factory, name, make) {
  const set = wetSet(factory);
  if (!set.has(name)) {
    const options = make();
    const material = new THREE.MeshStandardMaterial(Object.assign({
      roughness: 1, metalness: 0, envMap: skyTexture(), envMapIntensity: 0.5,
    }, options));
    material.name = 'ch1:' + name;
    set.set(name, material);
  }
  return set.get(name);
}

/** Many copies of one small shape (leaves, stones, twigs) drawn in a single call. */
export function scatter(geometry, material, count, place) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    place(dummy, i);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false; // its bounds are those of one copy; the copies are everywhere
  mesh.receiveShadow = true;
  return mesh;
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

/** Box part in a palette colour, placed by its bottom centre. */
export function part(factory, colorKey, w, h, d, x, y, z) {
  return factory.part(factory.material(colorKey), w, h, d, x, y, z);
}

/** Stick between two points, for logs, poles and wires. */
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
