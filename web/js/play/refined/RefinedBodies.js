// Refined bodies for the three heroes (second round). Same identities as web/js/play/bodies/hero{Base,
// BodyA,BodyB,BodyC}.js (hair, coat colour, gear, which hand carries what), rebuilt for how the game shows them: from
// behind, at 3 to 15 m, in motion, and for a budget of 1,500 triangles each (MODEL_WISHLIST.md).
//
// Instead of stacks of separate prisms the bodies are a few lofts (HeroRig: one continuous skin over a stack of rings),
// so a coat is one flowing skirt rather than columns, a braid tapers and a ponytail bends along its length, hair is built
// on the skull's own profile, and the neck and shoulders are one slope. Hidden caps are never emitted, details that are
// only paint are single quads, and every face is flat-shaded with a baked top-light so the cut of the cloth reads.
// Weapons are NOT part of this work: the bat, rifle and pistol parts are copied verbatim from the originals.

import {
  shade, mix, faceted, plate, loft, rod, deg, profileAt, frontZ, backZ, addBody, addHead, addHairShell,
  HEAD_PROFILE, TORSO_PROFILE, faceZ,
} from './BodyKit.js';

export { shade };

// ---------------------------------------------------------------- Hero A: the bat

const A = {
  HAIR: 0x18181c, HAIR_LIGHT: 0x2a2a31, BELT: 0x241f1d, BUCKLE: 0x8a8478,
  WOOD: 0x8a6244, WOOD_DARK: 0x60432f, WIRE: 0x4a5257, BLOOD: 0x5c1a16,
};

// A bob that ends blunt at the jaw and flicks out at the sides; the lower, back part hangs on `bob` and swings a little.
function addBob(f) {
  addHairShell(f, 'head', A.HAIR, {
    cap: [{ y: 1.67, pad: 0.015 }, { y: 1.71, pad: 0.018 }, { y: 1.745, pad: 0.021 }, { y: 1.77, pad: 0.023 }],
    sheet: [
      { y: 1.67, pad: 0.015 },
      { y: 1.625, pad: 0.024, back: 0.03, side: 0.004 },
      { y: 1.565, pad: 0.03, back: 0.055, side: 0.012, joint: 'bob', tone: 0.97 },
      { y: 1.512, pad: 0.036, back: 0.07, side: 0.024, joint: 'bob', dyBack: 0.008, dyFront: 0.06, tint: A.HAIR_LIGHT, tone: 1.1 },
    ],
    gap: 67.5, sheetSteps: 5,
  });
  // Fringe: three uneven locks laid on the forehead, one falling across an eye (the originals' idea).
  const z = faceZ(1.69) - 0.008;
  f('head', A.HAIR, 0.005, 1.705, z, 0.15, 0.04, 0.016, 1.0, 0, { sides: 4, caps: 'none', ao: 0.1 });
  f('head', A.HAIR, -0.052, 1.688, z - 0.003, 0.055, 0.06, 0.014, 2.3, -0.1, { sides: 4, caps: 'none', ao: 0 });
  f('head', A.HAIR_LIGHT, 0.03, 1.684, z - 0.003, 0.05, 0.052, 0.014, 2.4, 0.16, { sides: 4, caps: 'none', ao: 0 });
  f('head', A.HAIR, 0.078, 1.68, z + 0.002, 0.04, 0.065, 0.014, 2.2, 0.1, { sides: 4, caps: 'none', ao: 0 });
}

// The coat: one shell from shoulders to belt, then a skirt in two panels (one per leg, hemL/hemR) with a vent up the back
// that shows the lining, hem torn at different lengths. The panels share the belt ring with the shell, so there is no seam.
const COAT_PROFILE = [
  { y: 0.93, cz: 0, w: 0.372, d: 0.272 },
  { y: 0.975, cz: 0, w: 0.352, d: 0.262 },
  { y: 1.07, cz: 0, w: 0.352, d: 0.262 },
  { y: 1.22, cz: 0, w: 0.4, d: 0.28 },
  { y: 1.35, cz: 0, w: 0.445, d: 0.28 },
  { y: 1.43, cz: 0, w: 0.47, d: 0.27 },
  { y: 1.462, cz: -0.012, w: 0.27, d: 0.2 },
];

function addTrenchCoat(look, f) {
  const coat = look.coat;
  const dark = shade(coat, 0.62);
  const lining = shade(coat, 0.5);
  const dirt = shade(coat, 0.7);
  const hipsOrChest = p => (p.y <= 1.04 ? 'hips' : 'chest');
  loft(f, 'chest', coat, COAT_PROFILE.slice().reverse().map(p => ({ ...p, joint: hipsOrChest(p),
    tint: p.y === 0.975 ? A.BELT : coat, pleat: p.y === 1.07 ? 0.03 : 0 })),
  { sides: 8, phase: deg(22.5), caps: 'top', ao: 0.07 });

  const SKIRT = [
    { y: 0.93, w: 0.372, d: 0.272, cz: 0 },
    { y: 0.77, w: 0.43, d: 0.31, cz: 0.004 },
    { y: 0.55, w: 0.49, d: 0.35, cz: 0.012, pleat: 0.035 },
    { y: 0.37, w: 0.55, d: 0.39, cz: 0.02, pleat: 0.05, tint: dirt },
    { y: 0.29, w: 0.57, d: 0.4, cz: 0.024, pleat: 0.05 },
  ];
  const panel = (joint, arc, hemDy, edge) => loft(f, joint, coat, SKIRT.map((r, index) => ({ ...r,
    joint: index === 0 ? 'hips' : joint, dy: index === SKIRT.length - 1 ? hemDy : index === SKIRT.length - 2 ? hemDy.map(v => v * 0.2) : 0,
    tint: r.tint ?? coat, tone: index === SKIRT.length - 1 ? 0.9 : 1 })), { sides: 6, arc, ao: 0.1, caps: 'none', ...edge });
  panel('hemL', [deg(202.5), deg(337.5)], [-0.0, -0.06, 0.02, -0.09, -0.03, -0.05, 0.01]);
  panel('hemR', [deg(22.5), deg(157.5)], [0.02, -0.04, -0.08, 0.0, -0.06, -0.02, -0.07]);
  // Vent lining, a shade behind the panels so it shows as a dark wedge, and a few torn tails.
  loft(f, 'hemB', lining, [
    { y: 0.93, cz: 0.005, w: 0.352, d: 0.26 },
    { y: 0.6, cz: 0.012, w: 0.44, d: 0.32 },
    { y: 0.32, cz: 0.02, w: 0.5, d: 0.35, dy: [0, -0.07, 0] },
  ].map(r => ({ ...r, joint: r.y > 0.9 ? 'hips' : 'hemB' })), { sides: 2, arc: [deg(337.5), deg(382.5)], ao: 0.3, caps: 'none' });

  // Wide lapels, a collar standing up round the neck, storm flaps with a button on each shoulder.
  const front = y => frontZ(COAT_PROFILE, y) - 0.005;
  loft(f, 'chest', dark, [
    { y: 1.585, cx: 0, cz: -0.036, w: 0.185, d: 0.185 },
    { y: 1.515, cx: 0, cz: -0.036, w: 0.178, d: 0.182 },
    { y: 1.44, cx: 0, cz: -0.02, w: 0.27, d: 0.232 },
  ], { sides: 6, arc: [deg(215), deg(505)], caps: 'none', ao: 0.15 });
  for (const side of [-1, 1]) {
    plate(f, 'chest', dark, side * 0.085, 1.335, front(1.335), 0.045, 0.2, { tilt: side * 0.3, taper: 2.6 });
    f('chest', dark, side * 0.2, 1.445, 0, 0.1, 0.03, 0.2, 0.9, side * -0.1, { sides: 4, caps: 'top' });
    plate(f, 'chest', A.BUCKLE, side * 0.2, 1.462, -0.05, 0.02, 0.016, { tilt: 0 });
    plate(f, 'chest', A.BUCKLE, side * 0.07, 1.14, front(1.14), 0.024, 0.024);
    plate(f, 'chest', A.BUCKLE, side * 0.07, 1.05, front(1.05), 0.024, 0.024);
    plate(f, 'chest', dark, side * 0.12, 1.2, front(1.2), 0.02, 0.2, { tilt: side * -0.04 });
  }
  // Belt: buckle, the strap's loose end, and the yoke seam and belt tail on the back.
  plate(f, 'chest', A.BUCKLE, 0.01, 0.975, front(0.975) - 0.003, 0.05, 0.04);
  plate(f, 'chest', A.BELT, 0.07, 0.9, front(0.95) - 0.004, 0.032, 0.13, { tilt: -0.14 });
  plate(f, 'chest', dark, 0, 1.38, backZ(COAT_PROFILE, 1.38) + 0.004, 0.36, 0.02, { back: true });
  plate(f, 'chest', dark, 0, 1.16, backZ(COAT_PROFILE, 1.16) + 0.004, 0.016, 0.34, { back: true });
  plate(f, 'chest', A.BELT, 0.07, 0.93, backZ(COAT_PROFILE, 0.95) + 0.005, 0.03, 0.1, { back: true, tilt: 0.08 });
}

// Weapon: verbatim from heroBodyA.js (not part of this refinement).
function addBat(part) {
  part('rightArm', A.WOOD_DARK, 0.262, 0.86, -0.075, 0.04, 0.12, 0.04, 0.9);
  part('rightArm', A.WOOD_DARK, 0.262, 0.925, -0.075, 0.055, 0.02, 0.055, 1);
  part('rightArm', A.WOOD, 0.262, 0.7, -0.075, 0.05, 0.22, 0.05, 0.75);
  part('rightArm', A.WOOD, 0.262, 0.47, -0.075, 0.085, 0.26, 0.085, 0.62);
  part('rightArm', A.BLOOD, 0.262, 0.36, -0.075, 0.088, 0.07, 0.088, 0.95);
  for (let band = 0; band < 3; band++) {
    part('rightArm', A.WIRE, 0.262, 0.4 + band * 0.075, -0.075, 0.1 - band * 0.008, 0.018, 0.1 - band * 0.008, 1,
      band % 2 ? 0.35 : -0.35);
  }
}

export const heroA = {
  extras: ['bob', 'hemL', 'hemR', 'hemB'],
  build(look, part) {
    const f = faceted(part);
    const dark = shade(look.coat, 0.62);
    const t = { skin: look.skin, trousers: look.trousers, boots: 0x2a2523, sleeve: look.coat, torso: look.coat,
      brow: A.HAIR, cuff: A.BELT, elbow: dark };
    addBody(t, f, { torso: null });
    addHead(t, f);
    addBob(f);
    addTrenchCoat(look, f);
    addBat(part);
  },
};

// ---------------------------------------------------------------- Hero B: the rifle

const B = {
  HAIR: 0x4a3628, HAIR_LIGHT: 0x644a37, TIE: 0x2b2b26, SHIRT: 0x3a382f, POCKET: 0x7e8059, FLAP: 0x525834,
  WEB: 0x38372b, POUCH: 0x6b6848, CARGO: 0x696654, BUCKLE: 0x8a8468, GUN: 0x353f46, GUN_DARK: 0x27272c,
};

// High ponytail tied at the crown. It is ONE skin that bends: its upper links ride tail1, the lower tail2, with the
// vertices between stretching, so it swings as a rope and ends in a thin tip. Bands of the lighter brown are the strands.
function addPonytail(f) {
  addHairShell(f, 'head', B.HAIR, {
    cap: [{ y: 1.68, pad: 0.014 }, { y: 1.72, pad: 0.017 }, { y: 1.748, pad: 0.02 }, { y: 1.77, pad: 0.022 }],
    sheet: [
      { y: 1.68, pad: 0.014 },
      { y: 1.63, pad: 0.018, back: 0.014 },
      { y: 1.585, pad: 0.02, back: 0.03, dyBack: 0.035, dyFront: 0.0 },
    ],
    gap: 67.5, sheetSteps: 5,
  });
  f('head', B.TIE, 0, 1.768, 0.082, 0.07, 0.036, 0.07, 1, 0, { sides: 6, caps: 'both', ao: 0 });
  loft(f, 'tail1', B.HAIR, [
    { y: 1.775, cx: 0, cz: 0.084, w: 0.07, d: 0.07, joint: 'head', tint: B.HAIR },
    { y: 1.742, cx: 0, cz: 0.118, w: 0.13, d: 0.12, joint: 'tail1', tint: B.HAIR_LIGHT },
    { y: 1.68, cx: 0, cz: 0.158, w: 0.145, d: 0.128, joint: 'tail1', tint: B.HAIR },
    { y: 1.59, cx: 0, cz: 0.196, w: 0.13, d: 0.122, joint: 'tail1', tint: B.HAIR_LIGHT },
    { y: 1.49, cx: 0.004, cz: 0.222, w: 0.115, d: 0.108, joint: 'tail2', tint: B.HAIR },
    { y: 1.385, cx: 0.008, cz: 0.236, w: 0.092, d: 0.088, joint: 'tail2', tint: B.HAIR_LIGHT },
    { y: 1.29, cx: 0.006, cz: 0.24, w: 0.062, d: 0.06, joint: 'tail2', tint: B.HAIR },
    { y: 1.21, cx: 0, cz: 0.238, w: 0.03, d: 0.03, joint: 'tail2', tint: B.HAIR },
    { y: 1.17, cx: -0.004, cz: 0.236, w: 0.004, d: 0.004, joint: 'tail2', tint: B.HAIR },
  ], { sides: 5, caps: 'none', ao: 0.1, pleat: 0 });
  // Fringe swept to one side, a strand loose beside each cheek (the originals).
  const z = faceZ(1.7) - 0.012;
  f('head', B.HAIR, 0.012, 1.708, z, 0.19, 0.036, 0.022, 1.1, 0, { sides: 4, caps: 'none', ao: 0.1 });
  f('head', B.HAIR_LIGHT, 0.065, 1.686, z - 0.004, 0.075, 0.06, 0.02, 2.2, 0.28, { sides: 4, caps: 'none', ao: 0 });
  for (const side of [-1, 1]) f('head', B.HAIR, side * 0.088, 1.6, faceZ(1.6) + 0.02, 0.018, 0.14, 0.03, 1.3, side * 0.06,
    { sides: 4, caps: 'none', ao: 0 });
}

const JACKET_PROFILE = [
  { y: 0.83, cx: 0, cz: 0.0, w: 0.385, d: 0.262 },
  { y: 0.89, cx: 0, cz: 0.0, w: 0.37, d: 0.252 },
  { y: 0.955, cx: 0, cz: 0.0, w: 0.35, d: 0.24 },
  { y: 1.0, cx: 0, cz: 0.0, w: 0.338, d: 0.232 },
  { y: 1.08, cx: 0, cz: 0.0, w: 0.33, d: 0.228 },
  { y: 1.22, cx: 0, cz: 0.0, w: 0.365, d: 0.252 },
  { y: 1.34, cx: 0, cz: 0.0, w: 0.41, d: 0.258 },
  { y: 1.415, cx: 0, cz: 0.0, w: 0.445, d: 0.24 },
  { y: 1.458, cx: 0, cz: -0.012, w: 0.25, d: 0.17 },
  { y: 1.505, cx: 0, cz: -0.03, w: 0.1, d: 0.1 },
];

function addFieldJacket(look, f) {
  const coat = look.coat;
  const dark = shade(coat, 0.8);
  const front = y => frontZ(JACKET_PROFILE, y) - 0.005;
  const back = y => backZ(JACKET_PROFILE, y) + 0.005;
  // The jacket skin comes from addBody's torso option; here are its collar, yoke, pockets and straps.
  loft(f, 'chest', dark, [
    { y: 1.545, cx: 0, cz: -0.03, w: 0.2, d: 0.19 },
    { y: 1.5, cx: 0, cz: -0.034, w: 0.2, d: 0.19 },
    { y: 1.43, cx: 0, cz: -0.02, w: 0.285, d: 0.24 },
  ], { sides: 6, arc: [deg(205), deg(515)], caps: 'none', ao: 0.15 });
  plate(f, 'chest', B.SHIRT, 0, 1.4, front(1.4), 0.08, 0.2, { taper: 1.6 });
  plate(f, 'chest', dark, 0, 1.385, back(1.385), 0.36, 0.022, { back: true });
  plate(f, 'chest', B.FLAP, 0, 1.2, back(1.2), 0.012, 0.3, { back: true });
  for (const side of [-1, 1]) {
    f('chest', B.FLAP, side * 0.2, 1.443, 0, 0.09, 0.024, 0.15, 0.9, side * -0.1, { sides: 4, caps: 'top' });
    plate(f, 'chest', B.POCKET, side * 0.105, 1.255, front(1.255), 0.11, 0.1);
    plate(f, 'chest', B.FLAP, side * 0.105, 1.31, front(1.31) - 0.002, 0.118, 0.03);
    plate(f, 'hips', B.POUCH, side * 0.125, 0.905, front(0.905) - 0.004, 0.09, 0.09);
    plate(f, 'hips', B.FLAP, side * 0.125, 0.95, front(0.95) - 0.006, 0.095, 0.028);
    // The row of pouches on her back: the first thing a teammate sees.
    f('hemB', B.POUCH, side * 0.095, 0.9, backZ(JACKET_PROFILE, 0.9) + 0.025, 0.115, 0.115, 0.05, 0.92, 0, { sides: 4, caps: 'top' });
    plate(f, 'hemB', B.FLAP, side * 0.095, 0.95, backZ(JACKET_PROFILE, 0.95) + 0.052, 0.12, 0.03, { back: true });
    const leg = side < 0 ? 'leftLeg' : 'rightLeg';
    f(leg, B.CARGO, side * 0.188, 0.6, 0, 0.04, 0.17, 0.15, 0.95, 0, { sides: 4, caps: 'none' });
  }
  // Webbing and buckle on the belt; the rifle's sling crosses the chest and the back.
  plate(f, 'chest', B.BUCKLE, 0, 0.985, front(0.985) - 0.004, 0.05, 0.035);
  plate(f, 'chest', B.WEB, 0, 1.2, front(1.2) - 0.002, 0.04, 0.44, { tilt: -0.6 });
  plate(f, 'chest', B.WEB, 0, 1.2, back(1.2) + 0.002, 0.04, 0.44, { tilt: 0.6, back: true });
}

// Weapon: verbatim from heroBodyB.js.
function addRifle(part) {
  const x = 0.262;
  part('rightArm', B.GUN_DARK, x, 1.075, -0.085, 0.042, 0.13, 0.12, 1.25);
  part('rightArm', B.GUN_DARK, x, 0.975, -0.105, 0.028, 0.1, 0.03, 1);
  part('rightArm', B.GUN, x, 0.8, -0.108, 0.048, 0.26, 0.095, 1);
  part('rightArm', B.GUN, x, 0.83, -0.172, 0.022, 0.15, 0.035, 0.9);
  part('rightArm', B.GUN_DARK, x, 0.895, -0.04, 0.036, 0.05, 0.09, 1);
  part('rightArm', B.GUN_DARK, x, 0.755, -0.02, 0.034, 0.065, 0.14, 1);
  part('rightArm', B.GUN_DARK, x, 0.565, -0.112, 0.058, 0.22, 0.064, 1.05);
  part('rightArm', B.GUN, x, 0.41, -0.114, 0.022, 0.1, 0.022, 1);
  part('rightArm', B.GUN_DARK, x, 0.345, -0.114, 0.03, 0.04, 0.03, 1);
}

export const heroB = {
  extras: ['tail1', 'tail2', 'hemB'],
  build(look, part) {
    const f = faceted(part);
    const t = { skin: look.skin, trousers: look.trousers, boots: 0x2b2722, sleeve: look.coat, torso: look.coat,
      brow: B.HAIR, cuff: B.POCKET, elbow: B.FLAP };
    addBody(t, f, { torso: { profile: JACKET_PROFILE, hemBack: [0.83, 0.89], bands: [[0.955, B.WEB]],
      pleats: { 0.89: 0.015 } } });
    addHead(t, f);
    addPonytail(f);
    addFieldJacket(look, f);
    addRifle(part);
  },
};

// ---------------------------------------------------------------- Hero C: the pistol

const C = {
  STUBBLE: 0x7b5b4d, BRAID: 0x1b1b1f, BRAID_LIGHT: 0x2e2e36, BEAD: 0xb9a080, HOOD: 0x5c5c62, SHEEN: 0x4b4b54,
  TEE: 0x2a2a2e, ZIP: 0x8f949a, BELT: 0x19191b, HOLSTER: 0x1f1f22, GUN: 0x353f46, GUN_DARK: 0x222226,
};

// Hair shaved at the sides (a stubble shadow), a dome of black on top with cornrows running back, and five braids from the
// back of the head in two groups (A: the two on her left, B: the other three), each in two links that swing out of step.
// The braids are plaits: they thicken and thin in turn, lighter and darker, taper to a tip and tie off with a bead.
function addBraids(f) {
  // Shaved sides and nape: a thin stubble sheet from the hairline round the ears to the back of the head.
  addHairShell(f, 'head', C.STUBBLE, {
    sheet: [{ y: 1.7, pad: 0.012 }, { y: 1.655, pad: 0.006 }, { y: 1.6, pad: 0.005, back: 0.004 }, { y: 1.555, pad: 0.005, back: 0.012 }],
    gap: 67.5, sheetSteps: 5, tone: 0.92,
  });
  // The black dome on top, standing a little proud of the stubble, with cornrows over it.
  addHairShell(f, 'head', C.BRAID, {
    cap: [{ y: 1.7, pad: 0.012 }, { y: 1.732, pad: 0.014 }, { y: 1.755, pad: 0.016 }, { y: 1.775, pad: 0.016 }],
    sheet: [{ y: 1.7, pad: 0.012 }, { y: 1.665, pad: 0.014, back: 0.016, dyBack: 0.0, dyFront: -0.02 }],
    gap: 90, sheetSteps: 4,
  });
  const groups = [
    // [group, x, how much shorter the tip hangs]
    ['braidA', -0.085, 0.0], ['braidA', -0.042, 0.07], ['braidB', 0, 0.12], ['braidB', 0.042, 0.05], ['braidB', 0.085, 0.0],
  ];
  groups.forEach(([group, x, drop], strand) => {
    const a = group + '1', b = group + '2';
    const dark = strand % 2 ? C.BRAID_LIGHT : C.BRAID, light = strand % 2 ? C.BRAID : C.BRAID_LIGHT;
    const sway = (strand - 2) * 0.005;
    // Rooted at the nape, thick where the plait starts, thinner and curving in towards the tip.
    const rings = [
      { y: 1.655, cx: x * 0.9, cz: 0.08, w: 0.056, d: 0.056, joint: 'head', tint: dark },
      { y: 1.585, cx: x, cz: 0.112, w: 0.062, d: 0.058, joint: a, tint: light },
      { y: 1.52, cx: x + sway, cz: 0.14, w: 0.05, d: 0.05, joint: a, tint: dark },
      { y: 1.455, cx: x + sway * 1.6, cz: 0.158, w: 0.058, d: 0.052, joint: b, tint: light },
      { y: 1.39 - drop * 0.5, cx: x + sway * 2, cz: 0.17, w: 0.044, d: 0.042, joint: b, tint: dark },
      { y: 1.325 - drop * 0.8, cx: x + sway * 2.4, cz: 0.178, w: 0.046, d: 0.04, joint: b, tint: light },
      { y: 1.265 - drop, cx: x + sway * 2.8, cz: 0.18, w: 0.026, d: 0.024, joint: b, tint: dark },
    ];
    loft(f, a, dark, rings, { sides: 3, phase: 0, caps: 'bottom', ao: 0.1 });
    if (strand % 2 === 0) f(b, C.BEAD, x + sway * 2.8, 1.272 - drop, 0.18, 0.034, 0.028, 0.034, 0.7, 0, { sides: 4, caps: 'both', ao: 0 });
  });
  f('head', C.BEAD, -0.108, 1.585, -0.058, 0.012, 0.035, 0.03, 0.8, 0, { sides: 4, caps: 'none' });
  // One braid has come forward over the shoulder.
  loft(f, 'head', C.BRAID, [
    { y: 1.6, cx: -0.1, cz: 0.0, w: 0.044, d: 0.044, tint: C.BRAID },
    { y: 1.52, cx: -0.118, cz: -0.02, w: 0.05, d: 0.05, tint: C.BRAID_LIGHT },
    { y: 1.45, cx: -0.126, cz: -0.036, w: 0.04, d: 0.04, tint: C.BRAID },
    { y: 1.385, cx: -0.128, cz: -0.046, w: 0.048, d: 0.046, tint: C.BRAID_LIGHT },
    { y: 1.33, cx: -0.126, cz: -0.052, w: 0.036, d: 0.036, tint: C.BRAID },
    { y: 1.285, cx: -0.125, cz: -0.054, w: 0.012, d: 0.012, tint: C.BRAID },
  ], { sides: 3, caps: 'none', ao: 0.1 });
}

const BIKER_PROFILE = [
  { y: 0.845, cx: 0, cz: 0.0, w: 0.348, d: 0.244 },
  { y: 0.9, cx: 0, cz: 0.0, w: 0.335, d: 0.236 },
  { y: 0.965, cx: 0, cz: 0.0, w: 0.322, d: 0.224 },
  { y: 1.04, cx: 0, cz: 0.0, w: 0.306, d: 0.212 },
  { y: 1.12, cx: 0, cz: 0.0, w: 0.318, d: 0.222 },
  { y: 1.24, cx: 0, cz: 0.0, w: 0.355, d: 0.242 },
  { y: 1.35, cx: 0, cz: 0.0, w: 0.395, d: 0.246 },
  { y: 1.418, cx: 0, cz: 0.0, w: 0.44, d: 0.23 },
  { y: 1.458, cx: 0, cz: -0.012, w: 0.25, d: 0.17 },
  { y: 1.505, cx: 0, cz: -0.03, w: 0.1, d: 0.1 },
];

function addBikerJacket(look, f) {
  const leather = look.coat;
  const seam = shade(leather, 0.55);
  const front = y => frontZ(BIKER_PROFILE, y) - 0.005;
  const back = y => backZ(BIKER_PROFILE, y) + 0.005;
  // Grey hood bunched round the back of the neck, a tee at the throat, the jacket's collar either side of it.
  loft(f, 'chest', C.HOOD, [
    { y: 1.56, cx: 0, cz: 0.02, w: 0.2, d: 0.17 },
    { y: 1.47, cx: 0, cz: 0.05, w: 0.27, d: 0.2 },
    { y: 1.375, cx: 0, cz: 0.085, w: 0.3, d: 0.19 },
    { y: 1.3, cx: 0, cz: 0.1, w: 0.19, d: 0.13 },
  ], { sides: 6, arc: [deg(-100), deg(100)], caps: 'none', ao: 0.15, pleat: 0.0 });
  plate(f, 'chest', C.TEE, 0, 1.395, front(1.395) - 0.002, 0.08, 0.17, { taper: 1.8 });
  plate(f, 'chest', C.ZIP, 0.024, 1.13, front(1.13) - 0.003, 0.012, 0.28, { tilt: 0.16 });
  plate(f, 'chest', seam, 0, 1.335, back(1.335), 0.34, 0.02, { back: true });
  plate(f, 'chest', seam, 0, 1.15, back(1.15), 0.014, 0.3, { back: true });
  for (const side of [-1, 1]) {
    const arm = side < 0 ? 'leftArm' : 'rightArm';
    f('chest', C.HOOD, side * 0.09, 1.465, -0.015, 0.05, 0.06, 0.16, 0.85, side * -0.22, { sides: 4, caps: 'top' });
    plate(f, 'chest', C.SHEEN, side * 0.085, 1.345, front(1.345) - 0.004, 0.05, 0.2, { tilt: side * 0.34, taper: 2.4 });
    f('chest', C.SHEEN, side * 0.21, 1.44, 0, 0.11, 0.026, 0.17, 0.9, side * -0.1, { sides: 4, caps: 'top' });
    plate(f, 'chest', C.ZIP, side * 0.13, 1.1, front(1.1) - 0.004, 0.06, 0.01, { tilt: side * 0.3 });
    plate(f, 'chest', C.ZIP, side * 0.03, 1.4, front(1.4) - 0.006, 0.01, 0.1);
    // Seams round the sleeves; the jacket's belt and the sheen of worn leather at the hem.
    f(arm, C.SHEEN, side * 0.247, 1.21, -0.004, 0.14, 0.024, 0.16, 1, 0, { sides: 6, caps: 'none', ao: 0 });
  }
  plate(f, 'chest', C.SHEEN, 0, 0.965, front(0.965) - 0.003, 0.31, 0.04);
}

function addBeltAndJeans(look, f) {
  plate(f, 'hips', C.ZIP, 0, 0.93, frontZ(BIKER_PROFILE, 0.93) - 0.008, 0.045, 0.035);
  // A wallet chain hanging from the belt in two links.
  plate(f, 'hips', C.ZIP, -0.165, 0.865, -0.1, 0.012, 0.09, { tilt: 0.25 });
  plate(f, 'hips', C.ZIP, -0.15, 0.8, -0.1, 0.012, 0.06, { tilt: -0.2 });
  // Thigh holster on two straps.
  f('rightLeg', C.HOLSTER, 0.19, 0.6, -0.01, 0.045, 0.2, 0.12, 0.85, 0, { sides: 4, caps: 'none' });
  f('rightLeg', C.HOLSTER, 0.1, 0.66, 0, 0.19, 0.022, 0.215, 1, 0, { sides: 4, caps: 'none', ao: 0 });
  f('rightLeg', C.HOLSTER, 0.1, 0.55, 0, 0.186, 0.022, 0.21, 1, 0, { sides: 4, caps: 'none', ao: 0 });
  // Knees torn open.
  plate(f, 'leftLeg', look.skin, -0.103, 0.43, -0.098, 0.085, 0.05, { tilt: 0.15 });
  plate(f, 'rightLeg', look.skin, 0.1, 0.4, -0.098, 0.07, 0.035, { tilt: -0.2 });
}

// Weapon: verbatim from heroBodyC.js.
function addPistol(part) {
  const x = 0.262;
  part('rightArm', C.GUN, x, 0.765, -0.118, 0.034, 0.21, 0.046, 1);
  part('rightArm', C.GUN_DARK, x, 0.845, -0.07, 0.034, 0.05, 0.1, 1);
  part('rightArm', C.GUN_DARK, x, 0.656, -0.118, 0.02, 0.012, 0.02, 1);
}

export const heroC = {
  extras: ['braidA1', 'braidA2', 'braidB1', 'braidB2', 'hemB'],
  build(look, part) {
    const f = faceted(part);
    const t = { skin: look.skin, trousers: look.trousers, boots: 0x1d1d20, sleeve: look.coat, torso: look.coat,
      brow: C.BRAID, cuff: C.SHEEN, elbow: C.SHEEN };
    addBody(t, f, { torso: { profile: BIKER_PROFILE, hemBack: [0.845, 0.9], bands: [[0.9, C.SHEEN]] } });
    addHead(t, f);
    addBraids(f);
    addBikerJacket(look, f);
    addBeltAndJeans(look, f);
    addPistol(part);
  },
};

/** Refined body by the id of the look (heroAppearances.js): { extras: helper joints, build(look, part) }. */
export const REFINED_BODIES = new Map([['A', heroA], ['B', heroB], ['C', heroC]]);

void mix; void profileAt; void HEAD_PROFILE; void TORSO_PROFILE;
