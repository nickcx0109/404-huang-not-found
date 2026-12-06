import { addHeroBase } from './heroBase.js';

// Hero C (the pistol): head shaved at the sides, the hair on top braided back in rows and hanging in long braids
// down her back; a short black leather jacket over a grey hood, a belt with a chain, a thigh holster, torn jeans.
// From behind she is the braids over the hood.

const STUBBLE = 0x7b5b4d;
const BRAID = 0x1b1b1f;
const BRAID_LIGHT = 0x2e2e36;
const BEAD = 0xb9a080;
const HOOD = 0x5c5c62;
const SHEEN = 0x4b4b54;
const TEE = 0x2a2a2e;
const ZIP = 0x8f949a;
const BELT = 0x19191b;
const HOLSTER = 0x1f1f22;
const GUN = 0x353f46;
const GUN_DARK = 0x222226;

function addBraids(part) {
  part('head', STUBBLE, 0, 1.7, -0.052, 0.213, 0.09, 0.214, 0.85);
  part('head', STUBBLE, 0, 1.625, 0.03, 0.2, 0.1, 0.06, 1);
  // Rows braided front to back over the crown.
  [-0.052, 0, 0.052].forEach((x, row) => {
    part('head', row === 1 ? BRAID_LIGHT : BRAID, x, 1.762 - Math.abs(x) * 0.25, -0.04, 0.048, 0.045, 0.25, 0.8);
  });
  // They leave the back of the head as five long braids, to the waist, swung a little to one side.
  [-0.07, -0.035, 0, 0.035, 0.07].forEach((x, strand) => {
    const tint = strand % 2 ? BRAID_LIGHT : BRAID;
    const drop = 0.02 * (strand % 3);
    part('head', tint, x, 1.6, 0.105, 0.04, 0.3, 0.045, 0.9, 0.04);
    part('head', tint, x + 0.02, 1.31 + drop / 2, 0.165, 0.036, 0.3 - drop, 0.04, 1.1, 0.07);
    if (strand % 2 === 0) part('head', BEAD, x + 0.031, 1.15 + drop, 0.166, 0.04, 0.025, 0.04, 1);
  });
  part('head', BEAD, -0.108, 1.585, -0.06, 0.012, 0.035, 0.03, 0.8);
  // One braid has come forward over the shoulder.
  part('head', BRAID, -0.125, 1.4, -0.03, 0.036, 0.36, 0.04, 1.1, -0.05);
}

function addBikerJacket(part) {
  // The grey hood lies bunched on the shoulders under the braids, its collar round the neck.
  part('chest', HOOD, 0, 1.44, 0.105, 0.27, 0.14, 0.09, 0.7);
  part('chest', TEE, 0, 1.365, -0.126, 0.08, 0.15, 0.02, 1.9);
  part('chest', ZIP, 0.022, 1.13, -0.128, 0.012, 0.28, 0.01, 1, 0.16);
  part('chest', SHEEN, 0, 0.962, 0, 0.315, 0.045, 0.228, 1);
  for (const side of [-1, 1]) {
    const arm = side < 0 ? 'leftArm' : 'rightArm';
    part('chest', HOOD, side * 0.09, 1.47, -0.015, 0.05, 0.065, 0.16, 0.85, side * -0.22);
    part('chest', SHEEN, side * 0.085, 1.35, -0.132, 0.09, 0.18, 0.025, 0.45, side * 0.32);
    part('chest', SHEEN, side * 0.21, 1.44, 0, 0.11, 0.028, 0.17, 0.9, side * -0.1);
    part('chest', ZIP, side * 0.13, 1.1, -0.127, 0.06, 0.01, 0.01, 1, side * 0.3);
    part(arm, SHEEN, side * 0.256, 0.905, -0.035, 0.112, 0.03, 0.125, 1);
    part(arm, SHEEN, side * 0.24, 1.2, 0, 0.136, 0.025, 0.156, 1);
  }
}

function addBeltAndJeans(look, part) {
  part('hips', BELT, 0, 0.925, 0, 0.365, 0.04, 0.255, 1);
  part('hips', ZIP, 0, 0.925, -0.13, 0.045, 0.035, 0.012, 1);
  // A wallet chain hanging from the belt.
  part('hips', ZIP, -0.165, 0.86, -0.07, 0.012, 0.12, 0.012, 1, 0.25);
  // Thigh holster on two straps.
  part('rightLeg', HOLSTER, 0.19, 0.6, -0.01, 0.045, 0.2, 0.12, 0.85);
  part('rightLeg', HOLSTER, 0.1, 0.66, 0, 0.185, 0.025, 0.205, 1);
  part('rightLeg', HOLSTER, 0.1, 0.55, 0, 0.18, 0.025, 0.2, 1);
  // Knees torn open.
  part('leftLeg', look.skin, -0.103, 0.435, -0.088, 0.085, 0.05, 0.02, 0.8, 0.15);
  part('rightLeg', look.skin, 0.1, 0.4, -0.085, 0.07, 0.035, 0.02, 0.8, -0.2);
}

// Points down from the right hand in the bind pose; the aiming pose swings it level, slide on top.
function addPistol(part) {
  const x = 0.262;
  part('rightArm', GUN, x, 0.765, -0.118, 0.034, 0.21, 0.046, 1);
  part('rightArm', GUN_DARK, x, 0.845, -0.07, 0.034, 0.05, 0.1, 1);
  part('rightArm', GUN_DARK, x, 0.656, -0.118, 0.02, 0.012, 0.02, 1);
}

/** @param {{skin: number, coat: number, trousers: number}} look  @param {Function} part  see addHeroBase */
export function addHeroCParts(look, part) {
  addHeroBase({ skin: look.skin, trousers: look.trousers, boots: 0x1d1d20, sleeve: look.coat, torso: look.coat,
    brow: BRAID }, part);
  addBraids(part);
  addBikerJacket(part);
  addBeltAndJeans(look, part);
  addPistol(part);
}
