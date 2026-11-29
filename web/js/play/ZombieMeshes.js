import * as THREE from 'three';
import { advanceZombiePhase, zombieAppearance, zombiePose, ZOMBIE_TIMING } from './zombieMotion.js';

// Metres in a 1.8 m bind pose. Facing is -Z, as in the online snapshots.
const joints = [
  ['hips', null, 0, 0.86, 0],
  ['chest', 'hips', 0, 0.94, 0],
  ['head', 'chest', 0, 1.48, -0.06],
  ['leftArm', 'chest', -0.225, 1.38, 0],
  ['rightArm', 'chest', 0.225, 1.38, 0],
  ['leftLeg', 'hips', -0.103, 0.82, 0],
  ['rightLeg', 'hips', 0.103, 0.82, 0],
];

function buildGeometry(look) {
  const positions = [], normals = [], colors = [], skinIndices = [], weights = [], triangles = [];
  const color = new THREE.Color();
  function part(joint, tint, x, y, z, width, height, depth, taper = 0.8, tilt = 0) {
    const facets = new THREE.CylinderGeometry(taper, 1, 1, 5);
    facets.scale(width / 2 * look.width, height, depth / 2);
    facets.rotateZ(tilt);
    facets.translate(x * look.width, y, z);
    const position = facets.getAttribute('position');
    const normal = facets.getAttribute('normal');
    const boneIndex = joints.findIndex(([name]) => name === joint);
    const start = positions.length / 3;
    for (let i = 0; i < facets.index.count; i++) triangles.push(start + facets.index.getX(i));
    for (let i = 0; i < position.count; i++) {
      positions.push(position.getX(i), position.getY(i), position.getZ(i));
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      color.setHex(tint).convertSRGBToLinear().multiplyScalar(0.9 + 0.1 * normal.getZ(i));
      colors.push(color.r, color.g, color.b);
      skinIndices.push(boneIndex, 0, 0, 0);
      weights.push(1, 0, 0, 0);
    }
    facets.dispose();
  }

  part('hips', look.trousers, 0, 0.85, 0, 0.38, 0.19, 0.24, 1.1);
  part('chest', look.coat, 0, 1.19, 0, 0.43, 0.54, 0.27, 1.25);
  part('chest', look.coat, 0, 1.05, -0.04, 0.36 * (look.abdomen ?? 1), 0.25,
    0.22 * (look.abdomen ?? 1), 0.83);
  part('chest', 0x523533, -0.082, 1.24, -0.122, 0.13, 0.15, 0.064, 0.57, -0.32);
  part('head', look.skin, 0, 1.605, -0.075, 0.238, 0.29, 0.22, 0.9, -0.07);
  part('head', 0x384039, 0.01, 1.713, -0.067, 0.238, 0.09, 0.224, 0.73, -0.07);
  part('head', 0x533530, 0, 1.523, -0.163, 0.136, 0.065, 0.059, 0.86);
  for (const side of [-1, 1]) {
    const arm = side < 0 ? 'leftArm' : 'rightArm';
    const leg = side < 0 ? 'leftLeg' : 'rightLeg';
    part('head', 0x322e2d, side * 0.052, 1.625, -0.171, 0.068, 0.056, 0.04);
    part('head', 0x9e967d, side * 0.052, 1.622, -0.188, 0.023, 0.019, 0.016);
    part(arm, look.coat, side * 0.255, 1.275, 0, 0.155, 0.31, 0.18, 1.15, side * 0.15);
    part(arm, look.skin, side * 0.287, 1.01, -0.034, 0.105, 0.35, 0.118, 1.2, side * 0.09);
    part(arm, look.skin, side * 0.304, 0.834, -0.075, 0.113, 0.12, 0.12, 0.95);
    part(leg, look.trousers, side * 0.106, 0.601, 0, 0.182, 0.46, 0.205, 1.08);
    part(leg, side < 0 ? look.skin : look.trousers, side * 0.11, 0.255, 0.01, 0.141, 0.39, 0.154, 1.25);
    part(leg, 0x303032, side * 0.11, 0.068, -0.053, 0.166, 0.136, 0.28, 0.84);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setIndex(triangles);
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  // Includes the attack reach and the entire fall, not just the bind pose.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.65, 0), 1.75);
  return geometry;
}

// Every vertex has one rigid joint. Avoid fetching the other three joint matrices.
function zombieMaterial(emissive = 0, emissiveIntensity = 0) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, skinning: true, emissive, emissiveIntensity });
  material.emissive.convertSRGBToLinear();
  material.onBeforeCompile = shader => {
    // Keep a little more silhouette contrast in dense fog. Distant meshes still fade out.
    shader.vertexShader = shader.vertexShader
      .replace('#include <fog_vertex>', THREE.ShaderChunk.fog_vertex.replace('-mvPosition.z', '-mvPosition.z * 0.85'))
      .replace('#include <skinbase_vertex>', 'mat4 boneMatX = getBoneMatrix(skinIndex.x);')
      .replace('#include <skinnormal_vertex>',
        'objectNormal = (bindMatrixInverse * (boneMatX * (bindMatrix * vec4(objectNormal, 0.0)))).xyz;')
      .replace('#include <skinning_vertex>',
        'transformed = (bindMatrixInverse * (boneMatX * (bindMatrix * vec4(transformed, 1.0)))).xyz;');
  };
  return material;
}

export class ZombieMeshes {
  constructor() {
    this.geometries = new Map();
    this.material = zombieMaterial();
    this.hitMaterial = zombieMaterial(0xb64e40, 0.3);
  }

  create(type, height) {
    const look = zombieAppearance(type);
    if (!look) return null;
    if (!this.geometries.has(type)) this.geometries.set(type, buildGeometry(look));
    const mesh = new THREE.SkinnedMesh(this.geometries.get(type), this.material);
    const bones = new Map();
    for (const [name, parent, x, y, z] of joints) {
      const bone = new THREE.Bone();
      const pivot = new THREE.Vector3(x * look.width, y, z);
      bone.position.copy(pivot);
      if (parent) bone.position.sub(bones.get(parent).pivot);
      (bones.get(parent)?.bone ?? mesh).add(bone);
      bones.set(name, { bone, pivot });
    }
    mesh.bind(new THREE.Skeleton([...bones.values()].map(({ bone }) => bone)));
    const scale = height / 1.8;
    mesh.scale.set(scale, scale * look.stature, scale);
    mesh.name = 'enemy:' + type;
    return new ZombieView(mesh, bones, look, this);
  }

  dispose() {
    for (const geometry of this.geometries.values()) geometry.dispose();
    this.geometries.clear();
    this.material.dispose();
    this.hitMaterial.dispose();
  }
}

class ZombieView {
  constructor(mesh, bones, look, assets) {
    this.mesh = mesh;
    this.bones = bones;
    this.look = look;
    this.assets = assets;
    this.phase = 0;
    this.gait = 0;
  }

  update(dt, distance, attackAge, hitAge, deathAge) {
    this.phase = advanceZombiePhase(this.phase, distance, this.look.stride);
    const speed = dt > 0 ? Math.min(1, distance / dt * 2) : 0;
    this.gait += (speed - this.gait) * Math.min(1, dt * 12);
    const pose = zombiePose(this.phase, this.gait, attackAge, deathAge);
    const hips = this.bones.get('hips').bone;
    hips.rotation.x = pose.fall;
    hips.position.y = 0.86 - 0.72 * Math.sin(pose.fall);
    const chest = this.bones.get('chest').bone;
    chest.rotation.x = -this.look.hunch + pose.lean;
    chest.rotation.z = Math.sin(this.phase) * this.gait * 0.06;
    for (const limb of ['leftArm', 'rightArm', 'leftLeg', 'rightLeg']) {
      this.bones.get(limb).bone.rotation.x = pose[limb];
    }
    this.mesh.material = hitAge < ZOMBIE_TIMING.hit ? this.assets.hitMaterial : this.assets.material;
  }

  dispose() {
    this.mesh.skeleton.boneTexture?.dispose();
  }
}
