// The final boss's body (storyboard docs/story/cutscenes/storyboard/ch4/07_c4_07.png and 06_c4_06.png): a mutated
// giant built from the same tapered facets as the zombies (see HumanoidRig), so it animates on the same seven
// joints. Metres in the 1.8 m bind pose, facing -Z; x and widths are stretched by look.width, and the view scales
// the whole body up by BOSS_SCALE (about 14 m tall on the roof).
//
// What the silhouette has to say at a glance, in the dark, from across the roof:
//   - a hunched mountain of earth-brown rotting flesh, torn open to dark-red muscle;
//   - massive shoulders and a hump, with a small head sunk between them: gaping mouth, green eyes, stringy hair;
//   - the pale, swollen belly it swallowed Huang into;
//   - huge hands with thick fingers and broken dark nails, the left one bigger than a person;
//   - the faces and hands of the people it absorbed pushing out of its skin;
//   - the MVIDIA chips bolted into its shoulders and back, their bars glowing green, trailing cables.

const DARK = 0x55422c;
const MOTTLE = 0x9a8558;
const RAW = 0x5f1a17;
const RAW_DEEP = 0x461210;
const SINEW = 0x8a3a2c;
const BELLY_SHADE = 0x806d4d;
const NAIL = 0x241a14;
const SOCKET = 0x1a1411;
const MOUTH = 0x170707;
const TOOTH = 0xc2b48c;
const HAIR = 0x221d18;
const EYE = 0x9dff5a;
const CHIP = 0x3a3e3c;
const CHIP_RIM = 0x5c615d;
const CABLE = 0x1d1e1f;
const LIGHT = 0x7dff6e;
const SOLE = 0x2e241b;

/** How brightly the eyes and the chips' bars shine with their own light (see HumanoidRig's `glow`). */
const EYE_GLOW = 2.2;
const BAR_GLOW = 2;

/** A face pressing out of the skin: a mound with a brow, two sockets, a nose and a screaming mouth. */
function face(part, joint, tone, x, y, z, size, facing = 0) {
  // facing 0 looks out along -Z; -1 / 1 look out along -X / +X (on the side of an arm or a flank).
  const at = (across, up, out) => facing === 0
    ? [x + across, y + up, z - out]
    : [x + facing * out, y + up, z + across];
  const box = (w, h, d) => facing === 0 ? [w, h, d] : [d, h, w];
  part(joint, tone, ...at(0, 0, 0), ...box(size, size * 1.3, size * 0.5), 0.75);
  part(joint, DARK, ...at(0, size * 0.28, size * 0.25), ...box(size * 0.85, size * 0.16, size * 0.18), 1.1);
  for (const side of [-1, 1]) part(joint, SOCKET, ...at(side * size * 0.22, size * 0.12, size * 0.26), ...box(size * 0.24, size * 0.2, size * 0.1));
  part(joint, tone, ...at(0, -size * 0.06, size * 0.3), ...box(size * 0.12, size * 0.26, size * 0.12), 0.5);
  part(joint, MOUTH, ...at(0, -size * 0.38, size * 0.26), ...box(size * 0.3, size * 0.34, size * 0.1), 0.8);
}

/** A hand pressing out of the skin: a palm and four splayed fingers, flat against the surface facing -Z. */
function reliefHand(part, joint, tone, x, y, z, size) {
  part(joint, tone, x, y, z, size, size * 0.8, size * 0.35, 0.9);
  for (let finger = 0; finger < 4; finger++) {
    const spread = (finger - 1.5) * 0.28;
    part(joint, tone, x + (finger - 1.5) * size * 0.26 + Math.sin(spread) * size * 0.35, y + size * 0.65,
      z - size * 0.02, size * 0.16, size * 0.7, size * 0.3, 0.7, -spread);
  }
}

/** A chip module: a metal box bolted on, three bars glowing green standing on it, a cable running off. */
function chip(part, joint, x, y, z, size, cable = { dx: 0, dy: -0.12, tilt: 0 }) {
  part(joint, CHIP_RIM, x, y, z, size * 1.15, size * 0.3, size * 0.95, 1);
  part(joint, CHIP, x, y + size * 0.22, z, size, size * 0.3, size * 0.8, 0.85);
  for (let bar = -1; bar <= 1; bar++) {
    part(joint, LIGHT, x + bar * size * 0.27, y + size * 0.42, z - size * 0.05, size * 0.12, size * 0.22, size * 0.5, 1,
      0, BAR_GLOW);
  }
  const length = Math.hypot(cable.dx, cable.dy);
  part(joint, CABLE, x + cable.dx / 2, y + cable.dy / 2, z + size * 0.3, size * 0.16, length, size * 0.16, 1,
    cable.tilt);
}

/**
 * Low lumps of flesh in a few tones scattered over a surface, so a big facet is not one flat plane. `out` is the
 * way the surface faces: -1 front (-Z), 1 back (+Z). Deterministic (a fixed seed per surface).
 */
function lumps(part, joint, tones, { x, y, z, w, h, count, size, out = -1 }, seed) {
  let state = seed;
  const next = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  for (let i = 0; i < count; i++) {
    const across = (next() - 0.5) * w;
    const up = (next() - 0.5) * h;
    const s = size * (0.6 + next() * 0.8);
    const tone = tones[i % tones.length];
    part(joint, tone, x + across, y + up, z + out * s * 0.05, s * (1 + next() * 0.6), s * (0.6 + next() * 0.5), s * 0.45,
      0.75, (next() - 0.5) * 0.5);
  }
}

/** Long strands of raw red muscle showing through tears down the front of a limb, slightly askew. */
function muscle(part, joint, x, y, z, width, count) {
  for (let strand = 0; strand < count; strand++) {
    const across = (strand / Math.max(1, count - 1) - 0.5) * width;
    part(joint, strand % 2 ? RAW_DEEP : RAW, x + across, y - (strand % 2) * 0.08, z, 0.03, 0.34 + (strand % 3) * 0.06,
      0.03, 0.7, (strand - (count - 1) / 2) * 0.08);
  }
}

function addTorso(look, part) {
  // Pelvis and the folds of skin hanging over it.
  part('hips', look.trousers, 0, 0.84, 0, 0.46, 0.26, 0.4, 1.1);
  part('hips', RAW, 0, 0.74, -0.15, 0.3, 0.12, 0.08, 0.6);
  for (const side of [-1, 1]) {
    part('hips', look.coat, side * 0.17, 0.74, -0.12, 0.16, 0.18, 0.1, 0.6, side * 0.2);
    part('hips', DARK, side * 0.2, 0.8, 0.12, 0.18, 0.2, 0.16, 0.8, side * 0.1);
  }

  // The bulk: narrow at the waist, swelling into a hump behind the head and shoulders that slope away from it.
  part('chest', look.coat, 0, 1.1, 0.04, 0.5, 0.4, 0.42, 1.25);
  part('chest', look.coat, 0, 1.33, 0.06, 0.62, 0.2, 0.48, 0.85);
  part('chest', look.coat, 0, 1.45, 0.12, 0.46, 0.22, 0.44, 0.6);
  part('chest', DARK, 0, 1.4, 0.24, 0.4, 0.36, 0.26, 0.5);
  part('chest', MOTTLE, 0, 1.56, 0.14, 0.26, 0.12, 0.28, 0.55);
  for (const side of [-1, 1]) {
    // Trapezius falling to the shoulder, and the round of the shoulder itself.
    part('chest', look.coat, side * 0.2, 1.46, 0.06, 0.26, 0.22, 0.4, 0.5, side * 0.6);
    part('chest', MOTTLE, side * 0.32, 1.36, 0.02, 0.24, 0.24, 0.38, 0.6, side * 0.35);
    part('chest', look.coat, side * 0.2, 1.26, -0.17, 0.22, 0.18, 0.1, 0.8, side * 0.15);
  }

  // The belly: stacked facets, widest in the middle, sagging, so it reads as a swollen ball and not a shelf.
  part('chest', look.skin, 0, 1.17, -0.12, 0.44, 0.14, 0.42, 0.7);
  part('chest', look.skin, 0, 1.03, -0.17, 0.56, 0.16, 0.5, 0.92);
  part('chest', look.skin, 0, 0.9, -0.17, 0.56, 0.14, 0.5, 1.08);
  part('chest', BELLY_SHADE, 0, 0.8, -0.12, 0.44, 0.1, 0.4, 1.3);
  for (const side of [-1, 1]) part('chest', BELLY_SHADE, side * 0.24, 0.98, -0.14, 0.12, 0.26, 0.36, 0.8, side * 0.15);
  lumps(part, 'chest', [BELLY_SHADE, MOTTLE, look.skin], { x: 0, y: 0.98, z: -0.42, w: 0.44, h: 0.3, count: 6,
    size: 0.045 }, 17);

  // Torn open to the muscle: down the flanks, across the chest, under the belly, along the spine.
  for (const side of [-1, 1]) {
    part('chest', RAW, side * 0.27, 1.12, -0.06, 0.05, 0.36, 0.3, 0.8, side * 0.12);
    part('chest', RAW_DEEP, side * 0.29, 1.12, -0.07, 0.03, 0.24, 0.2, 0.8, side * 0.12);
    part('chest', SINEW, side * 0.12, 1.33, -0.25, 0.14, 0.05, 0.05, 1, side * 0.5);
    part('chest', RAW, side * 0.14, 1.24, -0.27, 0.1, 0.07, 0.04, 0.8, side * -0.3);
    for (let strand = 0; strand < 3; strand++) {
      part('chest', SINEW, side * (0.26 - strand * 0.02), 1.05 + strand * 0.06, -0.17 - strand * 0.04, 0.012, 0.12,
        0.012, 1, side * (0.6 - strand * 0.25));
    }
  }
  part('chest', RAW, -0.13, 0.82, -0.36, 0.12, 0.04, 0.04, 0.9, 0.35);
  part('chest', RAW, 0.17, 1.12, -0.36, 0.1, 0.035, 0.04, 0.9, -0.4);
  part('chest', RAW_DEEP, 0, 1.34, 0.37, 0.1, 0.34, 0.04, 0.8);
  lumps(part, 'chest', [MOTTLE, DARK, RAW], { x: 0, y: 1.36, z: 0.36, w: 0.4, h: 0.26, count: 5, size: 0.06, out: 1 },
    31);
  lumps(part, 'chest', [MOTTLE, look.coat, RAW], { x: 0, y: 1.3, z: -0.24, w: 0.5, h: 0.12, count: 4, size: 0.05 }, 53);

  // The people it absorbed: faces and a hand pressing out of the belly, faces on the shoulders.
  face(part, 'chest', BELLY_SHADE, -0.12, 1.04, -0.43, 0.075);
  face(part, 'chest', BELLY_SHADE, 0.15, 0.9, -0.38, 0.065);
  reliefHand(part, 'chest', BELLY_SHADE, 0.08, 1.14, -0.41, 0.06);
  face(part, 'chest', MOTTLE, 0.3, 1.38, -0.12, 0.07);
  face(part, 'chest', MOTTLE, -0.32, 1.4, -0.1, 0.065);
  face(part, 'chest', MOTTLE, 0.05, 1.52, -0.2, 0.06);

  // The chips bolted into the shoulders and the upper back, cables trailing down into the flesh.
  chip(part, 'chest', -0.24, 1.54, 0.04, 0.12, { dx: -0.06, dy: -0.18, tilt: 0.3 });
  chip(part, 'chest', 0.23, 1.55, 0.05, 0.12, { dx: 0.06, dy: -0.18, tilt: -0.3 });
  chip(part, 'chest', -0.07, 1.62, 0.16, 0.1, { dx: 0, dy: -0.22, tilt: 0.1 });
  chip(part, 'chest', 0.12, 1.6, 0.26, 0.1, { dx: 0.04, dy: -0.24, tilt: -0.15 });
  chip(part, 'chest', 0.36, 1.46, 0.14, 0.09, { dx: 0.08, dy: -0.16, tilt: -0.5 });
  chip(part, 'chest', -0.37, 1.44, 0.16, 0.09, { dx: -0.08, dy: -0.16, tilt: 0.5 });
}

function addHead(look, part) {
  // Small for the body and sunk between the shoulders; the jaw hangs open.
  part('head', look.coat, 0, 1.55, -0.14, 0.13, 0.17, 0.16, 0.8);
  part('head', DARK, 0, 1.63, -0.12, 0.14, 0.06, 0.17, 0.7);
  part('head', look.skin, 0, 1.52, -0.21, 0.11, 0.06, 0.04, 0.9);
  part('head', MOUTH, 0, 1.45, -0.21, 0.09, 0.1, 0.06, 0.9);
  part('head', look.coat, 0, 1.38, -0.17, 0.1, 0.05, 0.12, 1.2);
  for (const side of [-1, 1]) {
    part('head', TOOTH, side * 0.025, 1.49, -0.24, 0.012, 0.035, 0.01, 0.3);
    part('head', TOOTH, side * 0.022, 1.41, -0.23, 0.012, 0.03, 0.01, 2.4);
    part('head', SOCKET, side * 0.035, 1.575, -0.215, 0.05, 0.04, 0.03);
    part('head', EYE, side * 0.035, 1.575, -0.232, 0.03, 0.022, 0.012, 1, 0, EYE_GLOW);
    part('head', RAW, side * 0.065, 1.48, -0.16, 0.03, 0.12, 0.1, 0.8, side * 0.1);
  }
  // Long stringy hair hanging round the head and down the back.
  for (let strand = 0; strand < 9; strand++) {
    const around = (strand / 8 - 0.5) * 2.6;
    const x = Math.sin(around) * 0.075;
    const z = -0.12 + Math.cos(around) * 0.09;
    part('head', HAIR, x, 1.5 - (strand % 3) * 0.03, z, 0.018, 0.26 + (strand % 2) * 0.08, 0.018, 0.6,
      Math.sin(around) * 0.25);
  }
}

/** Four thick fingers and a thumb hanging from a palm, each with a dark broken nail at its tip. */
function addFingers(part, arm, side, x, y, z, { width, length, spread, nail }) {
  for (let finger = 0; finger < 4; finger++) {
    const across = (finger - 1.5) * width * 1.05;
    const tilt = (finger - 1.5) * spread * side;
    const long = length * (finger === 1 || finger === 2 ? 1 : 0.85);
    part(arm, finger % 2 ? MOTTLE : 0x806b48, x + across, y - long / 2, z, width, long, width * 1.15, 0.85, tilt);
    part(arm, NAIL, x + across + Math.sin(tilt) * long * 0.5, y - long + width * 0.2, z - width * 0.45, width * 0.8,
      width * 1.1, width * 0.35, 0.7, tilt);
  }
  part(arm, 0x806b48, x - side * width * 2.6, y - length * 0.25, z - width * 0.4, width * 1.1, length * 0.65,
    width * 1.15, 0.8, -side * 0.6);
  part(arm, NAIL, x - side * width * 3.0, y - length * 0.58, z - width * 0.8, width * 0.8, width, width * 0.35, 0.7,
    -side * 0.6);
  part(arm, RAW, x, y - length * 0.15, z - width * 0.6, width * 2.5, width * 0.5, width * 0.3, 1);
  if (nail) part(arm, SINEW, x + width, y + width, z + width * 0.6, width * 1.5, width * 0.5, width * 0.3, 1);
}

/**
 * A limb that spreads away from the body as it goes down (the storyboard's wide, braced stance, a mountain and
 * not a column): every facet below `top` moves `rate` metres further out per metre down and leans to match.
 */
function splayed(part, side, top, rate) {
  const lean = side * Math.atan(rate);
  return (joint, tint, x, y, z, width, height, depth, taper = 0.8, tilt = 0, glow = 0) =>
    part(joint, tint, x + side * rate * Math.max(0, top - y), y, z, width, height, depth, taper, tilt + lean, glow);
}

/** Its left arm (-X): the mountain of an arm the storyboard plants on the roof, with the hand bigger than a person. */
function addGreatArm(look, flat) {
  const arm = 'leftArm';
  const part = splayed(flat, -1, 1.38, 0.2);
  part(arm, look.coat, -0.35, 1.36, 0.02, 0.42, 0.32, 0.44, 0.75, -0.2);
  part(arm, look.coat, -0.4, 1.06, 0, 0.38, 0.46, 0.36, 1.15, -0.06);
  part(arm, DARK, -0.4, 0.66, -0.03, 0.3, 0.44, 0.32, 0.9, -0.03);
  part(arm, look.coat, -0.41, 0.4, -0.05, 0.3, 0.14, 0.3, 1.05);
  // Torn muscle on the outside of the arm, sinew round the elbow.
  part(arm, RAW, -0.5, 1.02, -0.02, 0.05, 0.36, 0.22, 0.8, -0.05);
  part(arm, RAW_DEEP, -0.52, 1.0, -0.02, 0.03, 0.24, 0.14, 0.8, -0.05);
  part(arm, SINEW, -0.5, 0.76, -0.12, 0.05, 0.28, 0.08, 0.8, 0.15);
  part(arm, RAW, -0.36, 0.6, -0.18, 0.14, 0.16, 0.04, 0.8, 0.2);
  lumps(part, arm, [MOTTLE, DARK, look.coat], { x: -0.4, y: 0.85, z: -0.18, w: 0.26, h: 0.7, count: 5, size: 0.06 }, 71);
  muscle(part, arm, -0.4, 0.86, -0.17, 0.3, 4);
  face(part, arm, MOTTLE, -0.52, 1.18, -0.02, 0.07, -1);
  face(part, arm, MOTTLE, -0.36, 0.82, -0.18, 0.065);
  chip(part, arm, -0.44, 1.48, 0.04, 0.075, { dx: -0.06, dy: -0.2, tilt: 0.25 });
  // The hand: a palm as wide as the forearm, four thick fingers.
  part(arm, look.coat, -0.42, 0.28, -0.07, 0.38, 0.2, 0.26, 1.05);
  part(arm, MOTTLE, -0.42, 0.3, -0.2, 0.3, 0.12, 0.04, 1);
  addFingers(part, arm, -1, -0.42, 0.2, -0.1, { width: 0.085, length: 0.17, spread: 0.06, nail: true });
}

/** Its right arm (+X): long and thinner, the clawing hand the storyboard holds up, still too big. */
function addClawArm(look, flat) {
  const arm = 'rightArm';
  const part = splayed(flat, 1, 1.38, 0.16);
  part(arm, look.coat, 0.31, 1.34, 0.02, 0.32, 0.3, 0.34, 0.8, 0.2);
  part(arm, look.coat, 0.34, 1.06, 0, 0.27, 0.42, 0.26, 1.15, 0.06);
  part(arm, DARK, 0.35, 0.68, -0.03, 0.2, 0.42, 0.22, 0.95, 0.03);
  part(arm, RAW, 0.43, 1.02, -0.02, 0.04, 0.3, 0.16, 0.8, 0.06);
  part(arm, SINEW, 0.28, 0.72, -0.12, 0.05, 0.3, 0.06, 0.8, -0.1);
  part(arm, RAW, 0.36, 0.55, -0.12, 0.1, 0.1, 0.04, 0.8);
  lumps(part, arm, [MOTTLE, DARK, look.coat], { x: 0.34, y: 0.9, z: -0.13, w: 0.18, h: 0.6, count: 4, size: 0.05 }, 97);
  muscle(part, arm, 0.35, 0.88, -0.13, 0.2, 3);
  face(part, arm, MOTTLE, 0.44, 1.2, 0, 0.06, 1);
  face(part, arm, MOTTLE, 0.33, 0.86, -0.13, 0.055);
  chip(part, arm, 0.38, 1.47, 0.06, 0.07, { dx: 0.06, dy: -0.18, tilt: -0.25 });
  part(arm, look.coat, 0.36, 0.42, -0.06, 0.28, 0.17, 0.2, 1.05);
  addFingers(part, arm, 1, 0.36, 0.35, -0.08, { width: 0.065, length: 0.2, spread: 0.14, nail: false });
}

function addLegs(look, flat) {
  for (const side of [-1, 1]) {
    const leg = side < 0 ? 'leftLeg' : 'rightLeg';
    const part = splayed(flat, side, 0.82, 0.14);
    part(leg, look.trousers, side * 0.15, 0.6, 0, 0.3, 0.44, 0.34, 1.15);
    part(leg, DARK, side * 0.16, 0.26, 0.01, 0.24, 0.36, 0.28, 1.2);
    part(leg, look.trousers, side * 0.16, 0.07, -0.06, 0.26, 0.14, 0.38, 0.85);
    part(leg, SOLE, side * 0.16, 0.02, -0.06, 0.27, 0.04, 0.4, 1);
    for (let toe = -1; toe <= 1; toe++) {
      part(leg, NAIL, side * 0.16 + toe * 0.07, 0.04, -0.25, 0.05, 0.05, 0.03, 0.8);
    }
    part(leg, RAW, side * 0.26, 0.62, -0.06, 0.04, 0.3, 0.2, 0.8, side * 0.05);
    part(leg, SINEW, side * 0.15, 0.36, -0.14, 0.12, 0.1, 0.04, 0.9);
    muscle(part, leg, side * 0.15, 0.58, -0.17, 0.2, 2);
    lumps(part, leg, [MOTTLE, DARK, look.coat], { x: side * 0.15, y: 0.5, z: -0.16, w: 0.22, h: 0.5, count: 3,
      size: 0.05 }, side < 0 ? 113 : 127);
  }
  face(splayed(flat, 1, 0.82, 0.14), 'rightLeg', MOTTLE, 0.16, 0.6, -0.17, 0.07);
  face(splayed(flat, -1, 0.82, 0.14), 'leftLeg', MOTTLE, -0.2, 0.3, -0.13, 0.055);
}

/**
 * @param {{coat: number, trousers: number, skin: number}} look  the boss's colours, from zombieAppearance('boss'):
 *   coat the flesh, trousers the darker flesh of the legs and hips, skin the pale belly
 * @param {(joint: string, tint: number, x: number, y: number, z: number, width: number, height: number,
 *   depth: number, taper?: number, tilt?: number, glow?: number) => void} part  adds one facet rigidly skinned to
 *   `joint` (HumanoidRig's buildHumanoidGeometry)
 */
export function addBossParts(look, part) {
  addTorso(look, part);
  addHead(look, part);
  addGreatArm(look, part);
  addClawArm(look, part);
  addLegs(look, part);
}
