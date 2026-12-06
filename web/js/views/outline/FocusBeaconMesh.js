import * as THREE from 'three';

/**
 * The source mesh of a focus beacon: a tall upright beam standing above a prop, so a flat or tiny prop
 * (the key card) can still be seen from far away. It is a hand's width at the prop and widens upward, well past
 * the ceiling: slim when the player stands next to it, a few pixels wide and a hundred tall from across the floor. FocusOutlineViews draws it through the same outline factory
 * as the prop's outline (colour, pulse, x-ray). Spans `from` to `to` metres above the prop's position.
 * @param {{x?: number, y?: number, z?: number}} prop  a level prop entry
 */
export function focusBeaconMesh(prop, { from = 0.3, to = 10, radius = 0.07, topRadius = 0.42 } = {}) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(topRadius, radius, to - from, 10));
  mesh.position.set(prop.x ?? 0, (prop.y ?? 0) + (from + to) / 2, prop.z ?? 0);
  return mesh;
}
