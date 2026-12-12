import * as THREE from 'three';

const ATTRIBUTES = Object.freeze([['position', 3], ['normal', 3], ['uv', 2]]);

/**
 * Joins the meshes a ModelKit has collected so far into one mesh per material and moving part, so a
 * model made of many small shapes costs a draw call per material and not per shape. The kit bakes
 * every shape into weapon space, so joining them is only a matter of putting the corners in one list.
 * Call it right before `kit.build`.
 * @param {ModelKit} kit
 */
export function fuseParts(kit) {
  const groups = new Map();
  for (const mesh of kit.root.children.slice()) {
    if (!mesh.isMesh) continue;
    const key = mesh.material.uuid + '|' + (mesh.userData.part ?? '');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(mesh);
  }
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const geometries = meshes.map(mesh => (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry));
    const corners = geometries.reduce((sum, geometry) => sum + geometry.attributes.position.count, 0);
    const fused = new THREE.BufferGeometry();
    for (const [name, size] of ATTRIBUTES) {
      const values = new Float32Array(corners * size);
      let offset = 0;
      for (const geometry of geometries) {
        const attribute = geometry.attributes[name];
        if (attribute) values.set(attribute.array.subarray(0, attribute.count * size), offset);
        offset += geometry.attributes.position.count * size;
      }
      fused.setAttribute(name, new THREE.BufferAttribute(values, size));
    }
    const first = meshes[0];
    const mesh = new THREE.Mesh(fused, first.material);
    mesh.userData = first.userData;
    for (const old of meshes) {
      kit.root.remove(old);
      old.geometry.dispose();
    }
    for (const geometry of geometries) geometry.dispose();
    kit.root.add(mesh);
  }
}
