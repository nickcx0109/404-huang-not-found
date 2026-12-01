import * as THREE from 'three';
import {
  clamp01, cloud, colourTexture, dataTexture, makeCanvas, paintedOnce, seeded, smoothstep,
  wetMaterial,
} from './Shared.js';

// ================================================================================================
// Cars. Each one is put together from flat faces sorted by material (paint, glass, dark parts,
// lamps), so a whole car is a handful of meshes. One painted texture gives every car its mud,
// scratches, rust and dents; the car's own colour comes from vertex colours, so they all share
// one material and none looks like another.
// ================================================================================================

/** Faces collected per material; turned into one mesh per material at the end. */
export class Shell {
  constructor() {
    this.parts = new Map();
    this.tint = [1, 1, 1];
    /** Where a point lands on the texture: along the vehicle and up, so mud stays low and streaks run back. */
    this.mapUv = (x, y, z) => [z * 0.22 + x * 0.07 + 0.5, y / 1.6];
  }

  buffers(key) {
    if (!this.parts.has(key)) this.parts.set(key, { positions: [], normals: [], uvs: [], colors: [] });
    return this.parts.get(key);
  }

  /** Triangle; its texture runs along the car (u) and up (v), so mud stays low and streaks run back. */
  tri(key, a, b, c) {
    const out = this.buffers(key);
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const length = Math.hypot(nx, ny, nz) || 1;
    [a, b, c].forEach((p) => {
      out.positions.push(p[0], p[1], p[2]);
      out.normals.push(nx / length, ny / length, nz / length);
      out.uvs.push(...this.mapUv(p[0], p[1], p[2]));
      out.colors.push(this.tint[0], this.tint[1], this.tint[2]);
    });
  }

  quad(key, a, b, c, d) {
    this.tri(key, a, b, c);
    this.tri(key, a, c, d);
  }

  /** Flat polygon as a fan from its first corner. */
  fan(key, points) {
    for (let i = 1; i < points.length - 1; i++) this.tri(key, points[0], points[i], points[i + 1]);
  }

  /** Box by its centre; `matrix` (optional) turns and moves it. */
  box(key, cx, cy, cz, w, h, d, matrix) {
    const corner = (sx, sy, sz) => {
      const p = new THREE.Vector3(cx + (sx * w) / 2, cy + (sy * h) / 2, cz + (sz * d) / 2);
      if (matrix) p.applyMatrix4(matrix);
      return [p.x, p.y, p.z];
    };
    const faces = [
      [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
      [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
      [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    ];
    faces.forEach((face) => this.quad(key, ...face.map((s) => corner(s[0], s[1], s[2]))));
  }

  /** Wheel lying on its axle along X: tread and two side walls. `squash` < 1 flattens the tyre. */
  wheel(key, x, y, z, radius, width, squash) {
    const sides = 10;
    const ring = (i, sx) => {
      const angle = (i / sides) * Math.PI * 2;
      return [x + sx * width / 2, y + Math.sin(angle) * radius * (Math.sin(angle) < 0 ? squash : 1), z + Math.cos(angle) * radius];
    };
    for (let i = 0; i < sides; i++) {
      this.quad(key, ring(i, -1), ring(i, 1), ring(i + 1, 1), ring(i + 1, -1));
      this.tri(key, [x + width / 2, y, z], ring(i, 1), ring(i + 1, 1));
      this.tri(key, [x - width / 2, y, z], ring(i + 1, -1), ring(i, -1));
    }
  }

  /** Adds any geometry, keeping its normals (smooth shading stays smooth); `matrix` moves and turns it. */
  add(key, geometry, matrix) {
    const out = this.buffers(key);
    const source = geometry.index ? geometry.toNonIndexed() : geometry;
    const positions = source.attributes.position;
    const normals = source.attributes.normal;
    const normalMatrix = matrix ? new THREE.Matrix3().getNormalMatrix(matrix) : null;
    const v = new THREE.Vector3();
    for (let i = 0; i < positions.count; i++) {
      v.fromBufferAttribute(positions, i);
      if (matrix) v.applyMatrix4(matrix);
      out.positions.push(v.x, v.y, v.z);
      out.uvs.push(...this.mapUv(v.x, v.y, v.z));
      out.colors.push(this.tint[0], this.tint[1], this.tint[2]);
      v.fromBufferAttribute(normals, i);
      if (normalMatrix) v.applyMatrix3(normalMatrix).normalize();
      out.normals.push(v.x, v.y, v.z);
    }
    return this;
  }

  /** Record decorative vertices without splitting or reordering the material meshes. */
  omitFromFootprint(build) {
    const starts = new Map();
    this.parts.forEach((buffers, key) => starts.set(key, buffers.positions.length / 3));
    build();
    this.parts.forEach((buffers, key) => {
      const start = starts.get(key) ?? 0;
      const end = buffers.positions.length / 3;
      if (start === end) return;
      (buffers.footprintOmissions ??= []).push([start, end]);
    });
  }

  /** The faces collected for one material as a geometry (for a shape that many objects share). */
  geometry(key) {
    const buffers = this.buffers(key);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buffers.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffers.uvs, 2));
    return geometry;
  }

  /** One mesh per material. `materials` maps the keys used above to materials. */
  meshes(materials) {
    const list = [];
    this.parts.forEach((buffers, key) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buffers.normals, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffers.uvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(buffers.colors, 3));
      const mesh = new THREE.Mesh(geometry, materials[key]);
      mesh.castShadow = key === 'paint' || key === 'dark' || key === 'black' || key === 'steel';
      mesh.receiveShadow = key === 'paint' || key === 'steel';
      mesh.userData.dynamic = true;
      if (buffers.footprintOmissions) mesh.userData.footprintOmissions = buffers.footprintOmissions;
      list.push(mesh);
    });
    return list;
  }
}

/** Paint as it looks after weeks outside: mud thrown up from below, scratches, rust, dents. */
function paintTextures(clean) {
  return paintedOnce(clean ? 'paint-clean' : 'paint', () => {
    const S = 512;
    const colour = makeCanvas(S, S);
    const rough = makeCanvas(S, S);
    const cg = colour.getContext('2d');
    const rg = rough.getContext('2d');
    const broad = cloud(S, S, 4, 4, 4, 501);
    const fine = cloud(S, S, 64, 64, 2, 502);
    const rust = cloud(S, S, 6, 6, 4, 503);
    const splash = cloud(S, S, 24, 8, 3, 504);
    const cd = cg.createImageData(S, S);
    const rd = rg.createImageData(S, S);
    const dirtiness = clean ? 0.3 : 1;
    for (let y = 0; y < S; y++) {
      const height = 1 - y / S; // 0 at the sill, 1 at the roof
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        let r = 200 + 40 * (broad[i] - 0.5);
        let g = r;
        let b = r;
        let dull = 0.26 + 0.12 * fine[i]; // wet paint shines
        const dust = (0.25 + 0.5 * broad[i]) * dirtiness;
        r += (120 - r) * dust * 0.5;
        g += (114 - g) * dust * 0.5;
        b += (100 - b) * dust * 0.5;
        dull += 0.25 * dust;
        const eaten = clean ? 0 : smoothstep(0.62, 0.74, rust[i] + 0.12 * (1 - height));
        r += (96 * (0.6 + fine[i]) - r) * eaten;
        g += (58 * (0.6 + fine[i]) - g) * eaten;
        b += (36 * (0.6 + fine[i]) - b) * eaten;
        dull += (0.9 - dull) * eaten;
        // mud: solid along the sills, breaking up into spatter higher on the doors
        const mud = clamp01((0.42 - height) / 0.42 + (splash[i] - 0.55) * 1.6) * smoothstep(0.62, 0.2, height) * dirtiness;
        r += (70 * (0.7 + 0.6 * fine[i]) - r) * mud;
        g += (57 * (0.7 + 0.6 * fine[i]) - g) * mud;
        b += (40 * (0.7 + 0.6 * fine[i]) - b) * mud;
        dull += (0.92 - dull) * mud;
        cd.data[i * 4] = r;
        cd.data[i * 4 + 1] = g;
        cd.data[i * 4 + 2] = b;
        cd.data[i * 4 + 3] = 255;
        rd.data[i * 4] = rd.data[i * 4 + 1] = rd.data[i * 4 + 2] = 255 * clamp01(dull);
        rd.data[i * 4 + 3] = 255;
      }
    }
    cg.putImageData(cd, 0, 0);
    rg.putImageData(rd, 0, 0);
    const rnd = seeded(505);
    cg.lineCap = 'round';
    for (let n = 0; n < (clean ? 14 : 70); n++) { // scratches run along the body
      const x = rnd() * S;
      const y = rnd() * S;
      const length = 20 + rnd() * 160;
      const slope = (rnd() - 0.5) * 0.3;
      [cg, rg].forEach((ctx, isRough) => {
        ctx.strokeStyle = isRough ? 'rgba(170, 170, 170, 0.7)' : (rnd() < 0.5 ? 'rgba(240, 240, 236, 0.5)' : 'rgba(40, 38, 36, 0.5)');
        ctx.lineWidth = 0.8 + rnd() * 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + length, y + length * slope);
        ctx.stroke();
      });
    }
    if (!clean) {
      for (let n = 0; n < 9; n++) { // dents: a dark crease with a light edge
        const x = rnd() * S;
        const y = rnd() * S;
        const radius = 18 + rnd() * 40;
        const dent = cg.createRadialGradient(x, y, 0, x, y, radius);
        dent.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
        dent.addColorStop(0.7, 'rgba(255, 255, 255, 0.12)');
        dent.addColorStop(1, 'rgba(255, 255, 255, 0)');
        cg.fillStyle = dent;
        cg.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
    }
    return { map: colourTexture(colour), roughnessMap: dataTexture(rough) };
  });
}

export function carMaterials(factory, clean) {
  const textures = paintTextures(clean);
  const glass = glassTextures();
  const steel = (name, grey, roughness, metalness) => wetMaterial(factory, name, () => ({
    color: new THREE.Color(grey, grey, grey), roughness, metalness, envMapIntensity: 0.9,
  }));
  const set = {
    // paint: dark, a little glossy; the car's own colour comes from vertex colours
    paint: wetMaterial(factory, clean ? 'paint-clean' : 'paint', () => ({
      map: textures.map, roughnessMap: textures.roughnessMap, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.75,
    })),
    // glass: dark and see-through, never white, never glowing; rain marks, dust and hand prints in its texture
    glass: wetMaterial(factory, clean ? 'car-glass-clean' : 'car-glass', () => ({
      map: clean ? null : glass.map, color: clean ? new THREE.Color(0.012, 0.018, 0.018) : new THREE.Color(0.5, 0.55, 0.55),
      roughness: clean ? 0.05 : 0.14, transparent: true, opacity: clean ? 0.66 : 0.76, depthWrite: false,
      side: THREE.DoubleSide, envMapIntensity: 1.3,
    })),
    tyre: wetMaterial(factory, 'car-tyre', () => ({ map: tyreTexture(), color: new THREE.Color(0.5, 0.5, 0.5), roughness: 0.9, envMapIntensity: 0.1 })),
    rim: steel('car-rim', 0.16, 0.45, 0.85),
    black: wetMaterial(factory, 'car-black', () => ({ color: new THREE.Color(0.012, 0.012, 0.013), roughness: 0.7, side: THREE.DoubleSide, envMapIntensity: 0.2 })),
    chrome: steel('car-chrome', 0.26, 0.34, 0.95),
    interior: wetMaterial(factory, 'car-interior', () => ({ color: new THREE.Color(0.02, 0.02, 0.022), roughness: 0.95, envMapIntensity: 0.05 })),
    plate: wetMaterial(factory, 'car-plate', () => ({ color: new THREE.Color(0.06, 0.06, 0.055), roughness: 0.6, envMapIntensity: 0.2 })),
    bright: wetMaterial(factory, 'reflector', () => ({ color: new THREE.Color(0.75, 0.75, 0.72), roughness: 0.25, envMapIntensity: 0.4 })),
    // lamp covers when the lamp is dead: clear, red, amber
    lensClear: wetMaterial(factory, 'lens-clear', () => ({ color: new THREE.Color(0.5, 0.52, 0.52), roughness: 0.08, transparent: true, opacity: 0.45, envMapIntensity: 1.2 })),
    lensRed: wetMaterial(factory, 'lens-red', () => ({ color: new THREE.Color(0.16, 0.012, 0.01), roughness: 0.15, envMapIntensity: 0.9 })),
    lensAmber: wetMaterial(factory, 'lens-amber', () => ({ color: new THREE.Color(0.22, 0.09, 0.012), roughness: 0.15, envMapIntensity: 0.9 })),
  };
  set.dark = set.black; // the lorry builder's name for black plastic
  return set;
}

/** Car glass after weeks outside: streaks where rain ran down, a film of dust, a couple of hand prints. */
function glassTextures() {
  return paintedOnce('car-glass', () => {
    const S = 256;
    const canvas = makeCanvas(S, S);
    const g = canvas.getContext('2d');
    const dust = cloud(S, S, 4, 4, 4, 801);
    const data = g.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      const film = 0.1 + 0.3 * dust[i];
      const tone = 12 + 70 * film; // mostly dark, greyer where the dust is thick
      data.data[i * 4] = tone;
      data.data[i * 4 + 1] = tone + 4;
      data.data[i * 4 + 2] = tone + 4;
      data.data[i * 4 + 3] = 255;
    }
    g.putImageData(data, 0, 0);
    const rnd = seeded(802);
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) { // rain runs: thin clean lines through the dust
      let x = rnd() * S;
      g.strokeStyle = 'rgba(6, 8, 8, 0.6)';
      g.lineWidth = 1 + rnd() * 2;
      g.beginPath();
      g.moveTo(x, rnd() * 60);
      for (let y = 30; y < S; y += 22) {
        x += (rnd() - 0.5) * 6;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = 'rgba(96, 100, 98, 0.35)'; // a hand wiped across it
    for (let i = 0; i < 2; i++) {
      const x = 50 + rnd() * 150;
      const y = 60 + rnd() * 120;
      g.beginPath();
      g.ellipse(x, y, 20, 24, 0, 0, 6.28);
      g.fill();
      for (let f = 0; f < 4; f++) {
        g.beginPath();
        g.ellipse(x - 18 + f * 12, y - 34, 5, 16, 0, 0, 6.28);
        g.fill();
      }
    }
    return { map: colourTexture(canvas) };
  });
}

/** Tyre rubber: ribs across the tread, lettering-like marks round the side wall. */
function tyreTexture() {
  return paintedOnce('tyre', () => {
    const canvas = makeCanvas(128, 64);
    const g = canvas.getContext('2d');
    g.fillStyle = '#1b1b1c';
    g.fillRect(0, 0, 128, 64);
    for (let x = 0; x < 128; x += 8) {
      g.fillStyle = '#070707';
      g.fillRect(x, 0, 3, 64);
    }
    g.fillStyle = '#2a2a2b';
    g.fillRect(0, 28, 128, 3);
    const texture = colourTexture(canvas);
    texture.repeat.set(6, 1);
    return texture;
  });
}

/**
 * Painted sheet metal of a lorry's load box, one image for a whole side (length across, height up):
 * a faded stripe of old livery scraped half away (no lettering), rust running down from the top seam
 * and from every line of rivets, more rust creeping up from the bottom edge, mud thrown up from below.
 */
export function cargoTextures() {
  return paintedOnce('cargo', () => {
    const W = 1024;
    const H = 512;
    const colour = makeCanvas(W, H);
    const rough = makeCanvas(W, H);
    const cg = colour.getContext('2d');
    const rg = rough.getContext('2d');
    const broad = cloud(W, H, 6, 3, 4, 901);
    const fine = cloud(W, H, 96, 48, 2, 902);
    const scrape = cloud(W, H, 12, 6, 4, 903);
    const rnd = seeded(904);
    // how strongly and how far rust runs down at each place along the box
    const runs = new Float32Array(W);
    const reach = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      const seam = x % 64 < 3 ? 0.75 : 0; // a line of rivets every 30 cm
      runs[x] = Math.max(seam, rnd() < 0.05 ? 0.4 + rnd() * 0.6 : 0);
      reach[x] = 0.12 + rnd() * 0.8;
    }
    for (let pass = 0; pass < 2; pass++) for (let x = 1; x < W - 1; x++) runs[x] = Math.max(runs[x], (runs[x - 1] + runs[x + 1]) * 0.42);
    const cd = cg.createImageData(W, H);
    const rd = rg.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      const height = 1 - y / H;
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        let r = 172 + 30 * (broad[i] - 0.5) + 14 * (fine[i] - 0.5);
        let g = r;
        let b = r + 2;
        let dull = 0.42 + 0.12 * fine[i];
        // the old stripe: it leans a little, and most of it has been scraped off
        const band = Math.abs(height - 0.5 - (x / W - 0.5) * 0.06) < 0.11;
        if (band) {
          const kept = smoothstep(0.44, 0.6, scrape[i]) * 0.85;
          r += (64 - r) * kept;
          g += (82 - g) * kept;
          b += (96 - b) * kept;
        }
        const fromTop = runs[x] * clamp01(1 - (1 - height) / reach[x]) * (0.55 + 0.6 * fine[i]);
        const fromBottom = clamp01((0.09 - height) / 0.09) * (0.5 + 0.9 * broad[i]);
        const rust = clamp01(Math.max(fromTop, fromBottom));
        r += (98 * (0.7 + 0.5 * fine[i]) - r) * rust;
        g += (58 * (0.7 + 0.5 * fine[i]) - g) * rust;
        b += (36 * (0.7 + 0.5 * fine[i]) - b) * rust;
        dull += (0.92 - dull) * rust;
        const mud = clamp01((0.28 - height) / 0.28 + (fine[i] - 0.55) * 1.5) * smoothstep(0.42, 0.1, height);
        r += (66 * (0.7 + 0.6 * fine[i]) - r) * mud;
        g += (54 * (0.7 + 0.6 * fine[i]) - g) * mud;
        b += (38 * (0.7 + 0.6 * fine[i]) - b) * mud;
        dull += (0.93 - dull) * mud;
        cd.data[i * 4] = r;
        cd.data[i * 4 + 1] = g;
        cd.data[i * 4 + 2] = b;
        cd.data[i * 4 + 3] = 255;
        rd.data[i * 4] = rd.data[i * 4 + 1] = rd.data[i * 4 + 2] = 255 * clamp01(dull);
        rd.data[i * 4 + 3] = 255;
      }
    }
    cg.putImageData(cd, 0, 0);
    rg.putImageData(rd, 0, 0);
    cg.lineCap = 'round';
    for (let n = 0; n < 60; n++) { // scratches, some down to the primer
      const x = rnd() * W;
      const y = rnd() * H;
      const length = 30 + rnd() * 220;
      cg.strokeStyle = rnd() < 0.5 ? 'rgba(232, 230, 222, 0.5)' : 'rgba(120, 70, 50, 0.55)';
      cg.lineWidth = 0.8 + rnd() * 1.6;
      cg.beginPath();
      cg.moveTo(x, y);
      cg.lineTo(x + length, y + (rnd() - 0.5) * 40);
      cg.stroke();
    }
    for (let n = 0; n < 10; n++) { // dents
      const x = rnd() * W;
      const y = rnd() * H;
      const radius = 20 + rnd() * 46;
      const dent = cg.createRadialGradient(x, y, 0, x, y, radius);
      dent.addColorStop(0, 'rgba(0, 0, 0, 0.4)');
      dent.addColorStop(0.7, 'rgba(255, 255, 255, 0.1)');
      dent.addColorStop(1, 'rgba(255, 255, 255, 0)');
      cg.fillStyle = dent;
      cg.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    return { map: colourTexture(colour), roughnessMap: dataTexture(rough) };
  });
}

/** Smooth curve through points [[z, y], ...] sorted by z (cubic, with tangents from the neighbours). */
function curveThrough(points) {
  const n = points.length;
  return (z) => {
    if (z <= points[0][0]) return points[0][1];
    if (z >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (z > points[i + 1][0]) i++;
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    const span = p2[0] - p1[0];
    const t = (z - p1[0]) / span;
    const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0])) * span;
    const m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0])) * span;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  };
}

/**
 * Body types. Everything in metres with the front at -z.
 *   top:    the outline seen from the side, front bumper to rear bumper, as points the curve runs through
 *   cabin:  where the windscreen starts and ends, where the rear window starts and ends
 *   door:   where the front door ends (the B pillar); twoDoor: no rear doors
 *   axles:  front and rear wheel centres; wheel: wheel radius; belt: height of the window line
 */
const CAR_TYPES = {
  // the cab of a box lorry: flat upright nose, windscreen leaning back about 20 degrees, rounded roof
  // front, straight back wall; one axle under it; nothing behind the doors
  cab: {
    L: 2.0, W: 2.3, belt: 1.55, clearance: 0.5, wheel: 0.45, door: 0.62, axles: [-0.3], twoDoor: true, cabOnly: true, noseY: 0.98,
    top: [[-1.0, 0.82], [-0.99, 1.15], [-0.97, 1.5], [-0.86, 1.92], [-0.72, 2.3], [-0.55, 2.46], [-0.2, 2.52], [0.6, 2.52], [0.97, 2.5], [1.0, 2.3]],
    cabin: [-0.97, -0.72, 5, 6],
  },
  sedan: {
    L: 4.5, W: 1.8, belt: 0.95, clearance: 0.17, wheel: 0.32, door: 0.22, axles: [-1.36, 1.32], trunk: true,
    top: [[-2.25, 0.45], [-2.21, 0.66], [-2.02, 0.77], [-1.5, 0.86], [-0.98, 0.95], [-0.62, 1.2], [-0.28, 1.4], [0.3, 1.45], [0.82, 1.41], [1.2, 1.2], [1.5, 1.02], [2.05, 0.97], [2.2, 0.85], [2.25, 0.55]],
    cabin: [-0.98, -0.28, 0.82, 1.5],
  },
  hatch: {
    L: 4.1, W: 1.75, belt: 0.96, clearance: 0.17, wheel: 0.31, door: 0.3, axles: [-1.25, 1.27],
    top: [[-2.05, 0.45], [-2.01, 0.66], [-1.84, 0.78], [-1.35, 0.87], [-0.9, 0.96], [-0.55, 1.22], [-0.22, 1.42], [0.4, 1.47], [1.15, 1.43], [1.55, 1.18], [1.84, 0.98], [2.0, 0.86], [2.05, 0.55]],
    cabin: [-0.9, -0.22, 1.15, 1.84],
  },
  suv: {
    L: 4.7, W: 1.9, belt: 1.1, clearance: 0.24, wheel: 0.38, door: 0.3, axles: [-1.45, 1.42],
    top: [[-2.35, 0.55], [-2.31, 0.82], [-2.1, 0.95], [-1.55, 1.02], [-1.02, 1.1], [-0.7, 1.42], [-0.4, 1.66], [0.5, 1.72], [1.72, 1.68], [2.0, 1.4], [2.22, 1.12], [2.32, 0.95], [2.35, 0.6]],
    cabin: [-1.02, -0.4, 1.72, 2.22],
  },
  pickup: {
    L: 5.2, W: 1.9, belt: 1.1, clearance: 0.26, wheel: 0.38, door: 0.34, axles: [-1.65, 1.6], twoDoor: true, bed: [0.82, 2.4],
    top: [[-2.6, 0.55], [-2.56, 0.82], [-2.35, 0.95], [-1.8, 1.02], [-1.28, 1.1], [-0.98, 1.42], [-0.7, 1.64], [-0.1, 1.7], [0.42, 1.66], [0.52, 1.4], [0.62, 1.1], [2.45, 1.08], [2.56, 0.95], [2.6, 0.6]],
    cabin: [-1.28, -0.7, 0.42, 0.62],
  },
};

/** Parts every car shares: one tyre and one wheel rim, built once and reused by all of them. */
export function wheelGeometries() {
  return paintedOnce('wheel', () => {
    // tyre: a ring with thickness, lying on the axle (X)
    const tyre = new THREE.TorusGeometry(0.78, 0.22, 8, 18);
    tyre.rotateY(Math.PI / 2);
    tyre.scale(1.25, 1, 1);
    // rim: hub, five spokes, outer ring
    const rim = new Shell();
    const turn = new THREE.Matrix4();
    for (let i = 0; i < 5; i++) {
      turn.makeRotationX((i / 5) * Math.PI * 2);
      rim.box('rim', 0.05, 0.3, 0, 0.05, 0.5, 0.13, turn);
    }
    rim.add('rim', new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10), new THREE.Matrix4().makeRotationZ(Math.PI / 2));
    rim.add('rim', new THREE.TorusGeometry(0.58, 0.05, 5, 16), new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0.05, 0, 0));
    rim.add('rim', new THREE.CylinderGeometry(0.6, 0.6, 0.02, 14), new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(-0.06, 0, 0));
    return { tyre, rim: rim.geometry('rim') };
  });
}

/**
 * Builds a car standing on the ground around the origin, front toward -Z.
 *
 * The body is not put together from boxes. Its side outline is a curve; at about fifty places
 * along the car a cross-section is laid through it (bulging sides, rounded shoulders, a cabin that
 * leans in, cut-outs over the wheels), and the skin is stretched over these sections with smooth
 * shading. Bonnet, boot lid and doors are separate pieces of that skin, so their joints show as
 * lines and they can swing open on their hinges; windows are holes filled with glass.
 *
 * options: w, d (the space it must fit: the car is scaled to length d), shape ('sedan', 'hatch',
 * 'suv', 'pickup'), color, clean, crush (0..1 front pushed in), hoodUp, trunkUp,
 * doors ([radians] front-left, front-right, rear-left, rear-right), flat (0 FL, 1 FR, 2 RL, 3 RR),
 * steer (radians), brokenGlass ('front', 'rear', 'left', 'right'),
 * headlamps / taillamps / indicators (glowing materials for lamps that are on), seed.
 */
export function buildCar(factory, options) {
  const rnd = seeded(options.seed || 1);
  const type = CAR_TYPES[options.shape === 'van' ? 'suv' : options.shape || 'sedan'];
  const materials = carMaterials(factory, options.clean);
  const { L, W } = type;
  const zF = -L / 2;
  const zR = L / 2;
  const [cowl, roofFront, roofRear, deck] = type.cabin;
  const topAt = curveThrough(type.top);
  const roofHeight = Math.max(...type.top.map((p) => p[1]));
  const crush = options.crush || 0;

  // ---- outline functions ---------------------------------------------------------------------
  // 0 along the car, 1 at the very tips; a lorry cab keeps a straight back wall
  const endFactor = (z) => (type.cabOnly && z > 0 ? 0 : clamp01((Math.abs(z) - (L / 2 - 0.16)) / 0.16));
  const halfWidth = (z) => (W / 2) * (1 - 0.13 * Math.pow(Math.abs((2 * z) / L), 3.2));
  const bottomAt = (z) => type.clearance + 0.16 * Math.pow(clamp01((Math.abs(z) - (L / 2 - 0.5)) / 0.5), 2);
  const beltAt = (z) => Math.min(type.belt + 0.03 * (z / L), topAt(z) - 0.03);
  const archAt = (z) => {
    let lift = 0;
    type.axles.forEach((axle) => {
      const reach = type.wheel + 0.07;
      const off = Math.abs(z - axle);
      if (off < reach) lift = Math.max(lift, type.wheel + Math.sqrt(reach * reach - off * off));
    });
    return lift;
  };
  /** Half a cross-section at z: ten points from the middle of the floor up the side to the middle of the roof. */
  const section = (z) => {
    const yt = topAt(z);
    const yb = bottomAt(z);
    const belt = beltAt(z);
    const hw = halfWidth(z);
    const cabinShare = clamp01((yt - belt) / (roofHeight - type.belt));
    const roofHalf = hw * (0.93 - 0.2 * cabinShare);
    const edge = belt + (yt - belt) * 0.92;
    const arch = archAt(z);
    const points = [
      [0, yb], [hw * 0.8, yb], [hw * 0.97, yb + 0.09], [hw, yb + (belt - yb) * 0.5], [hw * 0.975, belt - 0.05],
      [hw * 0.93, belt], [(hw * 0.93 + roofHalf) / 2, (belt + edge) / 2], [roofHalf, edge],
      [roofHalf * 0.6, belt + (yt - belt) * 0.99], [0, yt],
    ];
    if (arch > 0) { // the cut-out over a wheel: the sill is lifted along a half circle
      points[1][1] = Math.max(points[1][1], arch - 0.02);
      points[2] = [hw * 0.985, Math.max(points[2][1], arch)];
      points[3][1] = Math.max(points[3][1], arch + 0.05);
      points[4][1] = Math.max(points[4][1], points[3][1] + 0.02);
    }
    // the tips are drawn in so that nose and tail are rounded, not cut off square
    const e = endFactor(z);
    if (e > 0) {
      const k = 1 - 0.5 * e * e;
      const middle = (yb + yt) / 2;
      points.forEach((p) => { p[0] *= k; p[1] = middle + (p[1] - middle) * (1 - 0.35 * e * e); });
    }
    return points;
  };

  // ---- where the sections go -----------------------------------------------------------------
  const doorFront = cowl + 0.12;
  const glassFront = cowl + (roofFront - cowl) * 0.62;
  const doorMid = type.door;
  const glassRear = roofRear + (deck - roofRear) * 0.38;
  const doorRear = Math.min(glassRear - 0.02, type.axles[1] - type.wheel - 0.12);
  const hoodFront = zF + 0.32;
  const trunkEnd = zR - 0.3;
  const stations = [];
  for (let z = zF; z < zR; z += 0.16) stations.push(z);
  stations.push(zR, zF + 0.03, zF + 0.08, zR - 0.03, zR - 0.08, cowl, roofFront, roofRear, deck,
    doorFront, glassFront, doorMid - 0.04, doorMid + 0.04, doorMid, glassRear, doorRear, doorRear + 0.03, hoodFront, trunkEnd);
  if (type.bed) stations.push(type.bed[0], type.bed[1]);
  type.axles.forEach((axle) => [-1, -0.93, -0.72, -0.4, 0, 0.4, 0.72, 0.93, 1].forEach((f) => stations.push(axle + f * (type.wheel + 0.07))));
  stations.sort((a, b) => a - b);
  const zs = stations.filter((z, i) => z >= zF && z <= zR && (i === 0 || z - stations[i - 1] > 0.018));

  // ---- the skin: a grid of points, 19 around each section ----------------------------------------
  const RING = 19;
  const grid = [];
  zs.forEach((z, i) => {
    const half = section(z);
    for (let k = 0; k < RING; k++) {
      const p = half[k < 10 ? k : 18 - k];
      let x = k < 10 ? p[0] : -p[0];
      let y = p[1];
      let zz = z;
      if (crush) { // what was in front of the bulkhead has been pushed back and buckled
        const t = clamp01(1 - (z - zF) / 1.0);
        const wave = Math.sin(k * 2.7 + i * 1.9) * 0.5 + 0.5;
        zz += crush * Math.pow(t, 1.4) * (0.32 + 0.3 * wave);
        y += crush * t * (wave - 0.35) * 0.14 * (k > 4 && k < 14 ? 1 : 0.2);
        x *= 1 - 0.06 * crush * t * wave;
      }
      grid.push([x, y, zz]);
    }
  });
  const at = (i, k) => i * RING + k;

  // ---- which piece each patch of skin belongs to ---------------------------------------------------
  const hasRear = !type.twoDoor;
  const broken = options.brokenGlass;
  const pieces = new Map();
  const piece = (name) => {
    if (!pieces.has(name)) pieces.set(name, []);
    return pieces.get(name);
  };
  for (let i = 0; i < zs.length - 1; i++) {
    const zm = (zs[i] + zs[i + 1]) / 2;
    const within = (a, b) => zm > a && zm < b;
    for (let j = 0; j < RING - 1; j++) {
      const seg = j < 9 ? j : 17 - j; // 0 floor, 1 sill, 2-4 flank, 5-6 side window, 7-8 roof
      const side = j < 9 ? 'R' : 'L';
      let name = 'body';
      if (seg === 0) name = 'under';
      else if (seg >= 7 && within(cowl, roofFront)) name = 'glass-front';
      else if (seg >= 7 && within(roofRear, deck)) name = 'glass-rear';
      else if (seg >= 5 && seg <= 6 && within(glassFront, doorMid - 0.04)) name = 'glass-door-F' + side;
      else if (seg >= 5 && seg <= 6 && hasRear && within(doorMid + 0.04, doorRear)) name = 'glass-door-R' + side;
      else if (seg >= 5 && seg <= 6 && hasRear && glassRear - doorRear > 0.2 && within(doorRear + 0.03, glassRear)) name = 'glass-quarter-' + side;
      else if (seg >= 2 && seg <= 4 && within(doorFront, doorMid)) name = 'door-F' + side;
      else if (seg >= 2 && seg <= 4 && hasRear && within(doorMid, doorRear)) name = 'door-R' + side;
      else if (seg >= 5 && within(hoodFront, cowl)) name = 'hood';
      else if (seg >= 5 && type.trunk && within(deck, trunkEnd)) name = 'trunk';
      else if (seg >= 7 && type.bed && within(type.bed[0], type.bed[1])) name = 'bed';
      piece(name).push([at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]);
    }
  }
  // nose and tail are closed with a fan around their middle
  [[0, 1], [zs.length - 1, -1]].forEach(([i, facing]) => {
    const centre = grid.length;
    let cy = 0;
    for (let k = 0; k < RING; k++) cy += grid[at(i, k)][1] / RING;
    grid.push([0, cy, grid[at(i, 0)][2] - facing * 0.03]);
    for (let k = 0; k < RING - 1; k++) {
      piece('body').push(facing > 0 ? [centre, at(i, k + 1), at(i, k), -1] : [centre, at(i, k), at(i, k + 1), -1]);
    }
  });

  /** Turns the faces of one piece into a smooth-shaded geometry; `origin` is subtracted (for hinged pieces). */
  const skin = (faces, origin) => {
    const remap = new Map();
    const positions = [];
    const index = [];
    const use = (id) => {
      if (!remap.has(id)) {
        remap.set(id, positions.length / 3);
        const p = grid[id];
        positions.push(p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]);
      }
      return remap.get(id);
    };
    faces.forEach(([a, b, c, d]) => {
      index.push(use(a), use(b), use(c));
      if (d >= 0) index.push(use(a), use(c), use(d));
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };

  // ---- assemble: fixed pieces go into the shell, hinged pieces become their own little groups --------
  const shell = new Shell();
  // paint is kept dark: under the torch at arm's length even a mid grey burns out to white
  const tone = options.color;
  const depth = options.clean ? 0.75 : 0.55;
  shell.tint = [tone.r * depth, tone.g * depth, tone.b * depth];
  const car = new THREE.Group();
  car.userData.vehicleFootprint = true;
  const origin0 = [0, 0, 0];
  const doors = options.doors || [];
  const hinged = (faces, glassFaces, pivot, rotation) => {
    const group = new THREE.Group();
    group.position.set(pivot[0], pivot[1], pivot[2]);
    group.rotation.set(rotation[0], rotation[1], rotation[2]);
    const leaf = new Shell();
    leaf.tint = shell.tint;
    leaf.add('paint', skin(faces, pivot));
    if (glassFaces && glassFaces.length) leaf.add('glass', skin(glassFaces, pivot));
    leaf.meshes(materials).forEach((mesh) => group.add(mesh));
    car.add(group);
    return group;
  };
  const shards = (faces) => { // what is left of a broken pane: splinters standing along its lower edge
    faces.forEach(([a, b], n) => {
      if (n % 2) return;
      const p = grid[a];
      const q = grid[b];
      if (Math.abs(p[1] - q[1]) > 0.2) return;
      shell.tri('glass', p, q, [(p[0] + q[0]) / 2, Math.max(p[1], q[1]) + 0.05 + rnd() * 0.12, (p[2] + q[2]) / 2]);
    });
  };
  pieces.forEach((faces, name) => {
    if (name === 'body') shell.add('paint', skin(faces, origin0));
    else if (name === 'under') shell.add('black', skin(faces, origin0));
    else if (name === 'bed') return; // the load bed is open: no skin over it
    else if (name === 'hood') {
      if (options.hoodUp) hinged(faces, null, [0, topAt(cowl), cowl], [0.75 + rnd() * 0.25, 0, 0]);
      else shell.add('paint', skin(faces, origin0));
    } else if (name === 'trunk') {
      if (options.trunkUp) hinged(faces, null, [0, topAt(deck), deck], [-1.0, 0, 0]);
      else shell.add('paint', skin(faces, origin0));
    } else if (name.startsWith('door-')) {
      const frontDoor = name[5] === 'F';
      const right = name[6] === 'R';
      const swing = doors[(frontDoor ? 0 : 2) + (right ? 1 : 0)] || 0;
      const glassName = 'glass-door-' + name.slice(5);
      const pane = ((right && broken === 'right') || (!right && broken === 'left')) && frontDoor ? [] : pieces.get(glassName) || [];
      if (swing) {
        const hingeZ = frontDoor ? doorFront : doorMid;
        const door = hinged(faces, pane, [(right ? 1 : -1) * halfWidth(hingeZ) * 0.97, 0, hingeZ], [0, (right ? 1 : -1) * swing, 0]);
        door.userData.vehicleFootprint = false;
      } else {
        shell.add('paint', skin(faces, origin0));
        if (pane.length) shell.add('glass', skin(pane, origin0));
        else if (pieces.has(glassName)) shards(pieces.get(glassName));
      }
    } else if (name.startsWith('glass-door-')) {
      return; // handled with its door
    } else if (name === 'glass-front' || name === 'glass-rear') {
      if (broken === name.slice(6)) shards(faces);
      else shell.add('glass', skin(faces, origin0));
    } else {
      shell.add('glass', skin(faces, origin0));
    }
  });

  // ---- the open load bed of a pickup -------------------------------------------------------------
  if (type.bed) {
    const [b0, b1] = type.bed;
    const bw = halfWidth((b0 + b1) / 2) * 0.82;
    const rail = topAt((b0 + b1) / 2) - 0.02;
    shell.box('black', 0, rail - 0.42, (b0 + b1) / 2, bw * 2, 0.02, b1 - b0);
    [-1, 1].forEach((side) => shell.box('black', side * bw, rail - 0.2, (b0 + b1) / 2, 0.02, 0.44, b1 - b0));
    shell.box('black', 0, rail - 0.2, b0, bw * 2, 0.44, 0.02);
    shell.box('black', 0, rail - 0.2, b1, bw * 2, 0.44, 0.02);
  }

  // ---- inside: seats, dashboard, steering wheel (dark shapes, seen through the glass) -------------------
  const floor = type.clearance + 0.12;
  const seatZ = (cowl + doorMid) / 2 + 0.25;
  [-1, 1].forEach((side) => {
    shell.box('interior', side * W * 0.22, floor + 0.2, seatZ, 0.5, 0.16, 0.52);
    shell.box('interior', side * W * 0.22, floor + 0.56, seatZ + 0.27, 0.48, 0.62, 0.13, new THREE.Matrix4().makeRotationX(-0.18).setPosition(0, 0.1, 0.1));
    shell.box('interior', side * W * 0.22, floor + 0.95, seatZ + 0.36, 0.26, 0.2, 0.1);
  });
  if (hasRear) {
    shell.box('interior', 0, floor + 0.2, doorMid + 0.55, W * 0.72, 0.16, 0.5);
    shell.box('interior', 0, floor + 0.55, doorMid + 0.83, W * 0.72, 0.58, 0.13);
  }
  shell.box('interior', 0, type.belt - 0.1, cowl + 0.32, W * 0.8, 0.24, 0.36);
  shell.add('interior', new THREE.TorusGeometry(0.17, 0.02, 5, 12), new THREE.Matrix4().makeRotationX(-0.45).setPosition(-W * 0.22, type.belt + 0.02, cowl + 0.55));

  // ---- front: grille, lamps set into dark bowls, bumper, plate -------------------------------------------
  const noseY = type.noseY || topAt(zF + 0.25) - 0.13;
  const lampX = halfWidth(zF + 0.15) * 0.68;
  const faceZ = zF + 0.045 + crush * 0.3;
  shell.box('black', 0, noseY - 0.02, faceZ, lampX * 1.25, 0.15, 0.03);
  for (let i = 0; i < 4; i++) shell.box('chrome', 0, noseY - 0.075 + i * 0.037, faceZ - 0.012, lampX * 1.2, 0.012, 0.012);
  const disc = (key, x, y, z, radius, facing) => {
    const round = new THREE.CircleGeometry(radius, 12);
    if (facing < 0) round.rotateY(Math.PI);
    shell.add(key, round, new THREE.Matrix4().makeTranslation(x, y, z));
  };
  [-1, 1].forEach((side) => {
    const x = side * lampX;
    disc('black', x, noseY, faceZ + 0.03, 0.135, -1);                       // the dark bowl the lamp sits in
    disc('chrome', x, noseY, faceZ + 0.02, 0.1, -1);                        // reflector
    if (options.brokenLamp !== (side > 0 ? 1 : 0)) disc(options.headlamps ? 'head' : 'lensClear', x, noseY, faceZ - 0.012, 0.118, -1); // cover
    shell.box(options.indicators ? 'blink' : 'lensAmber', side * (lampX + 0.2), noseY - 0.01, faceZ + 0.06, 0.1, 0.07, 0.03);
    if (!type.cabOnly) { // rear lamps and indicators
      const tailY = Math.min(type.belt, topAt(zR - 0.2)) - 0.12;
      const tailX = side * halfWidth(zR - 0.15) * 0.66;
      shell.box(options.taillamps ? 'tail' : 'lensRed', tailX, tailY, zR - 0.035, 0.34, 0.11, 0.03);
      shell.box(options.indicators ? 'blink' : 'lensAmber', tailX + side * 0.24, tailY, zR - 0.06, 0.1, 0.11, 0.03);
    }
    // mirrors, handles, the strip under the windows
    shell.omitFromFootprint(() => {
      shell.box('black', side * (halfWidth(glassFront) * 0.93 + 0.05), type.belt + 0.06, glassFront - 0.02, 0.1, 0.03, 0.05);
      shell.box('black', side * (halfWidth(glassFront) * 0.93 + 0.12), type.belt + 0.08, glassFront - 0.02, 0.07, 0.1, 0.15);
    });
    shell.box('chrome', side * halfWidth(doorMid) * 0.985, type.belt - 0.11, doorMid - 0.16, 0.025, 0.03, 0.15);
    if (hasRear) shell.box('chrome', side * halfWidth(doorRear) * 0.985, type.belt - 0.11, doorRear - 0.16, 0.025, 0.03, 0.15);
    shell.box('chrome', side * halfWidth(doorMid) * 0.94, type.belt + 0.004, (doorFront + (hasRear ? doorRear : doorMid)) / 2, 0.02, 0.018, (hasRear ? doorRear : doorMid) - doorFront);
    // wipers
    shell.box('black', side * 0.3 - 0.1, topAt(cowl + 0.09) + 0.012, cowl + 0.1, 0.5, 0.012, 0.02, new THREE.Matrix4().makeRotationY(side * 0.12));
  });
  shell.box('black', 0, type.clearance + 0.13, zF + 0.07, W * 0.84, 0.13, 0.1);
  if (!type.cabOnly) shell.box('black', 0, type.clearance + 0.13, zR - 0.07, W * 0.84, 0.13, 0.1);
  shell.box('black', 0, type.clearance + 0.3, faceZ - 0.01, 0.48, 0.15, 0.015);
  shell.box('plate', 0, type.clearance + 0.3, faceZ - 0.02, 0.42, 0.11, 0.01); // nothing readable on it
  if (!type.cabOnly) {
    shell.box('black', 0, type.belt - 0.33, zR - 0.02, 0.48, 0.15, 0.015);
    shell.box('plate', 0, type.belt - 0.33, zR - 0.012, 0.42, 0.11, 0.01);
    shell.add('chrome', new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(W * 0.27, type.clearance + 0.04, zR - 0.08));
    shell.omitFromFootprint(() => {
      shell.add('black', new THREE.CylinderGeometry(0.004, 0.006, 0.5, 4), new THREE.Matrix4().makeRotationX(-0.3).setPosition(W * 0.3, topAt(roofRear) + 0.2, roofRear + 0.1));
    });
  }

  shell.meshes(Object.assign({}, materials, { head: options.headlamps, tail: options.taillamps, blink: options.indicators }))
    .forEach((mesh) => car.add(mesh));

  // ---- wheels: every car uses the same two shapes -----------------------------------------------------
  const wheels = wheelGeometries();
  const flat = options.flat === undefined ? -1 : options.flat;
  const corners = [];
  type.axles.forEach((z, axle) => corners.push([-1, axle], [1, axle]));
  const tyres = new THREE.InstancedMesh(wheels.tyre, materials.tyre, corners.length);
  const rims = new THREE.InstancedMesh(wheels.rim, materials.rim, corners.length);
  const dummy = new THREE.Object3D();
  corners.forEach(([side, axle], index) => {
    const z = type.axles[axle];
    const sag = index === flat ? 0.8 : 1;
    dummy.position.set(side * (halfWidth(z) * 0.97 - 0.13), type.wheel * sag, z);
    dummy.rotation.set(0, (axle === 0 ? options.steer || 0 : 0) + (side > 0 ? 0 : Math.PI), 0);
    dummy.scale.set(type.wheel, type.wheel * sag, type.wheel);
    dummy.updateMatrix();
    tyres.setMatrixAt(index, dummy.matrix);
    rims.setMatrixAt(index, dummy.matrix);
  });
  [tyres, rims].forEach((mesh) => {
    mesh.frustumCulled = false; // four copies around the car; the car itself is what gets culled
    mesh.castShadow = true;
    mesh.userData.dynamic = true;
    car.add(mesh);
  });

  // ---- finish: fit the space, let a flat tyre pull the body down at that corner --------------------------
  const fit = options.d / L;
  car.scale.setScalar(fit);
  if (flat >= 0) {
    car.rotation.z = (flat % 2 === 0 ? 1 : -1) * 0.03;
    car.rotation.x = (flat < 2 ? 1 : -1) * 0.016;
  }
  let triangles = (wheels.tyre.index.count / 3 + wheels.rim.attributes.position.count / 3) * corners.length;
  car.traverse((mesh) => {
    if (mesh.isMesh && !mesh.isInstancedMesh) triangles += mesh.geometry.attributes.position.count / 3;
  });
  car.userData.triangles = Math.round(triangles);
  return {
    car, half: (W / 2) * fit, length: L * fit, front: zF * fit, rear: zR * fit,
    lampY: noseY * fit, bodyTop: topAt(zF + 0.9) * fit, roof: roofHeight * fit, triangles: car.userData.triangles,
  };
}
