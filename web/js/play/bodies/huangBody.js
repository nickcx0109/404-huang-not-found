// Huang's body: the man the whole game is about, built from the same tapered facets as everybody else (see
// HumanoidRig), so he stands, walks and falls on the same seven joints. Metres in the 1.8 m bind pose, facing -Z.
//
// He has to be recognised in one look, at the end of a dark roof, by players who have only seen him in the comics:
//   - the black leather jacket, zipped half way over a black T-shirt, collar up;
//   - swept-back silver hair and rectangular glasses;
//   - he stands straight, which nothing else on that roof does.
// He has just been inside the boss: `slimed` leaves what that left on his shoulder, hair and sleeve.

/** Huang's colours. `slimed` is how he looks when the boss lets go of him; false is the man in the comics. */
export const HUANG_LOOK = Object.freeze({
  width: 1,
  jacket: 0x121214,
  sheen: 0x2b2c31,
  shirt: 0x1d1e22,
  trousers: 0x191b20,
  skin: 0xc79f82,
  hair: 0xb7bbbf,
  slimed: true,
});

const ZIP = 0x8f949a;
const FRAME = 0x151517;
const LENS = 0x6d7f8c;
const BROW = 0x7d8084;
const LIP = 0x8a5548;
const SHOE = 0x0c0c0d;
const SLIME = 0x8f9a66;

function addTorso(look, part) {
  part('hips', look.trousers, 0, 0.85, 0, 0.36, 0.19, 0.23, 1.1);
  part('hips', FRAME, 0, 0.94, 0, 0.365, 0.03, 0.235, 1);

  part('chest', look.jacket, 0, 1.2, 0, 0.42, 0.52, 0.26, 1.22);
  part('chest', look.jacket, 0, 0.99, 0, 0.4, 0.1, 0.255, 0.96);
  // The T-shirt shows in the open V of the jacket; the zip runs down from where the V closes.
  part('chest', look.shirt, 0, 1.33, -0.118, 0.12, 0.2, 0.03, 1.9);
  part('chest', ZIP, 0, 1.1, -0.132, 0.012, 0.28, 0.01, 1);
  for (const side of [-1, 1]) {
    // Lapels folded back, and the collar standing up beside the neck.
    part('chest', look.sheen, side * 0.075, 1.34, -0.128, 0.07, 0.2, 0.025, 0.45, side * 0.3);
    part('chest', look.sheen, side * 0.085, 1.475, 0.01, 0.05, 0.075, 0.15, 0.85, side * -0.2);
    part('chest', look.sheen, side * 0.19, 1.455, 0, 0.11, 0.025, 0.2, 0.9, side * -0.12);
    part('chest', ZIP, side * 0.13, 1.08, -0.128, 0.07, 0.01, 0.01, 1, side * 0.25);
  }
  part('chest', look.sheen, 0, 1.47, 0.085, 0.16, 0.08, 0.04, 0.9);
  part('chest', look.skin, 0, 1.47, -0.005, 0.1, 0.09, 0.105, 0.9);
}

function addHead(look, part) {
  part('head', look.skin, 0, 1.6, -0.02, 0.2, 0.25, 0.21, 0.9);
  part('head', look.skin, 0, 1.5, -0.03, 0.15, 0.06, 0.16, 1.25);
  // Hair: a cap swept back and up, fuller behind, short over the ears.
  part('head', look.hair, 0, 1.722, 0, 0.215, 0.07, 0.225, 0.72);
  part('head', look.hair, 0, 1.745, -0.05, 0.17, 0.05, 0.1, 0.7, 0);
  part('head', look.hair, 0, 1.64, 0.075, 0.2, 0.15, 0.08, 0.9);
  for (const side of [-1, 1]) {
    part('head', look.hair, side * 0.098, 1.665, 0.01, 0.028, 0.08, 0.16, 0.9);
    part('head', look.skin, side * 0.104, 1.6, 0, 0.02, 0.05, 0.035, 0.9);
    // Glasses: a dark rectangular frame, a paler lens inside it, an arm back to the ear.
    part('head', FRAME, side * 0.048, 1.622, -0.128, 0.068, 0.04, 0.012, 1);
    part('head', LENS, side * 0.048, 1.622, -0.135, 0.052, 0.026, 0.006, 1);
    part('head', FRAME, side * 0.1, 1.63, -0.06, 0.008, 0.008, 0.13, 1);
    part('head', BROW, side * 0.048, 1.655, -0.126, 0.06, 0.012, 0.012, 1, side * -0.08);
  }
  part('head', FRAME, 0, 1.628, -0.13, 0.03, 0.008, 0.008, 1);
  part('head', look.skin, 0, 1.585, -0.135, 0.032, 0.055, 0.04, 0.6);
  part('head', LIP, 0, 1.532, -0.118, 0.07, 0.012, 0.012, 1);
}

function addLimbs(look, part) {
  for (const side of [-1, 1]) {
    const arm = side < 0 ? 'leftArm' : 'rightArm';
    const leg = side < 0 ? 'leftLeg' : 'rightLeg';
    part(arm, look.jacket, side * 0.255, 1.275, 0, 0.15, 0.31, 0.175, 1.15, side * 0.15);
    part(arm, look.jacket, side * 0.287, 1.02, -0.02, 0.118, 0.34, 0.128, 1.15, side * 0.09);
    part(arm, look.sheen, side * 0.3, 0.87, -0.03, 0.12, 0.03, 0.13, 1);
    part(arm, look.skin, side * 0.304, 0.81, -0.04, 0.085, 0.1, 0.09, 0.95);
    part(leg, look.trousers, side * 0.106, 0.601, 0, 0.175, 0.46, 0.195, 1.08);
    part(leg, look.trousers, side * 0.11, 0.255, 0.01, 0.14, 0.39, 0.15, 1.2);
    part(leg, SHOE, side * 0.11, 0.068, -0.05, 0.16, 0.13, 0.28, 0.84);
  }
}

/** What the boss left on him: on one shoulder, in his hair, down one sleeve and a trouser leg. */
function addSlime(part) {
  part('chest', SLIME, -0.17, 1.47, -0.02, 0.15, 0.035, 0.2, 0.7, 0.12);
  part('chest', SLIME, -0.2, 1.36, -0.105, 0.045, 0.12, 0.03, 0.35, 0.05);
  part('head', SLIME, 0.05, 1.765, 0.02, 0.1, 0.025, 0.12, 0.6);
  part('rightArm', SLIME, 0.3, 1.08, -0.085, 0.055, 0.13, 0.02, 0.4, 0.1);
  part('leftLeg', SLIME, -0.12, 0.56, -0.1, 0.07, 0.14, 0.02, 0.4);
}

/**
 * @param {typeof HUANG_LOOK} look
 * @param {(joint: string, tint: number, x: number, y: number, z: number, width: number, height: number,
 *   depth: number, taper?: number, tilt?: number) => void} part  adds one facet rigidly skinned to `joint`
 */
export function addHuangParts(look, part) {
  addTorso(look, part);
  addHead(look, part);
  addLimbs(look, part);
  if (look.slimed) addSlime(part);
}
