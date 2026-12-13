import * as THREE from 'three';

/**
 * Refined-hero rig. Same idea and same skeleton interface as the game's HumanoidRig.js (one skinned mesh per hero,
 * every facet rigidly skinned to one joint, one shared material), with two differences:
 *   1. a hero may add helper joints under the seven standard ones (ponytail, braids, coat hem), so hair and cloth can
 *      move without a second mesh: still ONE SkinnedMesh and ONE draw call per hero;
 *   2. a facet may have more sides, a pitch, and a baked top-to-bottom shade (`opts`).
 * The seven standard joints keep their names, parents and pivots, so every pose the game already writes
 * (hips/chest/arms/legs `rotation.x`) works unchanged.
 */

// Metres in a 1.8 m bind pose. Facing is -Z. Identical to HumanoidRig.js.
export const BASE_JOINTS = Object.freeze([
  ['hips', null, 0, 0.86, 0],
  ['chest', 'hips', 0, 0.94, 0],
  ['head', 'chest', 0, 1.48, -0.06],
  ['leftArm', 'chest', -0.225, 1.38, 0],
  ['rightArm', 'chest', 0.225, 1.38, 0],
  ['leftLeg', 'hips', -0.103, 0.82, 0],
  ['rightLeg', 'hips', 0.103, 0.82, 0],
].map(row => Object.freeze(row)));

/** Helper joints a hero may ask for (by name). Pivots are absolute bind-pose positions, like BASE_JOINTS. */
export const EXTRA_JOINTS = Object.freeze({
  // Hero A: the back of the bob, and the coat skirt (one panel per leg, one for the hem tails).
  bob: ['bob', 'head', 0, 1.66, 0.05],
  // Hero B: ponytail in two links.
  tail1: ['tail1', 'head', 0, 1.765, 0.08],
  tail2: ['tail2', 'tail1', 0, 1.53, 0.2],
  // Hero C: two groups of braids, two links each.
  braidA1: ['braidA1', 'head', -0.05, 1.72, 0.1],
  braidA2: ['braidA2', 'braidA1', -0.05, 1.46, 0.15],
  braidB1: ['braidB1', 'head', 0.04, 1.72, 0.1],
  braidB2: ['braidB2', 'braidB1', 0.04, 1.46, 0.15],
  // Coat / jacket skirt. L and R swing with the legs, B flutters behind.
  hemL: ['hemL', 'hips', -0.1, 0.86, 0],
  hemR: ['hemR', 'hips', 0.1, 0.86, 0],
  hemB: ['hemB', 'hips', 0, 0.9, 0.1],
});

/** Joint table of one hero: the seven standard joints, then the helpers it asked for (parents always come first). */
export function jointsFor(extras = []) {
  const rows = [...BASE_JOINTS];
  const need = new Set(extras);
  const add = name => {
    if (rows.some(([n]) => n === name)) return;
    const row = EXTRA_JOINTS[name];
    if (!row) throw new Error('unknown joint ' + name);
    if (!rows.some(([n]) => n === row[1])) add(row[1]);
    rows.push(row);
  };
  for (const name of need) add(name);
  return rows;
}

/**
 * `addParts(part)` calls `part(joint, tint, x, y, z, width, height, depth, taper = 0.8, tilt = 0, opts)` once per shape
 * (same arguments as the game's, in the bind pose; x is stretched by `widthScale`).
 *
 * A plain call is a tapered prism (as before). opts (or a number = glow):
 *   sides = 5, pitch = 0 (rotation about X, radians), glow = 0, ao = 0.14 (bakes a darkening towards the bottom),
 *   caps = 'both' | 'top' | 'bottom' | 'none' (a cap hidden inside the body is never emitted),
 *   flat = false (true: every face has its own normal, so the low-poly cut shows; also adds a baked top-light),
 *   tone = 1 (brightness multiplier), plate = false | true | 'back' (one quad, 2 triangles, facing front/back).
 *
 * `opts.rings` makes it a loft instead: a skin over a stack of rings (listed bottom-to-top or top-to-bottom), one
 * vertex ring each, so a coat, an arm or a braid is one continuous surface with no gaps at the joins. A ring is
 * { y, w, d, cx = 0, cz = 0, joint, tint, tone, pleat, dy } in absolute bind-pose metres (w, d, cx are stretched by
 * `widthScale`); `joint` is a name, an array (one per vertex) or `(k, theta) => name`, so one skin can bend between two
 * bones; `tint` colours the band above that ring (in list order); `pleat` alternates the radius round the ring (cloth
 * folds); `dy` (array or `k => metres`) lifts single vertices (a ragged hem). Loft opts: sides = 6, phase = 0, arc =
 * [from, to] (an open sheet instead of a closed tube), flat, caps, ao, tone.
 */
export function buildHeroGeometry(widthScale, joints, addParts) {
  const positions = [], normals = [], colors = [], glows = [], skinIndices = [], weights = [], triangles = [];
  const color = new THREE.Color();
  const jointIndex = name => {
    const index = joints.findIndex(([n]) => n === name);
    if (index < 0) throw new Error('part on unknown joint ' + name);
    return index;
  };
  const pick = (spec, k, theta, fallback) => {
    const v = typeof spec === 'function' ? spec(k, theta) : Array.isArray(spec) ? spec[k] : spec;
    return v ?? fallback;
  };

  function emit(corners, boneIds, tint, tone, lowers, glow, normalsIn, flat) {
    // corners: [x,y,z]...; the triangle list is the caller's; here we only push one face's vertices.
    const base = positions.length / 3;
    for (let i = 0; i < corners.length; i++) {
      const c = corners[i], n = normalsIn[i];
      positions.push(c[0], c[1], c[2]);
      normals.push(n[0], n[1], n[2]);
      let shade;
      if (flat) shade = (0.84 + 0.16 * n[2]) * (0.9 + 0.1 * (n[1] * 0.5 + 0.5)) * (1 - lowers[i].ao * lowers[i].t);
      else shade = (0.9 + 0.1 * n[2]) * (1 - lowers[i].ao * lowers[i].t);
      color.setHex(tint).convertSRGBToLinear().multiplyScalar(shade * tone);
      colors.push(color.r, color.g, color.b);
      glows.push(glow);
      skinIndices.push(boneIds[i], 0, 0, 0);
      weights.push(1, 0, 0, 0);
    }
    return base;
  }

  const cross = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / len, n[1] / len, n[2] / len];
  };

  /** Skins `rings` ([{ points: [x,y,z][], bones: id[], tint, tone, t, ao }], bottom to top) into triangles. */
  function skin(rings, { closed, flat, caps, glow }) {
    const n = rings[0].points.length;
    const m = closed ? n : n - 1;
    // Smooth normals: average the faces round every ring vertex (a closed tube wraps).
    let smooth = null;
    const faceNormal = (r, k) => {
      const a = rings[r].points[k], b = rings[r].points[(k + 1) % n], c = rings[r + 1].points[(k + 1) % n];
      const d = rings[r + 1].points[k];
      const f1 = cross(a, b, c), f2 = cross(a, c, d);
      return [(f1[0] + f2[0]) / 2, (f1[1] + f2[1]) / 2, (f1[2] + f2[2]) / 2];
    };
    if (!flat) {
      smooth = rings.map(() => Array.from({ length: n }, () => [0, 0, 0]));
      for (let r = 0; r < rings.length - 1; r++) {
        for (let k = 0; k < m; k++) {
          const f = faceNormal(r, k);
          for (const [rr, kk] of [[r, k], [r, (k + 1) % n], [r + 1, k], [r + 1, (k + 1) % n]]) {
            for (let i = 0; i < 3; i++) smooth[rr][kk][i] += f[i];
          }
        }
      }
      for (const ring of smooth) for (const v of ring) {
        const len = Math.hypot(v[0], v[1], v[2]) || 1;
        v[0] /= len; v[1] /= len; v[2] /= len;
      }
    }
    const info = ring => ({ t: ring.t, ao: ring.ao });
    for (let r = 0; r < rings.length - 1; r++) {
      const lo = rings[r], hi = rings[r + 1];
      for (let k = 0; k < m; k++) {
        const k2 = (k + 1) % n;
        const corner = [lo.points[k], lo.points[k2], hi.points[k2], hi.points[k]];
        const bones = [lo.bones[k], lo.bones[k2], hi.bones[k2], hi.bones[k]];
        const lowers = [info(lo), info(lo), info(hi), info(hi)];
        let nrm;
        if (flat) { const f = faceNormal(r, k); nrm = [f, f, f, f]; }
        else nrm = [smooth[r][k], smooth[r][k2], smooth[r + 1][k2], smooth[r + 1][k]];
        const base = emit(corner, bones, lo.segTint, lo.tone, lowers, glow, nrm, flat);
        triangles.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    // Caps: a fan over a closed ring, flat, never emitted when the caller says it is hidden.
    if (closed) {
      const addCap = (ring, up, bandTint) => {
        const normal = [0, up ? 1 : -1, 0];
        const lows = ring.points.map(() => info(ring));
        const base = emit(ring.points, ring.bones, bandTint, ring.tone, lows, glow, ring.points.map(() => normal), flat);
        for (let k = 1; k < n - 1; k++) {
          // A fan from the first vertex, wound so that it faces outwards (up or down).
          const wound = cross(ring.points[0], ring.points[k], ring.points[k + 1])[1] * (up ? 1 : -1) >= 0;
          if (wound) triangles.push(base, base + k, base + k + 1);
          else triangles.push(base, base + k + 1, base + k);
        }
      };
      if (caps === 'both' || caps === 'top') addCap(rings[rings.length - 1], true, rings[rings.length - 2].segTint);
      if (caps === 'both' || caps === 'bottom') addCap(rings[0], false, rings[0].segTint);
    }
  }

  function part(joint, tint, x, y, z, width, height, depth, taper = 0.8, tilt = 0, opts = {}) {
    const o = typeof opts === 'number' ? { glow: opts } : opts;
    const { sides = 5, pitch = 0, glow = 0, ao = 0.14, caps = 'both', flat = false, tone = 1, plate = false } = o;
    const boneIndex = jointIndex(joint);

    if (plate) {
      // One quad, facing the front (-Z) or the back. Details that are only paint: pockets, seams, buckles, eyes.
      const hw = width / 2, hh = height / 2;
      const front = plate !== 'back';
      const sz = front ? -1 : 1;
      const th = hw * taper; // `taper` scales the top edge: a lapel is wide at the shoulder, narrow at the waist
      let pts = front ? [[hw, -hh], [-hw, -hh], [-th, hh], [th, hh]] : [[-hw, -hh], [hw, -hh], [th, hh], [-th, hh]];
      const cs = Math.cos(tilt), sn = Math.sin(tilt);
      pts = pts.map(([px, py]) => [x * widthScale + px * cs - py * sn, y + px * sn + py * cs, z]);
      const base = emit(pts, pts.map(() => boneIndex), tint, tone, pts.map(() => ({ t: 0, ao: 0 })), glow,
        pts.map(() => [0, 0, sz]), true);
      triangles.push(base, base + 1, base + 2, base, base + 2, base + 3);
      return;
    }

    let rings;
    let closed = true;
    if (o.rings) {
      const n = o.sides ?? 6;
      const phase = o.phase ?? 0;
      const arc = o.arc ?? null;
      closed = !arc;
      const count = closed ? n : n + 1;
      let spec = o.rings.map((ring, index) => ({ ring, index }));
      const descending = spec[spec.length - 1].ring.y < spec[0].ring.y;
      const top = Math.max(...o.rings.map(r => r.y)), bottom = Math.min(...o.rings.map(r => r.y));
      const span = Math.max(1e-6, top - bottom);
      rings = spec.map(({ ring }, index) => {
        const points = [], bones = [];
        for (let k = 0; k < count; k++) {
          const theta = arc ? arc[0] + (arc[1] - arc[0]) * k / n : phase + 2 * Math.PI * k / n;
          const pleat = ring.pleat ? 1 + ring.pleat * (k % 2 ? 1 : -1) : 1;
          const dy = pick(ring.dy, k, theta, 0);
          points.push([
            ((ring.cx ?? 0) + Math.sin(theta) * ring.w / 2 * pleat) * widthScale,
            ring.y + dy,
            (ring.cz ?? 0) + Math.cos(theta) * ring.d / 2 * pleat]);
          bones.push(jointIndex(pick(ring.joint, k, theta, joint)));
        }
        const seg = spec[index];
        return { points, bones, tone: (ring.tone ?? 1) * tone, t: (top - ring.y) / span, ao,
          segTint: ring.tint ?? tint, order: seg.index };
      });
      if (descending) {
        // Bring it to bottom-to-top; a band's colour belongs to the ring it was listed on, i.e. the one above it.
        rings.reverse();
        for (let i = 0; i < rings.length - 1; i++) { rings[i].segTint = rings[i + 1].segTint; rings[i].tone = rings[i + 1].tone; }
      }
    } else {
      const spread = sides === 4 ? 1.2 : 1;
      const phase = sides === 4 ? Math.PI / 4 : 0;
      const make = (yy, radius, t) => {
        const points = [];
        for (let k = 0; k < sides; k++) {
          const theta = phase + 2 * Math.PI * k / sides;
          let p = [Math.sin(theta) * radius * width / 2 * spread, yy * height, Math.cos(theta) * radius * depth / 2 * spread];
          if (pitch) p = [p[0], p[1] * Math.cos(pitch) - p[2] * Math.sin(pitch), p[1] * Math.sin(pitch) + p[2] * Math.cos(pitch)];
          const cz = Math.cos(tilt), sz = Math.sin(tilt);
          p = [p[0] * cz - p[1] * sz, p[0] * sz + p[1] * cz, p[2]];
          points.push([p[0] + x * widthScale, p[1] + y, p[2] + z]);
        }
        return { points, bones: points.map(() => boneIndex), tone, t, ao, segTint: tint };
      };
      rings = [make(-0.5, 1, 1), make(0.5, taper, 0)];
    }
    skin(rings, { closed, flat, caps: closed ? caps : 'none', glow });
  }

  addParts(part);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('glow', new THREE.Float32BufferAttribute(glows, 1));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setIndex(triangles);
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  // The game's sphere: the bind pose, the attack reach and the entire fall.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.65, 0), 1.75);
  return geometry;
}

/**
 * The game's rigidSkinMaterial (HumanoidRig.js), unchanged in behaviour: Lambert, vertex colours, one joint matrix
 * per vertex. Works with any bone count, so helper joints need no new shader.
 */
export function rigidSkinMaterial({ emissive = 0, emissiveIntensity = 0, fogDepthScale = 1, holdAtFar = false } = {}) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, skinning: true, emissive, emissiveIntensity });
  material.emissive.convertSRGBToLinear();
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvGlow = glow;')
      .replace('#include <fog_vertex>',
        '#include <fog_vertex>\n#ifdef USE_FOG\nfogDepth *= ' + fogDepthScale.toFixed(4) + ';\n#endif'
        + (holdAtFar ? '\ngl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999);' : ''))
      .replace('#include <skinbase_vertex>', 'mat4 boneMatX = getBoneMatrix(skinIndex.x);')
      .replace('#include <skinnormal_vertex>',
        'objectNormal = (bindMatrixInverse * (boneMatX * (bindMatrix * vec4(objectNormal, 0.0)))).xyz;')
      .replace('#include <skinning_vertex>',
        'transformed = (bindMatrixInverse * (boneMatX * (bindMatrix * vec4(transformed, 1.0)))).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vGlow;');
  };
  // Same key as the game's material: the compiled program is shared where both live in one renderer.
  material.customProgramCacheKey = () => 'rigid-skin-glow:' + fogDepthScale + (holdAtFar ? ':hold' : '');
  return material;
}

/** Skinned mesh + `bones` map ({ bone, pivot } by joint name), the same return shape as the game's createHumanoid. */
export function createHeroSkeleton(geometry, material, widthScale, joints) {
  const mesh = new THREE.SkinnedMesh(geometry, material);
  const bones = new Map();
  for (const [name, parent, x, y, z] of joints) {
    const bone = new THREE.Bone();
    bone.name = name;
    const pivot = new THREE.Vector3(x * widthScale, y, z);
    bone.position.copy(pivot);
    if (parent) bone.position.sub(bones.get(parent).pivot);
    (bones.get(parent)?.bone ?? mesh).add(bone);
    bones.set(name, { bone, pivot });
  }
  mesh.bind(new THREE.Skeleton([...bones.values()].map(({ bone }) => bone)));
  return { mesh, bones };
}
