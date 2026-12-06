// What the three heroes share: a slim adult build on the rig's seven joints (see HumanoidRig), a face that still
// reads at card size, and boots. Metres in the 1.8 m bind pose, facing -Z. Each hero's own file adds hair, coat,
// gear and weapon on top; nothing here knows which hero it is.

const EYE = 0x1d1614;
const LIP = 0xa96b5c;
const SOLE = 0x1c1c1f;

/**
 * @param {{skin: number, trousers: number, boots: number, sleeve: number, torso: number, brow: number}} tones
 * @param {(joint: string, tint: number, x: number, y: number, z: number, width: number, height: number,
 *   depth: number, taper?: number, tilt?: number) => void} part
 */
export function addHeroBase(tones, part) {
  part('hips', tones.trousers, 0, 0.85, 0, 0.35, 0.19, 0.24, 1.04);
  // Ribs wider than the waist: the taper is what makes the build read as a woman's under a coat.
  part('chest', tones.torso, 0, 1.06, 0, 0.3, 0.24, 0.215, 1.12);
  part('chest', tones.torso, 0, 1.3, 0, 0.37, 0.28, 0.25, 1.05);
  part('chest', tones.skin, 0, 1.485, -0.03, 0.095, 0.1, 0.1, 1);

  part('head', tones.skin, 0, 1.615, -0.06, 0.205, 0.235, 0.205, 1.12);
  part('head', tones.skin, 0, 1.512, -0.068, 0.15, 0.045, 0.16, 1.3);
  part('head', tones.skin, 0, 1.6, -0.168, 0.036, 0.055, 0.04, 0.6);
  part('head', LIP, 0, 1.553, -0.16, 0.04, 0.009, 0.01, 1);
  for (const side of [-1, 1]) {
    const arm = side < 0 ? 'leftArm' : 'rightArm';
    const leg = side < 0 ? 'leftLeg' : 'rightLeg';
    part('head', EYE, side * 0.046, 1.632, -0.158, 0.04, 0.018, 0.02, 1);
    part('head', tones.brow, side * 0.047, 1.658, -0.158, 0.05, 0.01, 0.02, 1, side * -0.12);
    part(arm, tones.sleeve, side * 0.232, 1.275, 0, 0.13, 0.29, 0.15, 1.12, side * 0.08);
    part(arm, tones.sleeve, side * 0.252, 1.015, -0.028, 0.105, 0.26, 0.118, 1.12, side * 0.06);
    part(arm, tones.skin, side * 0.262, 0.85, -0.055, 0.085, 0.105, 0.09, 0.95);
    part(leg, tones.trousers, side * 0.1, 0.61, 0, 0.165, 0.47, 0.19, 1.1);
    part(leg, tones.trousers, side * 0.105, 0.3, 0.014, 0.13, 0.33, 0.15, 1.22);
    part(leg, tones.boots, side * 0.105, 0.17, 0.01, 0.15, 0.13, 0.17, 1.06);
    part(leg, tones.boots, side * 0.105, 0.075, -0.045, 0.16, 0.13, 0.27, 0.82);
    part(leg, SOLE, side * 0.105, 0.012, -0.045, 0.165, 0.024, 0.28, 1);
  }
}
