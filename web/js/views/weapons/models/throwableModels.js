import * as THREE from 'three';
import { fuseParts } from './fuseParts.js';
import { pineappleBlocks } from './pineappleShell.js';

// The two things thrown by hand, built from simple shapes (see ModelKit). One model serves the hand,
// the ground (standardPickupModels) and the flight (ThrownModels). The origin is the middle of the
// item; +Z is the side turned to the player who holds it.

/** A shape turned round the Y axis from its outline, [radius, y] pairs from the bottom up. */
function turned(kit, outline, color, { sides = 12, ...options } = {}) {
  const points = outline.map(([radius, y]) => new THREE.Vector2(radius, y));
  return kit.add(new THREE.LatheGeometry(points, sides), color, [0, 0, 0], options);
}

/** The grenade's body outline: an egg, a little fuller below the middle. */
const eggRadius = y => 0.031 * Math.sqrt(1 - Math.pow(Math.abs(y + 0.002) / 0.045, 2.4));

/**
 * Fragmentation grenade: a cast body cut into blocks, the fuze screwed into its neck, the safety lever
 * lying down its side and the pin with its pull ring through the fuze. Parts: pin (pulled before the throw).
 */
export function buildGrenade(kit) {
  const cast = { flat: true, roughness: 0.75, metalness: 0.2 };
  const steel = { roughness: 0.5, metalness: 0.5 };
  const rows = [-0.034, -0.021, -0.008, 0.005, 0.018, 0.03];
  // the body under the blocks is what shows in the grooves
  turned(kit, [[0, -0.038], [0.014, -0.037], [eggRadius(-0.034), -0.034],
    ...rows.slice(1, -1).map(y => [eggRadius(y), y]),
    [eggRadius(0.03), 0.03], [0.014, 0.036], [0.0125, 0.038]], 'grenade_olive_dark', { sides: 10, look: cast });
  const blocks = new THREE.BufferGeometry();
  const corners = pineappleBlocks({ radiusAt: eggRadius, rows, columns: 8 });
  blocks.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  blocks.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(corners.length / 3 * 2), 2));
  blocks.computeVertexNormals();
  kit.add(blocks, 'grenade_olive', [0, 0, 0], { look: cast });

  // fuze: a collar on the neck, the fuze body, and the lugs the lever hooks under
  kit.cylinder(0.0125, 0.0135, 0.009, 'gun_steel', [0, 0.0415, 0], { axis: 'y', sides: 8, look: steel });
  kit.cylinder(0.0085, 0.0095, 0.019, 'gun_steel', [0, 0.0555, 0], { axis: 'y', sides: 8, look: steel });
  kit.box([0.008, 0.005, 0.017], 'gun_steel', [-0.007, 0.0655, 0], { look: steel });
  // safety lever: over the fuze, then down the right side of the body (the palm's side), a little off it
  kit.profile([
    [-0.011, 0.0715], [0.013, 0.0715], [0.019, 0.066], [0.029, 0.036], [0.0362, 0.012], [0.0362, -0.008], [0.0378, -0.022],
    [0.0352, -0.022], [0.0338, -0.008], [0.0338, 0.011], [0.0266, 0.0345], [0.017, 0.0635], [0.012, 0.0688], [-0.011, 0.0688],
  ], 0.0125, 'gun_steel_worn', 0, { rot: [0, Math.PI / 2, 0], look: steel });
  kit.part('pin', [-0.016, 0.046, 0], () => {
    const bright = { roughness: 0.3, metalness: 0.7 };
    kit.cylinder(0.0013, 0.0013, 0.034, 'gun_steel_worn', [-0.006, 0.0555, 0], { axis: 'x', sides: 5, look: bright });
    kit.torus(0.0115, 0.0014, 'gun_steel_worn', [-0.032, 0.0475, 0], { sides: 12, rot: [0, 0.35, 0.2], look: bright });
  });
  fuseParts(kit);
  return kit.build('grenade');
}

/**
 * Fire bottle: a green glass bottle a little over half full of fuel, a worn paper label, a rag stuffed in
 * the neck whose end hangs down outside and whose other end reaches the fuel. Parts: flame.
 */
export function buildMolotov(kit) {
  const glass = { opacity: 0.5, roughness: 0.12, metalness: 0.1 };
  const cloth = { flat: true, roughness: 0.95, metalness: 0 };
  // opaque things first: they are seen through the glass
  turned(kit, [[0, -0.0605], [0.0272, -0.0605], [0.0272, 0.012], [0, 0.012]], 'molotov_fuel', { look: { roughness: 0.25, metalness: 0 } });
  kit.cylinder(0.0045, 0.0055, 0.135, 'cloth_dirty', [0.002, 0.08, 0.001], { axis: 'y', sides: 5, rot: [0.03, 0, -0.04], look: cloth });
  kit.add(new THREE.CylinderGeometry(0.0314, 0.0314, 0.044, 7, 1, true, -0.7, 2.1), 'cloth_dirty', [0, -0.012, 0],
    { look: { roughness: 0.9, metalness: 0 } });
  // the rag: a twisted plug standing out of the mouth, and its loose end over the lip and down the front of the neck
  kit.cylinder(0.0085, 0.0118, 0.03, 'cloth_dirty', [0, 0.163, 0], { axis: 'y', sides: 6, rot: [0.1, 0.4, 0.12], look: cloth });
  kit.box([0.018, 0.03, 0.004], 'cloth_dirty', [-0.003, 0.143, 0.0165], { rot: [-0.38, 0, 0.08], look: cloth });
  kit.box([0.016, 0.044, 0.0035], 'cloth_dirty', [-0.005, 0.108, 0.0225], { rot: [-0.03, 0, 0.14], look: cloth });
  // the bottle: foot, straight body, shoulder, neck and a rolled lip
  turned(kit, [[0, -0.065], [0.0285, -0.065], [0.031, -0.061], [0.031, 0.044], [0.0285, 0.062], [0.021, 0.081], [0.0135, 0.096],
    [0.012, 0.106], [0.012, 0.142], [0.0148, 0.145], [0.0148, 0.151], [0.0115, 0.152]], 'molotov_glass', { look: glass });
  kit.part('flame', [0, 0.185, 0], () => {
    turned(kit, [[0, 0.168], [0.0115, 0.178], [0.014, 0.192], [0.0085, 0.216], [0, 0.246]], 'flame_outer',
      { sides: 7, look: { glow: 2.5, opacity: 0.7 } });
    kit.cylinder(0, 0.0065, 0.034, 'flame_outer', [0.009, 0.196, 0.004], { axis: 'y', sides: 5, rot: [0.15, 0, -0.45], look: { glow: 2.5, opacity: 0.7 } });
    turned(kit, [[0, 0.173], [0.006, 0.181], [0.0072, 0.192], [0, 0.216]], 'flame_core', { sides: 6, look: { glow: 4 } });
  });
  fuseParts(kit);
  return kit.build('molotov');
}
