import * as THREE from 'three';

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

export function buildHumanoidGeometry(widthScale, addParts) {
  const positions = [], normals = [], colors = [], skinIndices = [], weights = [], triangles = [];
  const color = new THREE.Color();
  function part(joint, tint, x, y, z, width, height, depth, taper = 0.8, tilt = 0) {
    const facets = new THREE.CylinderGeometry(taper, 1, 1, 5);
    facets.scale(width / 2 * widthScale, height, depth / 2);
    facets.rotateZ(tilt);
    facets.translate(x * widthScale, y, z);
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

  addParts(part);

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
export function rigidSkinMaterial({ emissive = 0, emissiveIntensity = 0, fogDepthScale = 1 } = {}) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, skinning: true, emissive, emissiveIntensity });
  material.emissive.convertSRGBToLinear();
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <fog_vertex>',
        '#include <fog_vertex>\n#ifdef USE_FOG\nvFogDepth *= ' + fogDepthScale.toFixed(4) + ';\n#endif')
      .replace('#include <skinbase_vertex>', 'mat4 boneMatX = getBoneMatrix(skinIndex.x);')
      .replace('#include <skinnormal_vertex>',
        'objectNormal = (bindMatrixInverse * (boneMatX * (bindMatrix * vec4(objectNormal, 0.0)))).xyz;')
      .replace('#include <skinning_vertex>',
        'transformed = (bindMatrixInverse * (boneMatX * (bindMatrix * vec4(transformed, 1.0)))).xyz;');
  };
  material.customProgramCacheKey = () => 'rigid-skin:' + fogDepthScale;
  return material;
}

export function createHumanoid(geometry, material, widthScale) {
  const mesh = new THREE.SkinnedMesh(geometry, material);
  const bones = new Map();
  for (const [name, parent, x, y, z] of joints) {
    const bone = new THREE.Bone();
    const pivot = new THREE.Vector3(x * widthScale, y, z);
    bone.position.copy(pivot);
    if (parent) bone.position.sub(bones.get(parent).pivot);
    (bones.get(parent)?.bone ?? mesh).add(bone);
    bones.set(name, { bone, pivot });
  }
  mesh.bind(new THREE.Skeleton([...bones.values()].map(({ bone }) => bone)));
  return { mesh, bones };
}
