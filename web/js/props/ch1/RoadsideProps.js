import * as THREE from 'three';
import { MARK, QuadSheet, markMaterial } from './Decals.js';
import { forestOf } from './ForestProps.js';
import { blink, emitterColor, glowSheetMaterial, lampMaterial, warmMaterial } from './Lighting.js';
import {
  DEG, animate, clamp01, cloud, colourTexture, dataTexture, glowing, hash01, makeCanvas,
  paintedOnce, part, smoothstep, stick, wetMaterial,
} from './Shared.js';
import { carMaterials } from './VehicleModel.js';
import { lightCone } from './Weather.js';

/** A lamp that is failing: mostly on, dipping, sometimes almost out, never regular. */
function stutter(time) {
  const n = Math.sin(time * 11.3) + Math.sin(time * 6.7 + 1.9) + Math.sin(time * 29.1 + 0.3);
  return n > 0.5 ? 1 : n > -0.6 ? 0.45 : 0.06;
}

/** Galvanised steel that has stood in the rain for years: grey, streaked with rust, green at the foot. */
function railTextures() {
  return paintedOnce('rail', () => {
    const S = 256;
    const colour = makeCanvas(S, S);
    const rough = makeCanvas(S, S);
    const cg = colour.getContext('2d');
    const rg = rough.getContext('2d');
    const broad = cloud(S, S, 4, 4, 4, 701);
    const fine = cloud(S, S, 48, 48, 2, 702);
    const rust = cloud(S, S, 8, 3, 4, 703);
    const cd = cg.createImageData(S, S);
    const rd = rg.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      const height = 1 - y / S;
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        let r = 128 + 40 * (broad[i] - 0.5) + 24 * (fine[i] - 0.5);
        let g = r + 2;
        let b = r + 4;
        const eaten = smoothstep(0.5, 0.66, rust[i]);
        r += (104 * (0.6 + fine[i]) - r) * eaten;
        g += (62 * (0.6 + fine[i]) - g) * eaten;
        b += (38 * (0.6 + fine[i]) - b) * eaten;
        const green = smoothstep(0.35, 0.0, height) * smoothstep(0.4, 0.6, broad[i]);
        r += (46 - r) * green * 0.7;
        g += (62 - g) * green * 0.7;
        b += (38 - b) * green * 0.7;
        cd.data[i * 4] = r;
        cd.data[i * 4 + 1] = g;
        cd.data[i * 4 + 2] = b;
        cd.data[i * 4 + 3] = 255;
        rd.data[i * 4] = rd.data[i * 4 + 1] = rd.data[i * 4 + 2] = 255 * clamp01(0.32 + 0.55 * eaten + 0.4 * green);
        rd.data[i * 4 + 3] = 255;
      }
    }
    cg.putImageData(cd, 0, 0);
    rg.putImageData(rd, 0, 0);
    return { map: colourTexture(colour), roughnessMap: dataTexture(rough) };
  });
}

/**
 * Turns everything a builder made into ONE mesh in the rusty-rail material: the pieces keep their
 * shape, the texture is laid over them by position so rust runs across posts and rail alike.
 */
function weatheredSteel(factory, group) {
  group.updateMatrixWorld(true);
  const positions = [];
  const normals = [];
  const uvs = [];
  const point = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();
  group.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    normalMatrix.getNormalMatrix(mesh.matrixWorld);
    const p = geometry.attributes.position;
    const n = geometry.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
      positions.push(point.x, point.y, point.z);
      uvs.push((point.x + point.z) * 0.45, point.y * 0.9);
      point.fromBufferAttribute(n, i).applyMatrix3(normalMatrix).normalize();
      normals.push(point.x, point.y, point.z);
    }
  });
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const textures = railTextures();
  const steel = new THREE.Mesh(merged, wetMaterial(factory, 'rail', () => ({
    map: textures.map, roughnessMap: textures.roughnessMap, envMapIntensity: 0.5, side: THREE.DoubleSide,
  })));
  steel.castShadow = true;
  steel.receiveShadow = true;
  steel.userData.dynamic = true;
  return steel;
}

export class RoadsideProps {
  static fitRailModel({ object, size }, nominalLength) {
    const alongZ = size.d >= size.w;
    object.rotation.y += alongZ ? 0 : Math.PI / 2;
    object.scale.z *= (alongZ ? size.d : size.w) / nominalLength;
  }

  /** Steel guard rail along the longer side of `size`: posts every 2 m and one rail. */
  static guardrailLegacy(ctx) {
    return RoadsideProps._rail(ctx, false);
  }

  /** Guard rail that something drove through: one end of the rail is bent to the ground. */
  static guardrailBrokenLegacy(ctx) {
    return RoadsideProps._rail(ctx, true);
  }

  static _rail(ctx, broken) {
    const { factory, size } = ctx;
    const alongZ = size.d >= size.w;
    const length = alongZ ? size.d : size.w;
    const rail = new THREE.Group();
    const posts = Math.max(2, Math.round(length / 2) + 1);
    for (let i = 0; i < posts; i++) {
      const at = -length / 2 + (length * i) / (posts - 1);
      const post = part(factory, 'ch1Rail', 0.1, size.h, 0.1, 0, 0, at);
      if (broken && i >= posts - 2) post.rotation.x = 35 * DEG;
      rail.add(post);
    }
    const kept = broken ? length * 0.6 : length;
    rail.add(part(factory, 'ch1Rail', 0.06, 0.28, kept, 0, size.h - 0.34, -length / 2 + kept / 2));
    if (broken) {
      const bent = part(factory, 'ch1Rust', 0.06, 0.28, length * 0.42, 0, 0, 0);
      bent.position.set(0.25, size.h * 0.32, length / 2 - length * 0.2);
      bent.rotation.set(-22 * DEG, 14 * DEG, 0);
      rail.add(bent);
    }
    if (!alongZ) rail.rotation.y = Math.PI / 2;
    const group = new THREE.Group();
    group.add(rail);
    return group;
  }

  /** Concrete road barrier with a faded warning stripe. */
  static barrier(ctx) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const barrier = new THREE.Group();
    barrier.add(part(factory, 'ch1Barrier', w, h * 0.3, d, 0, 0, 0));
    barrier.add(part(factory, 'ch1Barrier', w, h * 0.7, d * 0.5, 0, h * 0.3, 0));
    barrier.add(part(factory, 'ch1BarrierStripe', w * 0.96, h * 0.16, d * 0.52, 0, h * 0.62, 0));
    return barrier;
  }

  /** The same barrier, knocked onto its side. */
  static barrierFallen(ctx) {
    const { prop, size } = ctx;
    const barrier = RoadsideProps.barrier(ctx);
    barrier.rotation.x = (88 + 6 * hash01(prop, 1)) * DEG;
    barrier.position.y = size.d * 0.5;
    const group = new THREE.Group();
    group.add(barrier);
    return group;
  }


  /** Litter: bags, boxes and loose sheets scattered over the footprint the level gives. */
  static trash(ctx) {
    const { factory, size, prop } = ctx;
    const pile = new THREE.Group();
    const count = 6 + Math.floor(hash01(prop, 1) * 5);
    for (let i = 0; i < count; i++) {
      const pale = hash01(prop, 10 + i) < 0.35;
      const flat = hash01(prop, 20 + i) < 0.4;
      const w = flat ? 0.3 + 0.3 * hash01(prop, 30 + i) : 0.25 + 0.45 * hash01(prop, 30 + i);
      const h = flat ? 0.02 : 0.15 + size.h * 0.6 * hash01(prop, 40 + i);
      const d = flat ? 0.2 + 0.25 * hash01(prop, 50 + i) : 0.25 + 0.35 * hash01(prop, 50 + i);
      const piece = part(
        factory, pale ? 'ch1TrashPale' : 'ch1Trash', w, h, d,
        (hash01(prop, 60 + i) - 0.5) * size.w, 0, (hash01(prop, 70 + i) - 0.5) * size.d
      );
      piece.rotation.y = hash01(prop, 80 + i) * Math.PI;
      if (!flat) piece.rotation.z = (hash01(prop, 90 + i) - 0.5) * 30 * DEG;
      piece.castShadow = !flat;
      pile.add(piece);
    }
    return pile;
  }

  /** Bend warning board whose chevrons point to the right of someone facing it. */
  static turnSignRight(ctx) {
    return RoadsideProps._turnSign(ctx, -1);
  }

  /** Bend warning board whose chevrons point to the left of someone facing it. */
  static turnSignLeft(ctx) {
    return RoadsideProps._turnSign(ctx, 1);
  }

  /**
   * A dark board on two posts with three faintly glowing chevrons (palette greybox.ch1Sign).
   * It has no light of its own: it is a marker to walk toward, not a lamp. Front toward -Z;
   * `direction` is +1 when the chevrons point toward +X, -1 toward -X.
   */
  static _turnSign(ctx, direction) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const boardHeight = Math.min(0.55, h * 0.34);
    const sign = new THREE.Group();
    [-1, 1].forEach((side) => sign.add(part(factory, 'ch1Pole', 0.07, h, 0.07, side * w * 0.36, 0, d / 2)));
    sign.add(part(factory, 'ch1Pole', w, boardHeight, d, 0, h - boardHeight, 0));

    const paint = warmMaterial(factory, 'ch1Sign');
    const centreY = h - boardHeight / 2;
    const arm = boardHeight * 0.3;
    const bar = new THREE.BoxGeometry(arm * 2 * Math.SQRT2 * 0.5 + 0.05, 0.06, 0.02);
    [-1, 0, 1].forEach((slot) => {
      [-1, 1].forEach((half) => {
        const stroke = glowing(bar, paint);
        stroke.position.set(slot * w * 0.28, centreY + half * arm * 0.5, -d / 2 - 0.012);
        stroke.rotation.z = -half * direction * (Math.PI / 4);
        sign.add(stroke);
      });
    });
    return sign;
  }

  /**
   * Street lamp on the shoulder, its arm reaching over the road (toward -Z). `mode`:
   * 'dead' (most of them), 'stutter' (one, flickering unevenly, with a cone of lit fog under it
   * and its light lying on the wet road) or 'fallen' (the post lies across the shoulder).
   * The light is faked: a glowing head, a cone and a patch on the road, no real light.
   */
  static lamp(ctx, mode) {
    const { factory, prop } = ctx;
    const post = new THREE.Group();
    const pole = stick(factory, 'ch1Pole', new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 6.2, 0), 0.07, 6);
    const arm = stick(factory, 'ch1Pole', new THREE.Vector3(0, 6.1, 0), new THREE.Vector3(0, 6.35, -1.7), 0.045, 5);
    const lit = mode === 'stutter';
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.1, 0.62),
      lit ? lampMaterial(factory, 'ch1Lamp', '#ffd9a0', stutter) : factory.material('ch1Pole')
    );
    head.position.set(0, 6.3, -1.95);
    post.add(pole, arm, head);
    post.add(part(factory, 'ch1Rust', 0.3, 0.5, 0.3, 0, 0, 0));
    if (lit) {
      const cone = lightCone(emitterColor(factory, 'ch1Lamp', '#ffd9a0'), 6.4, 2.8, 0.014);
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(0, 6.25, -1.95);
      const base = cone.material.color.clone();
      animate(factory, (time) => cone.material.color.copy(base).multiplyScalar(stutter(time)));
      post.add(cone);
      const pool = new QuadSheet().floor(MARK.soft, 0, -1.95, 9, 9, 0, 0.06 - prop.y);
      const light = pool.mesh(glowSheetMaterial(factory, 'ch1Lamp', '#ffd9a0', 0.09, stutter));
      light.renderOrder = 5;
      post.add(light);
    }
    if (mode === 'fallen') {
      post.rotation.set(-(84 + 4 * hash01(prop, 1)) * DEG, 0, 0);
      post.position.y = 0.12;
      const lying = new THREE.Group();
      lying.add(post);
      // glass from the head where it hit the road
      const sheet = new QuadSheet().floor(MARK.glass, 0, -6.4, 1.6, 1.6, hash01(prop, 2) * 6, 0.05);
      lying.add(sheet.mesh(markMaterial(factory)));
      return lying;
    }
    post.rotation.set((hash01(prop, 3) - 0.5) * 0.05, 0, (hash01(prop, 4) - 0.5) * 0.07);
    return post;
  }

  /** Traffic cone with a reflective band; some lie on their side. */
  static cone(ctx) {
    const { factory, prop } = ctx;
    const cone = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.15, 0.62, 8), factory.material('ch1Cone'));
    body.position.y = 0.33;
    body.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.105, 0.13, 8), carMaterials(factory).bright);
    band.position.y = 0.4;
    band.userData.dynamic = true;
    cone.add(body, band, part(factory, 'ch1Cone', 0.36, 0.03, 0.36, 0, 0, 0));
    if (hash01(prop, 1) < 0.45) {
      cone.rotation.set(0, hash01(prop, 2) * 6, Math.PI / 2 - 0.12);
      cone.position.y = 0.16;
    } else {
      cone.rotation.y = hash01(prop, 2) * 6;
    }
    const placed = new THREE.Group();
    placed.add(cone);
    return placed;
  }

  /**
   * Warning sign at the roadside, facing -Z: a reflective plate that jumps out of the dark when
   * the torch finds it, shot through, on a post that leans. One in three has been knocked flat.
   */
  static sign(ctx) {
    const { factory, prop } = ctx;
    const sign = new THREE.Group();
    sign.add(stick(factory, 'ch1Pole', new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 2.3, 0), 0.035, 5));
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.02), carMaterials(factory).bright);
    plate.position.set(0, 2.0, -0.04);
    plate.rotation.z = Math.PI / 4;
    plate.userData.dynamic = true;
    sign.add(plate);
    const holes = new QuadSheet().add(MARK.holes, [0.3, 1.7, -0.06], [-0.3, 1.7, -0.06], [-0.3, 2.3, -0.06], [0.3, 2.3, -0.06], [0, 0, -1]);
    sign.add(holes.mesh(markMaterial(factory)));
    if (hash01(prop, 1) < 0.34) {
      sign.rotation.set(-(86 + 3 * hash01(prop, 2)) * DEG, hash01(prop, 3) * 0.8, 0);
      sign.position.y = 0.06;
    } else {
      sign.rotation.set((hash01(prop, 4) - 0.5) * 0.3, 0, (hash01(prop, 5) - 0.5) * 0.4);
    }
    const placed = new THREE.Group();
    placed.add(sign);
    return placed;
  }

  /** Road-works warning lamp left standing by a barrier: a slow amber blink low down in the fog. */
  static beacon(ctx) {
    const { factory } = ctx;
    const beacon = new THREE.Group();
    beacon.add(part(factory, 'ch1Cone', 0.3, 0.06, 0.3, 0, 0, 0));
    beacon.add(stick(factory, 'ch1Pole', new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.9, 0), 0.025, 5));
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 8), lampMaterial(factory, 'ch1Hazard', '#ff9a2a', blink));
    lamp.position.y = 0.96;
    beacon.add(lamp);
    const pool = new QuadSheet().floor(MARK.soft, 0, 0, 5, 5, 0, 0.06);
    const light = pool.mesh(glowSheetMaterial(factory, 'ch1Hazard', '#ff9a2a', 0.05, blink));
    light.renderOrder = 7;
    beacon.add(light);
    return beacon;
  }

  /** Crash barrier: the old shape, now one piece of rusty, mossy steel (chapter 1 road levels only). */
  static guardrail(ctx) {
    const built = RoadsideProps.guardrailLegacy(ctx);
    return forestOf(ctx.factory).roads.length === 0 ? built : weatheredSteel(ctx.factory, built);
  }

  static guardrailBroken(ctx) {
    const built = RoadsideProps.guardrailBrokenLegacy(ctx);
    return forestOf(ctx.factory).roads.length === 0 ? built : weatheredSteel(ctx.factory, built);
  }
}
