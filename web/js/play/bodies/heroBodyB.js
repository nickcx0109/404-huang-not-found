import { addHeroBase } from './heroBase.js';

// Hero B (the rifle): brown hair pulled into a high ponytail with loose strands, an olive field jacket with chest
// pockets and rolled cuffs, a webbing belt hung with pouches, cargo trousers, an assault rifle on a sling.
// From behind she is the ponytail and the row of pouches.

const HAIR = 0x4a3628;
const HAIR_LIGHT = 0x644a37;
const TIE = 0x2b2b26;
const SHIRT = 0x3a382f;
const POCKET = 0x7e8059;
const FLAP = 0x525834;
const WEB = 0x38372b;
const POUCH = 0x6b6848;
const CARGO = 0x696654;
const BUCKLE = 0x8a8468;
const GUN = 0x353f46;
const GUN_DARK = 0x27272c;

function addPonytail(part) {
  part('head', HAIR, 0, 1.735, -0.05, 0.225, 0.06, 0.235, 0.75);
  part('head', HAIR, 0, 1.64, 0.03, 0.215, 0.17, 0.1, 0.95);
  for (const side of [-1, 1]) part('head', HAIR, side * 0.106, 1.685, -0.045, 0.02, 0.09, 0.17, 0.9);
  // The tail: tied high, kicks up and back, then falls to the shoulder blades and thins out.
  part('head', TIE, 0, 1.765, 0.075, 0.075, 0.04, 0.075, 1);
  part('head', HAIR_LIGHT, 0, 1.775, 0.135, 0.105, 0.1, 0.13, 0.75);
  part('head', HAIR, 0, 1.64, 0.18, 0.095, 0.23, 0.105, 1.45);
  part('head', HAIR_LIGHT, 0.015, 1.48, 0.19, 0.05, 0.13, 0.06, 1.7, -0.12);
  // Fringe swept to one side, and a strand loose beside each cheek.
  part('head', HAIR, 0.01, 1.708, -0.162, 0.19, 0.035, 0.03, 1.1);
  part('head', HAIR_LIGHT, 0.06, 1.68, -0.168, 0.07, 0.05, 0.02, 1.3, 0.3);
  for (const side of [-1, 1]) part('head', HAIR, side * 0.102, 1.595, -0.13, 0.018, 0.15, 0.03, 1.2, side * 0.06);
}

function addFieldJacket(look, part) {
  // The jacket hangs past the belt to the hip.
  part('hips', look.coat, 0, 0.89, 0, 0.39, 0.15, 0.275, 0.94);
  part('chest', SHIRT, 0, 1.36, -0.128, 0.07, 0.17, 0.02, 1.9);
  for (const side of [-1, 1]) {
    const arm = side < 0 ? 'leftArm' : 'rightArm';
    part('chest', FLAP, side * 0.085, 1.465, -0.02, 0.055, 0.07, 0.16, 0.85, side * -0.25);
    part('chest', POCKET, side * 0.105, 1.265, -0.128, 0.11, 0.11, 0.02, 1);
    part('chest', FLAP, side * 0.105, 1.325, -0.136, 0.115, 0.03, 0.014, 1);
    part('chest', FLAP, side * 0.205, 1.445, 0, 0.09, 0.022, 0.07, 1, side * -0.1);
    // Sleeves rolled above the wrist.
    part(arm, POCKET, side * 0.256, 0.905, -0.035, 0.122, 0.045, 0.134, 1);
  }
  part('chest', FLAP, 0, 1.465, 0.085, 0.17, 0.07, 0.04, 1);
}

function addWebbing(part) {
  part('hips', WEB, 0, 0.975, 0, 0.385, 0.045, 0.29, 1);
  part('hips', BUCKLE, 0, 0.975, -0.147, 0.05, 0.035, 0.012, 1);
  for (const side of [-1, 1]) {
    const leg = side < 0 ? 'leftLeg' : 'rightLeg';
    part('hips', POUCH, side * 0.125, 0.9, -0.15, 0.09, 0.1, 0.05, 0.9);
    part('hips', POUCH, side * 0.095, 0.895, 0.15, 0.115, 0.12, 0.06, 0.9);
    part('hips', WEB, side * 0.095, 0.945, 0.182, 0.118, 0.03, 0.012, 1);
    part(leg, CARGO, side * 0.188, 0.6, 0, 0.04, 0.17, 0.15, 0.95);
  }
  // The rifle's sling crosses the chest and the back.
  part('chest', WEB, 0, 1.22, -0.137, 0.04, 0.44, 0.014, 1, -0.6);
  part('chest', WEB, 0, 1.22, 0.135, 0.04, 0.44, 0.014, 1, 0.6);
}

// Hangs muzzle down from the right hand in the bind pose; the aiming pose swings it level, magazine down.
function addRifle(part) {
  const x = 0.262;
  part('rightArm', GUN_DARK, x, 1.075, -0.085, 0.042, 0.13, 0.12, 1.25);
  part('rightArm', GUN_DARK, x, 0.975, -0.105, 0.028, 0.1, 0.03, 1);
  part('rightArm', GUN, x, 0.8, -0.108, 0.048, 0.26, 0.095, 1);
  part('rightArm', GUN, x, 0.83, -0.172, 0.022, 0.15, 0.035, 0.9);
  part('rightArm', GUN_DARK, x, 0.895, -0.04, 0.036, 0.05, 0.09, 1);
  part('rightArm', GUN_DARK, x, 0.755, -0.02, 0.034, 0.065, 0.14, 1);
  part('rightArm', GUN_DARK, x, 0.565, -0.112, 0.058, 0.22, 0.064, 1.05);
  part('rightArm', GUN, x, 0.41, -0.114, 0.022, 0.1, 0.022, 1);
  part('rightArm', GUN_DARK, x, 0.345, -0.114, 0.03, 0.04, 0.03, 1);
}

/** @param {{skin: number, coat: number, trousers: number}} look  @param {Function} part  see addHeroBase */
export function addHeroBParts(look, part) {
  addHeroBase({ skin: look.skin, trousers: look.trousers, boots: 0x2b2722, sleeve: look.coat, torso: look.coat,
    brow: HAIR }, part);
  addPonytail(part);
  addFieldJacket(look, part);
  addWebbing(part);
  addRifle(part);
}
