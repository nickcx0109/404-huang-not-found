import * as THREE from 'three';
import { canvas2d, paletteColor, placeHash, repeatingTexture, seeded, shared } from './Shared.js';

// The tarmac of the chapter 2 car park (storyboard frame 08): painted bay lines, a centre line and
// a big circle in the middle, worn by tyres and rain, and standing water that mirrors the red of
// the warning lights. All of it lies flat on the ground and nothing collides. Each kind shares one
// material, so the engine merges every line of the level into one draw call, every puddle into
// another.

/** Worn paint: mostly white, broken up where tyres and boots have taken it off. 2 x 2 m a tile. */
function paintMaterial(factory) {
  return shared(factory, 'paint', () => {
    const S = 256;
    const { canvas, g } = canvas2d(S, S);
    const image = g.createImageData(S, S);
    const rnd = seeded(4401);
    // value noise on a coarse grid, smoothed, plus speckle
    const grid = 16;
    const cells = [];
    for (let i = 0; i < (grid + 1) * (grid + 1); i++) cells.push(rnd());
    const at = (gx, gy) => cells[(gy % grid) * (grid + 1) + (gx % grid)];
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const fx = (x / S) * grid;
        const fy = (y / S) * grid;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        const tx = fx - ix;
        const ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx);
        const sy = ty * ty * (3 - 2 * ty);
        const top = at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx;
        const bottom = at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx;
        const n = top * (1 - sy) + bottom * sy;
        const speck = rnd();
        const alpha = Math.max(0, Math.min(1, (n - 0.18) * 2.2)) * (speck < 0.12 ? 0.25 : 0.9);
        const i = (y * S + x) * 4;
        const tone = 200 + 55 * n;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = tone;
        image.data[i + 3] = 255 * alpha;
      }
    }
    g.putImageData(image, 0, 0);
    const material = new THREE.MeshStandardMaterial({
      map: repeatingTexture(canvas), color: paletteColor(factory, 'ch2Paint', '#bdb8a6'),
      transparent: true, depthWrite: false, roughness: 0.75, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    material.name = 'ch2:paint';
    return material;
  });
}

/**
 * What standing water mirrors: not the scene (too expensive), only a small picture of it - the
 * blue-grey night above, the black woods at the horizon, red beacons and warm windows low down.
 */
function nightMirror(factory) {
  return shared(factory, 'night-mirror', () => {
    const { canvas, g } = canvas2d(256, 128);
    const sky = g.createLinearGradient(0, 0, 0, 128);
    sky.addColorStop(0, '#2a3440');
    sky.addColorStop(0.44, '#202833');
    sky.addColorStop(0.5, '#0b0e12');
    sky.addColorStop(1, '#040506');
    g.fillStyle = sky;
    g.fillRect(0, 0, 256, 128);
    [[30, '#ff3020', 14], [100, '#ffb870', 9], [128, '#ff3020', 16], [180, '#ffc890', 8], [222, '#ff3020', 13]].forEach(([x, colour, r]) => {
      const glow = g.createRadialGradient(x, 58, 0, x, 58, r);
      glow.addColorStop(0, colour);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.globalAlpha = 0.75;
      g.fillStyle = glow;
      g.fillRect(x - r, 58 - r, r * 2, r * 2);
    });
    g.globalAlpha = 1;
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.mapping = THREE.EquirectangularReflectionMapping;
    return texture;
  });
}

/** Four puddle outlines in a 2 x 2 sheet: soft-edged, irregular blobs. */
function puddleMaterial(factory) {
  return shared(factory, 'puddle', () => {
    const S = 512;
    const half = S / 2;
    const { canvas, g } = canvas2d(S, S);
    const rnd = seeded(5150);
    for (let cell = 0; cell < 4; cell++) {
      const ox = (cell % 2) * half;
      const oy = Math.floor(cell / 2) * half;
      g.save();
      g.beginPath();
      g.rect(ox, oy, half, half);
      g.clip();
      for (let blob = 0; blob < 7; blob++) {
        const cx = ox + half * (0.3 + rnd() * 0.4);
        const cy = oy + half * (0.3 + rnd() * 0.4);
        const rx = half * (0.12 + rnd() * 0.16);
        const ry = rx * (0.5 + rnd() * 0.5);
        const fill = g.createRadialGradient(cx, cy, 0, cx, cy, rx);
        fill.addColorStop(0, 'rgba(255, 255, 255, 1)');
        fill.addColorStop(0.75, 'rgba(255, 255, 255, 0.9)');
        fill.addColorStop(1, 'rgba(255, 255, 255, 0)');
        g.fillStyle = fill;
        g.beginPath();
        g.ellipse(cx, cy, rx, ry, rnd() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    const material = new THREE.MeshStandardMaterial({
      map: texture, color: paletteColor(factory, 'ch2Puddle', '#0e1216'), transparent: true, depthWrite: false,
      roughness: 0.04, metalness: 0.1, envMap: nightMirror(factory), envMapIntensity: 1.3,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
    material.name = 'ch2:puddle';
    return material;
  });
}

/** A flat sheet on the ground, w along X and d along Z, with its UVs scaled by (u, v). */
function groundSheet(w, d, material, u, v, y) {
  const geometry = new THREE.PlaneGeometry(w, d);
  geometry.rotateX(-Math.PI / 2);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

export class LotSurface {
  /** A painted line, `size` [w, -, d] as it lies (a bay line, the centre line). */
  static paintLine(ctx) {
    const { factory, size, prop } = ctx;
    const shift = placeHash(prop, 1);
    const mesh = groundSheet(size.w, size.d, paintMaterial(factory), size.w / 2, size.d / 2, 0.022);
    const uv = mesh.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + shift);
    mesh.renderOrder = 1;
    const group = new THREE.Group();
    group.add(mesh);
    return group;
  }

  /** A painted ring; `size` [diameter, -, -]. The line is 0.2 m wide. */
  static paintCircle(ctx) {
    const { factory, size } = ctx;
    const radius = size.w / 2;
    const geometry = new THREE.RingGeometry(radius - 0.1, radius + 0.1, 96, 1);
    geometry.rotateX(-Math.PI / 2);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * radius, uv.getY(i) * radius);
    const ring = new THREE.Mesh(geometry, paintMaterial(factory));
    ring.position.y = 0.022;
    ring.renderOrder = 1;
    ring.receiveShadow = true;
    const group = new THREE.Group();
    group.add(ring);
    return group;
  }

  /**
   * Standing water, `size` [w, -, d]: dark, nearly a mirror of the night with its red beacons,
   * and sharp highlights where a light falls on it. Which outline it has depends on where it lies.
   */
  static puddle(ctx) {
    const { factory, size, prop } = ctx;
    const cell = Math.floor(placeHash(prop, 2) * 4) % 4;
    const mesh = groundSheet(size.w, size.d, puddleMaterial(factory), 0.5, 0.5, 0.026);
    const uv = mesh.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + (cell % 2) * 0.5, uv.getY(i) + Math.floor(cell / 2) * 0.5);
    mesh.renderOrder = 2;
    const group = new THREE.Group();
    group.add(mesh);
    return group;
  }
}
