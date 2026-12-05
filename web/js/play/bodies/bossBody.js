// The final boss's body: a mutated giant built from the same tapered facets as the zombies (see HumanoidRig), so it
// animates on the same seven joints. Metres in the 1.8 m bind pose, facing -Z; the view scales it up by BOSS_SCALE.
//
// What the silhouette has to say at a glance, in the dark, from across the roof:
//   - a hump and wide shoulders with the head sunk in front of them;
//   - the pale, stretched belly it swallowed Huang into;
//   - arms that do not match: a bone-studded club on its right, a thin long-clawed arm on its left;
//   - the rags of an office suit (a torn tie), because it was somebody at MVIDIA once.

const BONE = 0xd8cfae;
const BELLY = 0xbcc38e;
const BRUISE = 0x5b3a52;
const FLESH = 0x7a2a2a;
const PUSTULE = 0xc9c24a;
const SOCKET = 0x1c1a18;
const EYE = 0xf2e9a0;
const MOUTH = 0x2a0f12;
const TIE = 0x8a1c1c;
const SOLE = 0x2a2a2c;

function addTorso(look, part) {
  part('hips', look.trousers, 0, 0.85, 0, 0.46, 0.22, 0.32, 1.1);
  for (const side of [-1, 1]) part('hips', look.coat, side * 0.13, 0.71, -0.14, 0.09, 0.2, 0.03, 0.55, side * 0.06);
  part('hips', look.coat, 0.02, 0.69, 0.15, 0.16, 0.24, 0.03, 0.5);

  part('chest', look.coat, 0, 1.22, 0.02, 0.56, 0.6, 0.38, 1.3);
  part('chest', look.skin, 0.04, 1.5, 0.15, 0.44, 0.3, 0.34, 0.55);
  // The belly is three stacked facets, widest in the middle, so it reads as a swollen ball and not a shelf.
  part('chest', BELLY, 0, 1.2, -0.09, 0.44, 0.14, 0.4, 0.6);
  part('chest', BELLY, 0, 1.03, -0.12, 0.5, 0.22, 0.46, 0.9);
  part('chest', BELLY, 0, 0.87, -0.11, 0.4, 0.14, 0.38, 1.25);
  for (const side of [-1, 1]) part('chest', BRUISE, side * 0.075, 1.03, -0.35, 0.022, 0.26, 0.02, 1, side * 0.16);
  part('chest', BRUISE, 0, 0.98, -0.352, 0.02, 0.2, 0.02, 1);

  // The left flank is torn open down to the ribs.
  part('chest', FLESH, -0.19, 1.2, -0.13, 0.17, 0.24, 0.05, 0.9, 0.1);
  for (let rib = 0; rib < 3; rib++) part('chest', BONE, -0.2, 1.27 - rib * 0.07, -0.15, 0.15, 0.028, 0.05, 1, 0.22);

  // Spines push out through the back, biggest on the hump; a strip of raw flesh runs down between them.
  part('chest', FLESH, 0, 1.2, 0.2, 0.1, 0.5, 0.04, 0.9);
  for (let spine = 0; spine < 5; spine++) {
    const high = spine / 4;
    part('chest', BONE, spine % 2 ? 0.035 : -0.03, 1.0 + spine * 0.17, 0.25 + high * 0.1, 0.07 + high * 0.03,
      0.16 + high * 0.14, 0.07 + high * 0.03, 0.05);
  }
  part('chest', TIE, 0.02, 1.26, -0.2, 0.05, 0.3, 0.02, 0.45, -0.08);
  part('chest', PUSTULE, 0.25, 1.52, 0.02, 0.1, 0.09, 0.1, 0.6);
  part('chest', PUSTULE, -0.17, 1.47, 0.16, 0.08, 0.07, 0.08, 0.6);
  part('chest', PUSTULE, 0.12, 1.1, -0.34, 0.06, 0.05, 0.05, 0.6);
}

function addHead(look, part) {
  part('head', look.skin, 0, 1.58, -0.1, 0.2, 0.24, 0.22, 0.85, -0.05);
  part('head', 0x3b4230, 0, 1.665, -0.1, 0.21, 0.07, 0.225, 0.7, -0.05);
  part('head', look.skin, 0, 1.45, -0.16, 0.17, 0.09, 0.15, 1.15);
  part('head', MOUTH, 0, 1.505, -0.2, 0.13, 0.07, 0.06);
  for (const side of [-1, 1]) {
    part('head', BONE, side * 0.035, 1.51, -0.228, 0.012, 0.05, 0.012, 2.6);
    part('head', BONE, side * 0.062, 1.49, -0.222, 0.03, 0.08, 0.03, 0.08);
    part('head', SOCKET, side * 0.05, 1.6, -0.2, 0.062, 0.052, 0.04);
  }
  // One eye has swollen to twice the other.
  part('head', EYE, -0.05, 1.6, -0.215, 0.026, 0.022, 0.016);
  part('head', EYE, 0.052, 1.602, -0.218, 0.044, 0.038, 0.02);
}

function addClubArm(look, part) {
  part('rightArm', look.skin, 0.3, 1.3, 0, 0.24, 0.34, 0.26, 1.2, 0.15);
  part('rightArm', look.skin, 0.35, 0.92, -0.04, 0.2, 0.46, 0.22, 0.75, 0.08);
  part('rightArm', 0x86935a, 0.38, 0.6, -0.08, 0.27, 0.27, 0.29, 0.9);
  part('rightArm', BRUISE, 0.36, 1.08, -0.02, 0.21, 0.05, 0.23, 1);
  part('rightArm', BONE, 0.33, 1.52, 0, 0.06, 0.17, 0.06, 0.05, -0.3);
  part('rightArm', BONE, 0.4, 1.46, 0.03, 0.05, 0.13, 0.05, 0.05, -0.75);
  part('rightArm', BONE, 0.52, 0.68, -0.08, 0.05, 0.15, 0.05, 0.05, -1.25);
  part('rightArm', BONE, 0.5, 0.55, -0.02, 0.05, 0.13, 0.05, 0.05, -1.75);
  part('rightArm', BONE, 0.27, 0.6, -0.14, 0.05, 0.13, 0.05, 0.05, 1.35);
  part('rightArm', BONE, 0.38, 0.44, -0.1, 0.05, 0.12, 0.05, 0.05, Math.PI);
}

function addClawArm(look, part) {
  part('leftArm', look.coat, -0.27, 1.27, 0, 0.15, 0.3, 0.17, 1.15, -0.15);
  part('leftArm', look.coat, -0.28, 1.1, 0.02, 0.1, 0.12, 0.03, 0.5, -0.1);
  part('leftArm', look.skin, -0.3, 0.92, -0.03, 0.09, 0.52, 0.1, 1.1, -0.07);
  part('leftArm', look.skin, -0.31, 0.61, -0.07, 0.1, 0.12, 0.11, 0.95);
  for (let claw = -1; claw <= 1; claw++) {
    part('leftArm', BONE, -0.31 + claw * 0.03, 0.48, -0.1 - Math.abs(claw) * -0.03, 0.014, 0.16, 0.014, 3, claw * 0.12);
  }
}

function addLegs(look, part) {
  for (const side of [-1, 1]) {
    const leg = side < 0 ? 'leftLeg' : 'rightLeg';
    part(leg, look.trousers, side * 0.13, 0.6, 0, 0.24, 0.46, 0.26, 1.1);
    part(leg, side < 0 ? look.trousers : look.skin, side * 0.135, 0.26, 0.01, 0.18, 0.38, 0.2, 1.2);
    part(leg, SOLE, side * 0.135, 0.07, -0.06, 0.2, 0.14, 0.34, 0.84);
  }
  part('rightLeg', look.trousers, 0.135, 0.42, 0.02, 0.19, 0.07, 0.21, 0.8);
}

/**
 * @param {{coat: number, trousers: number, skin: number}} look  the boss's colours, from zombieAppearance('boss')
 * @param {(joint: string, tint: number, x: number, y: number, z: number, width: number, height: number,
 *   depth: number, taper?: number, tilt?: number) => void} part  adds one facet rigidly skinned to `joint`
 */
export function addBossParts(look, part) {
  addTorso(look, part);
  addHead(look, part);
  addClubArm(look, part);
  addClawArm(look, part);
  addLegs(look, part);
}
