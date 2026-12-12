// Hand-held items for the first-person view, built from simple shapes (see ModelKit). The origin
// is the middle of the item in the hand. The grenade and the fire bottle are in throwableModels.js.

/** Bandage: a roll of gauze with a loose end. Parts: roll (turns while it is applied). */
export function buildBandage(kit) {
  kit.part('roll', [0, 0, 0], () => {
    kit.cylinder(0.034, 0.034, 0.07, 'cloth', [0, 0, 0], { axis: 'x', sides: 18, look: { roughness: 0.95, metalness: 0 } });
    kit.cylinder(0.0115, 0.0115, 0.0715, 'cloth_dirty', [0, 0, 0], { axis: 'x', sides: 12, look: { roughness: 0.95, metalness: 0 } });
    kit.box([0.071, 0.012, 0.002], 'cloth_dirty', [0, 0.02, 0.028], { rot: [0.6, 0, 0], look: { roughness: 0.95, metalness: 0 } });
  });
  kit.box([0.068, 0.0015, 0.07], 'cloth', [0, -0.034, 0.035], { rot: [0.15, 0, 0], look: { roughness: 0.95, metalness: 0 } });
  kit.box([0.016, 0.004, 0.02], 'gun_steel_worn', [0.01, -0.032, 0.06], { look: { metalness: 0.6 } });
  return kit.build('bandage');
}

/**
 * Chapter 3 fuel barrel held in both hands (FuelCan): a red drum with ribs, a glowing yellow band like the
 * level's barrels, and two bungs on the lid. The origin is the middle of the drum.
 */
export function buildFuelBarrel(kit) {
  const drum = { roughness: 0.6, metalness: 0.35 };
  kit.cylinder(0.2, 0.2, 0.5, '#8e2a1e', [0, 0, 0], { axis: 'y', sides: 20, look: drum });
  for (const y of [-0.16, 0.16]) kit.torus(0.203, 0.008, '#5d1b14', [0, y, 0], { rot: [Math.PI / 2, 0, 0], sides: 20, look: drum });
  kit.cylinder(0.204, 0.204, 0.06, '#e8b923', [0, 0.02, 0], { axis: 'y', sides: 20, look: { glow: 0.6, roughness: 0.5 } });
  kit.cylinder(0.19, 0.19, 0.01, '#5d1b14', [0, 0.252, 0], { axis: 'y', sides: 20, look: drum });
  kit.cylinder(0.03, 0.03, 0.02, 'gun_steel_worn', [0.11, 0.262, 0.03], { axis: 'y', sides: 8, look: { metalness: 0.6 } });
  kit.cylinder(0.02, 0.02, 0.02, 'gun_steel_worn', [-0.11, 0.262, 0.02], { axis: 'y', sides: 8, look: { metalness: 0.6 } });
  return kit.build('fuel_barrel');
}

/** Adrenaline injector: barrel, plunger and short metal tip. */
export function buildAdrenaline(kit) {
  kit.cylinder(0.014, 0.014, 0.09, 'cloth', [0, 0, 0], { axis: 'y', sides: 12 });
  kit.cylinder(0.008, 0.008, 0.03, 'gun_steel', [0, 0.06, 0], { axis: 'y', sides: 10 });
  kit.box([0.04, 0.006, 0.025], 'gun_steel_worn', [0, 0.078, 0]);
  kit.cylinder(0.002, 0.002, 0.035, 'gun_steel', [0, -0.06, 0], { axis: 'y', sides: 6 });
  return kit.build('adrenaline');
}
