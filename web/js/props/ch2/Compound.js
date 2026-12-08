import * as THREE from 'three';
import {
  canvas2d, flatPart, glowSpec, groundQuads, lightMaterial, paletteColor, placeHash,
  repeatingTexture, seeded, shared, windowMaterial,
} from './Shared.js';
import { Palette } from '../../Palette.js';

// What closes the chapter 2 car park (storyboard frame 08): chain-link fence topped with razor
// wire and the dark woods behind it, the company's office block with its windows still lit in one
// corner, low company buildings either side of the gate and the concrete wall the gate is set in.
// None of it collides: the level keeps its own (invisible) colliders, these only show what stops
// the players. Builders get { prop, size, factory } and return an Object3D around the origin,
// front toward -Z, origin at the bottom centre.

const HALF_PI = Math.PI / 2;

/** Builds along the longer side of `size`: the inner group's X runs along it. */
function alongLength(size, build) {
  const outer = new THREE.Group();
  const inner = new THREE.Group();
  const turned = size.d > size.w;
  build(inner, turned ? size.d : size.w, turned ? size.w : size.d);
  if (turned) inner.rotation.y = HALF_PI;
  outer.add(inner);
  return outer;
}

/** Galvanised chain-link: diamonds of wire, transparent between. One tile is 0.5 x 0.5 m. */
function chainLinkMaterial(factory) {
  return shared(factory, 'chain-link', () => {
    const S = 128;
    const { canvas, g } = canvas2d(S, S);
    g.strokeStyle = 'rgba(255, 255, 255, 1)';
    g.lineWidth = 2.2;
    const cell = S / 8;
    for (let i = -8; i <= 16; i++) {
      g.beginPath();
      g.moveTo(i * cell, 0);
      g.lineTo(i * cell + S, S);
      g.stroke();
      g.beginPath();
      g.moveTo(i * cell, S);
      g.lineTo(i * cell + S, 0);
      g.stroke();
    }
    const material = new THREE.MeshStandardMaterial({
      map: repeatingTexture(canvas), color: paletteColor(factory, 'ch2ChainLink', '#7d858c'),
      transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.2,
    });
    material.name = 'ch2:chain-link';
    return material;
  });
}

/** Coils of razor wire seen side on: loops overlapping along the length, with barbs. 0.4 m a tile. */
function razorMaterial(factory) {
  return shared(factory, 'razor', () => {
    const W = 256;
    const H = 128;
    const { canvas, g } = canvas2d(W, H);
    g.strokeStyle = 'rgba(255, 255, 255, 1)';
    g.lineWidth = 2;
    const rnd = seeded(2207);
    for (let i = -1; i < 5; i++) {
      const cx = i * (W / 4) + W / 8;
      g.beginPath();
      g.ellipse(cx, H / 2, W / 6, H / 2 - 4, 0.25, 0, Math.PI * 2);
      g.stroke();
      for (let b = 0; b < 10; b++) { // barbs along the loop
        const a = rnd() * Math.PI * 2;
        const x = cx + Math.cos(a) * (W / 6);
        const y = H / 2 + Math.sin(a) * (H / 2 - 4);
        g.beginPath();
        g.moveTo(x - 5, y - 3);
        g.lineTo(x + 5, y + 3);
        g.stroke();
      }
    }
    const material = new THREE.MeshStandardMaterial({
      map: repeatingTexture(canvas), color: paletteColor(factory, 'ch2Razor', '#9aa1a6'),
      alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.4,
    });
    material.name = 'ch2:razor';
    return material;
  });
}

/** A coil of razor wire `length` long along X, its centre at height y: two crossed sheets. */
function razorCoil(factory, length, y, z = 0) {
  const coil = new THREE.Group();
  const size = 0.46;
  [Math.PI / 4, -Math.PI / 4].forEach((tilt) => {
    const geometry = new THREE.PlaneGeometry(length, size);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * length) / 0.6);
    const sheet = new THREE.Mesh(geometry, razorMaterial(factory));
    sheet.rotation.x = tilt;
    sheet.position.set(0, y, z);
    coil.add(sheet);
  });
  return coil;
}

/** Thin horizontal tube along X (a rail, a bar). */
function rail(factory, material, length, radius, y, z = 0) {
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 6);
  geometry.rotateZ(HALF_PI);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, y, z);
  return mesh;
}

/** Upright tube standing on (x, z). */
function post(material, radius, height, x, z) {
  const geometry = new THREE.CylinderGeometry(radius, radius, height, 6);
  geometry.translate(0, height / 2, 0);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, 0, z);
  return mesh;
}

/** One conifer: a trunk and three stacked cones, as one geometry 1 m tall (scaled per tree). */
function pineGeometry() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.018, 0.026, 0.22, 5);
  trunk.translate(0, 0.11, 0);
  parts.push(trunk);
  [[0.16, 0.36, 0.42], [0.36, 0.3, 0.34], [0.56, 0.22, 0.26], [0.74, 0.13, 0.26]].forEach(([base, radius, height]) => {
    const cone = new THREE.ConeGeometry(radius, height, 7, 1, false);
    cone.translate(0, base + height / 2, 0);
    parts.push(cone);
  });
  const positions = [];
  parts.forEach((part) => {
    const flat = part.index ? part.toNonIndexed() : part;
    positions.push(...flat.attributes.position.array);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class Compound {
  /**
   * Chain-link fence along the longer side of `size`, `size.h` tall, steel posts every 2.5 m,
   * a top rail and a coil of razor wire on arms leaning out toward the front (-Z).
   */
  static fence(ctx) {
    const { factory, size } = ctx;
    const steel = factory.material('ch2FencePost');
    return alongLength(size, (group, length) => {
      const height = size.h;
      const mesh = new THREE.PlaneGeometry(length, height);
      mesh.translate(0, height / 2, 0);
      const uv = mesh.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * length) / 0.5, (uv.getY(i) * height) / 0.5);
      const panel = new THREE.Mesh(mesh, chainLinkMaterial(factory));
      panel.renderOrder = 3;
      group.add(panel);
      const posts = Math.max(1, Math.round(length / 2.5));
      for (let i = 0; i <= posts; i++) {
        const x = -length / 2 + (length * i) / posts;
        group.add(post(steel, 0.045, height + 0.05, x, 0));
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.04), steel);
        arm.position.set(x, height + 0.2, -0.12);
        arm.rotation.x = -0.5;
        group.add(arm);
      }
      group.add(rail(factory, steel, length, 0.03, height - 0.04));
      group.add(rail(factory, steel, length, 0.02, 0.12));
      group.add(razorCoil(factory, length, height + 0.32, -0.2));
      group.traverse((node) => { node.castShadow = false; });
    });
  }

  /**
   * The compound's concrete wall, `size` as it stands: pilasters every 4 m on the front, a
   * coping along the top and razor wire above it.
   */
  static wall(ctx) {
    const { factory, size } = ctx;
    return alongLength(size, (group, length, depth) => {
      const concrete = factory.material('hqWall');
      const trim = factory.material('lowWall');
      group.add(factory.part(concrete, length, size.h - 0.2, depth, 0, 0, 0));
      group.add(factory.part(trim, length, 0.2, depth + 0.16, 0, size.h - 0.2, 0));
      const bays = Math.max(1, Math.round(length / 4));
      for (let i = 0; i <= bays; i++) {
        const x = -length / 2 + 0.2 + ((length - 0.4) * i) / bays;
        group.add(factory.part(trim, 0.42, size.h - 0.2, 0.16, x, 0, -depth / 2 - 0.08));
      }
      const posts = factory.material('ch2FencePost');
      for (let i = 0; i <= bays; i++) {
        const x = -length / 2 + 0.2 + ((length - 0.4) * i) / bays;
        group.add(post(posts, 0.035, 0.55, x, -depth / 2 + 0.15).translateY(size.h));
      }
      group.add(razorCoil(factory, length, size.h + 0.34, -depth / 2 + 0.15));
    });
  }

  /** A concrete gate pillar (or the beam between two): a block with a cap. */
  static pillar(ctx) {
    const { factory, size } = ctx;
    const group = new THREE.Group();
    group.add(factory.part(factory.material('hqWall'), size.w, size.h - 0.25, size.d, 0, 0, 0));
    group.add(factory.part(factory.material('lowWall'), size.w + 0.2, 0.25, size.d + 0.2, 0, size.h - 0.25, 0));
    return group;
  }

  /**
   * The company's office block: storeys of 3.5 m, a row of windows on every face, about a third
   * of them still lit, a dark band at every floor slab, a parapet with plant on the roof and the
   * glow of the lit ground floor lying on the tarmac in front. `size` is the whole block.
   */
  static office(ctx) {
    const { factory, size, prop } = ctx;
    const { w, h, d } = size;
    const block = new THREE.Group();
    const rnd = seeded(Math.floor(placeHash(prop, 3) * 1e6) + 11);
    const body = factory.material('ch2Office');
    const band = factory.material('ch2OfficeBand');
    const glass = factory.material('glass');
    block.add(factory.part(body, w, h, d, 0, 0, 0));
    const storey = 3.5;
    const floors = Math.max(1, Math.floor(h / storey));
    const faces = [
      { length: w, normal: [0, 0, -1] }, { length: w, normal: [0, 0, 1] },
      { length: d, normal: [-1, 0, 0] }, { length: d, normal: [1, 0, 0] },
    ];
    const spill = [];
    faces.forEach(({ length, normal }, faceIndex) => {
      const outward = (normal[2] !== 0 ? d : w) / 2;
      const bays = Math.max(1, Math.floor(length / 2.4));
      for (let floor = 0; floor < floors; floor++) {
        const y = floor * storey;
        // floor slab band, standing a little proud of the wall
        const slab = new THREE.Mesh(new THREE.BoxGeometry(length + 0.12, 0.35, 0.12), band);
        slab.position.set(0, y + storey - 0.2, outward + 0.04);
        for (let bay = 0; bay < bays; bay++) {
          const along = -length / 2 + (length * (bay + 0.5)) / bays;
          const lit = rnd();
          const level = lit < 0.3 ? 1 : lit < 0.42 ? 0.45 : 0;
          const pane = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.6, 0.06), level ? windowMaterial(factory, level) : glass);
          pane.position.set(along, y + 0.95 + 0.8, outward + 0.01);
          const sill = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.16), band);
          sill.position.set(along, y + 0.9, outward + 0.05);
          [pane, sill].forEach((mesh) => placeOnFace(mesh, normal));
          block.add(pane, sill);
          if (floor === 0 && level === 1 && faceIndex !== 1) {
            const p = faceToLocal(along, outward + 1.6, normal);
            spill.push({ x: p.x, z: p.z, w: 3, d: 3.4, turn: Math.atan2(normal[0], normal[2]) });
          }
        }
        placeOnFace(slab, normal);
        block.add(slab);
      }
    });
    // parapet and roof plant
    const roof = factory.material('ch2Roof');
    block.add(factory.part(band, w + 0.2, 0.7, 0.25, 0, h, -d / 2 + 0.02));
    block.add(factory.part(band, w + 0.2, 0.7, 0.25, 0, h, d / 2 - 0.02));
    block.add(factory.part(band, 0.25, 0.7, d, -w / 2 + 0.02, h, 0));
    block.add(factory.part(band, 0.25, 0.7, d, w / 2 - 0.02, h, 0));
    block.add(factory.part(roof, w * 0.3, 1.6, d * 0.25, -w * 0.18, h, d * 0.1));
    block.add(factory.part(roof, 1.6, 1.1, 1.2, w * 0.25, h, -d * 0.2));
    block.add(factory.part(roof, 1.6, 1.1, 1.2, w * 0.25, h, d * 0.15));
    const tank = factory.cylinder({ w: 2, h: 2.2, d: 2 }, 'ch2Roof', 10);
    tank.position.set(w * 0.22, h + 1.2, -d * 0.02);
    block.add(tank);
    block.add(factory.part(roof, 0.12, 1.2, 0.12, w * 0.22 - 0.7, h, -d * 0.02 - 0.7));
    block.add(factory.part(roof, 0.12, 1.2, 0.12, w * 0.22 + 0.7, h, -d * 0.02 + 0.7));
    block.traverse((node) => { if (node.isMesh) node.castShadow = false; });
    if (spill.length) {
      const color = Palette.color(glowSpec(factory, 'ch2Window').color).multiplyScalar(0.14);
      block.add(groundQuads(spill, lightMaterial(factory, 'window-spill', color)));
    }
    return block;
  }

  /**
   * A low company building of two storeys, the face with the doors and windows toward the
   * front (-Z): roller shutters and a door below, a row of windows above (some lit), plain
   * sides, a parapet and air-conditioning plant on the flat roof.
   */
  static lowBuilding(ctx) {
    const { factory, size, prop } = ctx;
    const { w, h, d } = size;
    const rnd = seeded(Math.floor(placeHash(prop, 5) * 1e6) + 29);
    const group = new THREE.Group();
    const wall = factory.material('ch2Works');
    const band = factory.material('ch2OfficeBand');
    const glass = factory.material('glass');
    const shutter = factory.material('ch2Shutter');
    const roof = factory.material('ch2Roof');
    group.add(factory.part(wall, w, h, d, 0, 0, 0));
    const front = -d / 2;
    // ground floor: two roller shutters, a door with a lit transom, windows between
    const bays = Math.max(3, Math.floor(w / 3.2));
    const spill = [];
    for (let bay = 0; bay < bays; bay++) {
      const x = -w / 2 + (w * (bay + 0.5)) / bays;
      if (bay === 1 || bay === bays - 2) {
        group.add(factory.part(shutter, 2.6, 2.8, 0.1, x, 0, front - 0.05));
        group.add(factory.part(band, 2.9, 0.3, 0.3, x, 2.8, front - 0.15));
      } else if (bay === Math.floor(bays / 2)) {
        group.add(factory.part(band, 1.1, 2.2, 0.08, x, 0, front - 0.04));
        group.add(factory.part(windowMaterial(factory, 1), 1.0, 0.35, 0.06, x, 2.3, front - 0.03));
        spill.push({ x, z: front - 1.4, w: 2.4, d: 2.6 });
      } else {
        const level = rnd() < 0.4 ? 0.6 : 0;
        group.add(factory.part(level ? windowMaterial(factory, level) : glass, 1.6, 1.2, 0.06, x, 1.1, front - 0.03));
      }
      // upper floor: a window in every bay, a third of them lit
      const lit = rnd();
      const level = lit < 0.34 ? 1 : lit < 0.45 ? 0.4 : 0;
      group.add(factory.part(level ? windowMaterial(factory, level) : glass, 1.8, 1.3, 0.06, x, 4.4, front - 0.03));
      group.add(factory.part(band, 2.0, 0.1, 0.18, x, 4.3, front - 0.09));
      if (level === 1) spill.push({ x, z: front - 2.2, w: 2.6, d: 3.2 });
    }
    group.add(factory.part(band, w + 0.1, 0.3, 0.14, 0, 3.6, front - 0.07));
    // the side walls: a few windows upstairs, so a side seen from a street is not a blank wall
    [-1, 1].forEach((side) => {
      const sideBays = Math.max(2, Math.floor(d / 3.4));
      for (let bay = 0; bay < sideBays; bay++) {
        const z = -d / 2 + (d * (bay + 0.5)) / sideBays;
        const lit = rnd();
        const level = lit < 0.3 ? 0.8 : 0;
        const pane = factory.part(level ? windowMaterial(factory, level) : glass, 0.06, 1.2, 1.5, side * (w / 2 + 0.03), 4.4, z);
        group.add(pane);
      }
    });
    // parapet and plant on the roof
    group.add(factory.part(band, w + 0.2, 0.6, 0.25, 0, h, front + 0.1));
    group.add(factory.part(band, w + 0.2, 0.6, 0.25, 0, h, d / 2 - 0.1));
    group.add(factory.part(band, 0.25, 0.6, d, -w / 2 + 0.1, h, 0));
    group.add(factory.part(band, 0.25, 0.6, d, w / 2 - 0.1, h, 0));
    for (let i = 0; i < 4; i++) {
      const x = -w / 2 + 2 + rnd() * (w - 4);
      const z = -d / 2 + 2 + rnd() * (d - 4);
      group.add(factory.part(roof, 1.4, 0.9, 1.1, x, h, z));
      const fan = factory.cylinder({ w: 0.8, h: 0.08, d: 0.8 }, 'ch2OfficeBand', 10);
      fan.position.set(x, h + 0.9, z);
      group.add(fan);
    }
    group.add(factory.part(roof, 0.5, 1.4, 0.5, -w * 0.3, h, d * 0.3));
    group.traverse((node) => { if (node.isMesh) node.castShadow = false; });
    if (spill.length) {
      const color = Palette.color(glowSpec(factory, 'ch2Window').color).multiplyScalar(0.12);
      group.add(groundQuads(spill, lightMaterial(factory, 'window-spill', color)));
    }
    return group;
  }

  /**
   * Dark woods filling `size` (a stretch of ground outside the fence): conifers 6 to 11 m tall,
   * about one every 9 m2, drawn as one instanced mesh. Seen as silhouettes against the fog.
   */
  static treeline(ctx) {
    const { factory, size, prop } = ctx;
    const geometry = shared(factory, 'pine-geometry', pineGeometry);
    const material = shared(factory, 'pine', () => {
      const made = new THREE.MeshStandardMaterial({ color: paletteColor(factory, 'ch2Pine', '#1b241f'), roughness: 1, metalness: 0, flatShading: true });
      made.name = 'ch2:pine';
      return made;
    });
    const rnd = seeded(Math.floor(placeHash(prop, 7) * 1e6) + 3);
    const count = Math.max(1, Math.round((size.w * size.d) / 9));
    const trees = new THREE.InstancedMesh(geometry, material, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const height = 6 + rnd() * 5;
      dummy.position.set((rnd() - 0.5) * size.w, 0, (rnd() - 0.5) * size.d);
      dummy.rotation.set((rnd() - 0.5) * 0.06, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.06);
      dummy.scale.set(height * (0.85 + rnd() * 0.35), height, height * (0.85 + rnd() * 0.35));
      dummy.updateMatrix();
      trees.setMatrixAt(i, dummy.matrix);
    }
    trees.instanceMatrix.needsUpdate = true;
    trees.castShadow = false;
    trees.receiveShadow = true;
    trees.frustumCulled = false;
    const group = new THREE.Group();
    group.add(trees);
    return group;
  }
}

/** Turns a mesh laid out on the -Z face (x along it, z = distance out) onto the face with `normal`. */
function placeOnFace(mesh, normal) {
  const p = mesh.position;
  const along = p.x;
  const out = p.z;
  const angle = Math.atan2(normal[0], normal[2]);
  mesh.rotation.y = angle;
  const q = faceToLocal(along, out, normal);
  p.set(q.x, p.y, q.z);
}

/** Point `along` the face and `out` from the centre, in the block's own space. */
function faceToLocal(along, out, normal) {
  // the face's "along" direction is its normal turned a quarter to the right
  const ax = -normal[2];
  const az = normal[0];
  return { x: normal[0] * out + ax * along, z: normal[2] * out + az * along };
}
