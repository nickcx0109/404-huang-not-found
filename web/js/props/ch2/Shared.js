import * as THREE from 'three';
import { Palette } from '../../Palette.js';

// Small helpers shared by the chapter 2 builders in this folder (the car park in front of the
// MVIDIA gate). Chapter 2 files only.

const caches = new WeakMap();

/** One object per PropFactory and name: materials and textures shared by every prop of the level. */
export function shared(factory, name, make) {
  let cache = caches.get(factory);
  if (!cache) {
    cache = new Map();
    caches.set(factory, cache);
  }
  if (!cache.has(name)) cache.set(name, make());
  return cache.get(name);
}

/** Settings of a glow in the palette (greybox.<key>: { color, intensity, ... }), or a dim fallback. */
export function glowSpec(factory, key) {
  const spec = factory.greybox[key];
  return spec && typeof spec.color === 'string' ? spec : { color: '#8a8f96', intensity: 0.6 };
}

/** A palette colour (greybox.<key>) as a THREE.Color, or the fallback when the key is missing. */
export function paletteColor(factory, key, fallback) {
  const value = factory.greybox[key];
  return Palette.color(typeof value === 'string' ? value : fallback);
}

/** Repeatable pseudo-random numbers in [0, 1) from a seed. */
export function seeded(seed) {
  let state = (Math.floor(seed) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number in [0, 1) that depends only on where a prop stands (so every load looks the same). */
export function placeHash(prop, salt = 0) {
  const n = Math.sin(prop.x * 12.9898 + prop.z * 78.233 + salt * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

/** A canvas of the given size and its 2D context. */
export function canvas2d(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, g: canvas.getContext('2d') };
}

/** Colour texture from a canvas, repeating both ways. */
export function repeatingTexture(canvas, srgb = true) {
  const texture = new THREE.CanvasTexture(canvas);
  if (srgb) texture.encoding = THREE.sRGBEncoding;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/**
 * The light of a room behind a window at night: unlit and not dimmed by the fog, so a lit window
 * still shows across the car park when the wall around it has gone grey; above 1 it blooms.
 * `level` scales it (a lamp at the back of the room, a screen left on).
 */
export function windowMaterial(factory, level = 1) {
  return shared(factory, 'window:' + level, () => {
    const spec = glowSpec(factory, 'ch2Window');
    const material = new THREE.MeshBasicMaterial({
      color: Palette.color(spec.color).multiplyScalar((spec.intensity ?? 1) * level), fog: false,
    });
    material.name = 'ch2:window:' + level;
    return material;
  });
}

/** A round glow fading to nothing at its rim. */
export function softDiscTexture(factory) {
  return shared(factory, 'soft-disc', () => {
    const { canvas, g } = canvas2d(128, 128);
    const glow = g.createRadialGradient(64, 64, 0, 64, 64, 63);
    glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
    glow.addColorStop(0.45, 'rgba(255, 255, 255, 0.42)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    return texture;
  });
}

/** Additive, unlit, never written to depth: light lying on the ground or standing in the air. */
export function lightMaterial(factory, name, color) {
  return shared(factory, 'light:' + name, () => {
    const material = new THREE.MeshBasicMaterial({
      map: softDiscTexture(factory), color, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    material.name = 'ch2:' + name;
    return material;
  });
}

/**
 * Flat quads lying on the ground, all in one mesh (one draw call however many there are).
 * Each quad is { x, z, w, d, turn, y } in the builder's own space.
 */
export function groundQuads(quads, material) {
  const positions = [];
  const uvs = [];
  quads.forEach(({ x, z, w, d, turn = 0, y = 0.03 }) => {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const corner = (sx, sz) => [x + (sx * w * cos + sz * d * sin) / 2, y, z + (-sx * w * sin + sz * d * cos) / 2];
    [[-1, 1, 0, 0], [1, 1, 1, 0], [1, -1, 1, 1], [-1, 1, 0, 0], [1, -1, 1, 1], [-1, -1, 0, 1]].forEach(([sx, sz, u, v]) => {
      positions.push(...corner(sx, sz));
      uvs.push(u, v);
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.dynamic = true;
  mesh.renderOrder = 15;
  return mesh;
}

/** A box part that neither casts nor takes the torch's shadow (far scenery, glowing parts). */
export function flatPart(factory, material, w, h, d, x, y, z) {
  const mesh = factory.part(material, w, h, d, x, y, z);
  mesh.castShadow = false;
  return mesh;
}
