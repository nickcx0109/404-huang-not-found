import * as THREE from 'three';

/**
 * The source mesh of a focus beacon: a slim upright column standing above a prop, so a flat or tiny prop
 * (the key card) can still be seen from far away. FocusOutlineViews draws it through the same outline factory
 * as the prop's outline (colour, pulse, x-ray). Spans `from` to `to` metres above the prop's position.
 * @param {{x?: number, y?: number, z?: number}} prop  a level prop entry
 */
export function focusBeaconMesh(prop, { from = 0.3, to = 2.6, radius = 0.18 } = {}) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, to - from, 10));
  mesh.position.set(prop.x ?? 0, (prop.y ?? 0) + (from + to) / 2, prop.z ?? 0);
  return mesh;
}
