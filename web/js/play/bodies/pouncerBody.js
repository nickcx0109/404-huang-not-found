// The Pouncer's body: a starved, stooped zombie with arms that hang to its knees and claws on both hands, built
// from the same tapered facets as the others (see HumanoidRig) so it animates on the same seven joints. Metres in
// the 1.8 m bind pose, facing -Z.
//
// What the silhouette has to say at a glance: thin (no coat bulk, ribs showing), a long neck with the head thrust
// forward, arms far longer than a walker's ending in pale claws, and legs bent like a sprinter's. Crouched and
// leaning forward it reads as something about to spring, which is the warning the player gets.

const BONE = 0xd9d3bd;
const CLAW = 0xe9e4cf;
const RAG = 0x3a3f46;
const SOLE = 0x2a2523;
const EYE = 0xf0e07a;
const MOUTH = 0x2b1114;

function addTorso(look, part) {
  part('hips', look.trousers, 0, 0.88, 0, 0.3, 0.2, 0.2, 1.1);
  part('chest', look.skin, 0, 1.17, 0, 0.34, 0.5, 0.2, 1.3);
  // Ribs show through the torn rags, and a strip of shirt hangs from one shoulder.
  for (let rib = 0; rib < 3; rib++) part('chest', BONE, 0, 1.12 + rib * 0.07, -0.1, 0.3, 0.02, 0.03, 1);
  part('chest', RAG, 0.07, 1.27, -0.04, 0.22, 0.34, 0.22, 0.9, 0.12);
  // The hump the long arms hang from.
  part('chest', look.coat, 0, 1.4, 0.07, 0.4, 0.2, 0.22, 0.75);
}

function addHead(look, part) {
  part('head', look.skin, 0, 1.61, -0.12, 0.2, 0.26, 0.22, 0.85, -0.05);
  part('head', look.coat, 0.0, 1.71, -0.1, 0.2, 0.07, 0.21, 0.7);
  // A long jaw hanging open, and two small yellow eyes set close.
  part('head', look.skin, 0, 1.48, -0.19, 0.14, 0.12, 0.14, 1.1);
  part('head', MOUTH, 0, 1.5, -0.25, 0.09, 0.07, 0.04);
  for (const side of [-1, 1]) part('head', EYE, side * 0.045, 1.63, -0.225, 0.03, 0.022, 0.016);
}

function addArms(look, part) {
  for (const side of [-1, 1]) {
    const arm = side < 0 ? 'leftArm' : 'rightArm';
    // Shoulder to knuckle is about 0.95 m, a third more than a walker's.
    part(arm, look.skin, side * 0.25, 1.22, 0, 0.1, 0.4, 0.11, 0.9, side * 0.1);
    part(arm, look.skin, side * 0.27, 0.86, -0.03, 0.085, 0.5, 0.095, 0.85, side * 0.06);
    part(arm, look.skin, side * 0.285, 0.58, -0.06, 0.12, 0.14, 0.14, 0.9);
    for (const finger of [-1, 0, 1]) part(arm, CLAW, side * 0.285 + finger * 0.04, 0.45, -0.075, 0.018, 0.14, 0.018, 0.1);
  }
}

function addLegs(look, part) {
  for (const side of [-1, 1]) {
    const leg = side < 0 ? 'leftLeg' : 'rightLeg';
    part(leg, look.trousers, side * 0.1, 0.61, 0, 0.15, 0.46, 0.17, 1.05);
    part(leg, look.skin, side * 0.105, 0.25, 0.01, 0.11, 0.4, 0.12, 1.2);
    part(leg, SOLE, side * 0.105, 0.04, -0.06, 0.12, 0.08, 0.26, 0.9);
  }
}

/** The parts function for ZombieMeshes (see zombieBodies.js). */
export function addPouncerParts(look, part) {
  addTorso(look, part);
  addHead(look, part);
  addArms(look, part);
  addLegs(look, part);
}
