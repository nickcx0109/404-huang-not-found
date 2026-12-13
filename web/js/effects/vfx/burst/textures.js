// burst/textures.js — procedural smoke/fire puff atlas, generated once in plain JS (no canvas, so
// it also works headless). 2x2 cells of 128px; per texel: A = density, R = fake-lit shade.
// A set of effect views owns one GPU texture. All textures reuse the same generated pixels.

import { clamp, smoothstep } from './core.js';

const CELL = 128;
const cache = new WeakMap();
let puffPixels;

function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(x, y, seed) {
  let s = 0, a = 0.5;
  for (let o = 0; o < 5; o++) {
    s += a * vnoise(x, y, seed + o * 31);
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 5.3;
    a *= 0.5;
  }
  return s / 0.96875;
}

function buildPuffAtlas() {
  const size = CELL * 2;
  const data = new Uint8Array(size * size * 4);
  for (let v = 0; v < 4; v++) {
    const ox = (v % 2) * CELL, oy = Math.floor(v / 2) * CELL, seed = v * 17 + 3;
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        const u = ((x + 0.5) / CELL) * 2 - 1, w = ((y + 0.5) / CELL) * 2 - 1;
        const r = Math.hypot(u, w);
        const wx = fbm(u * 1.5 + 3.1, w * 1.5 + 1.7, seed + 9) - 0.5;
        const wy = fbm(u * 1.5 - 2.3, w * 1.5 + 5.2, seed + 19) - 0.5;
        const px = u * 1.9 + wx * 1.3, py = w * 1.9 + wy * 1.3;
        const n = fbm(px, py, seed + 1);
        const rr = r + (n - 0.5) * 0.6;
        let d = (1 - smoothstep(0.22, 0.95, rr)) * (0.5 + 0.95 * n);
        d *= 1 - smoothstep(0.82, 1.0, r);
        // light from upper-left: a noise surface rising toward the light is brighter
        const nl = fbm(px - 0.16, py + 0.2, seed + 1);
        const shade = clamp(0.5 + (nl - n) * 3.4 + w * 0.18 - rr * 0.12);
        const o = ((oy + y) * size + ox + x) * 4;
        const s8 = Math.round(shade * 255);
        data[o] = data[o + 1] = data[o + 2] = s8;
        data[o + 3] = Math.round(clamp(d) * 255);
      }
    }
  }
  return { data, size };
}

/** Independent GPU texture backed by the same immutable procedural pixels. */
export function createPuffAtlas(THREE) {
  const { data, size } = puffPixels ??= buildPuffAtlas();
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Shared texture for standalone effects that have no owning resource pool. */
export function getPuffAtlas(THREE) {
  if (!cache.has(THREE)) cache.set(THREE, createPuffAtlas(THREE));
  return cache.get(THREE);
}

export function disposeShared(THREE) {
  cache.get(THREE)?.dispose();
  cache.delete(THREE);
}
