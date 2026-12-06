import { addHeroBase } from './heroBase.js';

// Hero A (the bat): black chin-length bob with a messy fringe, long dark trench coat with a belt and a torn hem,
// a wooden bat wrapped in barbed wire. From behind she is the long coat and the square of black hair.

const HAIR = 0x18181c;
const HAIR_LIGHT = 0x2a2a31;
const COAT_DARK = 0x33291f;
const BELT = 0x241f1d;
const BUCKLE = 0x8a8478;
const WOOD = 0x8a6244;
const WOOD_DARK = 0x60432f;
const WIRE = 0x4a5257;
const BLOOD = 0x5c1a16;

function addBob(part) {
  part('head', HAIR, 0, 1.735, -0.05, 0.25, 0.06, 0.25, 0.7);
  part('head', HAIR, 0, 1.775, -0.045, 0.17, 0.03, 0.18, 0.6);
  // The back hangs straight to the jaw and ends square.
  part('head', HAIR, 0, 1.6, 0.035, 0.275, 0.25, 0.15, 0.86);
  part('head', HAIR_LIGHT, 0, 1.485, 0.04, 0.27, 0.03, 0.13, 1);
  for (const side of [-1, 1]) {
    part('head', HAIR, side * 0.118, 1.595, -0.05, 0.06, 0.25, 0.18, 0.8, side * -0.05);
    part('head', HAIR, side * 0.105, 1.5, -0.1, 0.04, 0.07, 0.08, 1.2, side * 0.25);
  }
  // Fringe: three uneven locks, one falling across an eye.
  part('head', HAIR, 0.005, 1.7, -0.165, 0.2, 0.05, 0.03, 1.1);
  part('head', HAIR, -0.06, 1.686, -0.172, 0.06, 0.048, 0.02, 1.3, -0.3);
  part('head', HAIR_LIGHT, 0.03, 1.688, -0.174, 0.05, 0.04, 0.02, 1.3, 0.25);
  part('head', HAIR, 0.088, 1.678, -0.166, 0.035, 0.06, 0.02, 1.2, 0.12);
}

function addTrenchCoat(look, part) {
  part('chest', look.coat, 0, 1.2, 0, 0.4, 0.5, 0.275, 1.12);
  for (const side of [-1, 1]) {
    // Wide lapels, a storm flap on each shoulder, and the collar turned up at the back.
    part('chest', COAT_DARK, side * 0.085, 1.34, -0.135, 0.1, 0.2, 0.03, 0.4, side * 0.32);
    part('chest', COAT_DARK, side * 0.2, 1.445, 0, 0.1, 0.03, 0.2, 0.9, side * -0.1);
    part('chest', BUCKLE, side * 0.07, 1.13, -0.142, 0.022, 0.022, 0.012, 1);
    part('chest', BUCKLE, side * 0.07, 1.04, -0.142, 0.022, 0.022, 0.012, 1);
  }
  part('chest', COAT_DARK, 0, 1.475, 0.075, 0.2, 0.09, 0.06, 1.15);
  part('hips', BELT, 0, 0.945, 0, 0.36, 0.05, 0.285, 1);
  part('hips', BUCKLE, 0.01, 0.945, -0.146, 0.05, 0.04, 0.012, 1);
  part('hips', BELT, 0.09, 0.87, -0.14, 0.035, 0.13, 0.012, 0.8, -0.2);

  // The skirt of the coat: open in front, flaring to the knee, longer and torn behind.
  for (const side of [-1, 1]) {
    part('hips', look.coat, side * 0.15, 0.6, -0.035, 0.27, 0.64, 0.29, 0.66, side * 0.07);
    part('hips', COAT_DARK, side * 0.065, 0.6, -0.17, 0.05, 0.62, 0.02, 0.7, side * 0.06);
  }
  part('hips', look.coat, 0, 0.6, 0.12, 0.52, 0.64, 0.13, 0.66);
  part('hips', COAT_DARK, 0, 0.56, 0.188, 0.02, 0.52, 0.012, 1);
  part('hips', look.coat, -0.17, 0.25, 0.13, 0.15, 0.13, 0.08, 1.4, -0.14);
  part('hips', look.coat, 0.03, 0.22, 0.135, 0.12, 0.2, 0.08, 1.6, 0.08);
  part('hips', look.coat, 0.2, 0.26, 0.125, 0.11, 0.11, 0.08, 1.4, 0.22);
  for (const side of [-1, 1]) part('hips', look.coat, side * 0.2, 0.25, -0.06, 0.1, 0.1, 0.16, 1.5, side * 0.15);
}

function addBat(part) {
  part('rightArm', WOOD_DARK, 0.262, 0.86, -0.075, 0.04, 0.12, 0.04, 0.9);
  part('rightArm', WOOD_DARK, 0.262, 0.925, -0.075, 0.055, 0.02, 0.055, 1);
  part('rightArm', WOOD, 0.262, 0.7, -0.075, 0.05, 0.22, 0.05, 0.75);
  part('rightArm', WOOD, 0.262, 0.47, -0.075, 0.085, 0.26, 0.085, 0.62);
  part('rightArm', BLOOD, 0.262, 0.36, -0.075, 0.088, 0.07, 0.088, 0.95);
  for (let band = 0; band < 3; band++) {
    part('rightArm', WIRE, 0.262, 0.4 + band * 0.075, -0.075, 0.1 - band * 0.008, 0.018, 0.1 - band * 0.008, 1,
      band % 2 ? 0.35 : -0.35);
  }
}

/** @param {{skin: number, coat: number, trousers: number}} look  @param {Function} part  see addHeroBase */
export function addHeroAParts(look, part) {
  addHeroBase({ skin: look.skin, trousers: look.trousers, boots: 0x2a2523, sleeve: look.coat, torso: look.coat,
    brow: HAIR }, part);
  addBob(part);
  addTrenchCoat(look, part);
  addBat(part);
}
