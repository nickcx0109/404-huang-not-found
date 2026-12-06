import test from 'node:test';
import assert from 'node:assert/strict';
import { addHuangParts, HUANG_LOOK } from '../web/js/play/bodies/huangBody.js';

const JOINTS = ['hips', 'chest', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
/** Every facet is a five-sided tapered cylinder: 10 side triangles and 5 on each cap. */
const TRIANGLES_PER_PART = 20;

function partsOf(look) {
  const parts = [];
  addHuangParts(look, (joint, tint, x, y, z, width, height, depth, taper = 0.8, tilt = 0) =>
    parts.push({ joint, tint, x, y, z, width, height, depth, taper, tilt }));
  return parts;
}

test('Huang hangs every part on a real joint, with finite sizes, inside a character budget', () => {
  const parts = partsOf(HUANG_LOOK);
  assert.ok(parts.length * TRIANGLES_PER_PART <= 3000);
  for (const part of parts) {
    assert.ok(JOINTS.includes(part.joint), part.joint);
    assert.ok(Number.isInteger(part.tint) && part.tint >= 0 && part.tint <= 0xffffff);
    for (const key of ['x', 'y', 'z', 'taper', 'tilt']) assert.ok(Number.isFinite(part[key]), key);
    for (const key of ['width', 'height', 'depth']) assert.ok(part[key] > 0, key);
    assert.ok(part.y > 0 && part.y < 1.85, 'inside the 1.8 m bind pose');
  }
  for (const joint of JOINTS) assert.ok(parts.some(part => part.joint === joint), joint + ' carries something');
});

test('he is told apart by the jacket, the silver hair and the glasses', () => {
  const parts = partsOf(HUANG_LOOK);
  const of = (joint, tint) => parts.filter(part => part.joint === joint && part.tint === tint);
  assert.ok(of('chest', HUANG_LOOK.jacket).length > 0 && of('leftArm', HUANG_LOOK.jacket).length > 0, 'jacket on body and sleeves');
  assert.ok(of('head', HUANG_LOOK.hair).length >= 4, 'hair on top, behind and at both sides');
  const face = parts.filter(part => part.joint === 'head' && part.z < -0.12 && part.y > 1.6 && part.y < 1.65);
  assert.ok(face.filter(part => part.x < 0).length >= 2 && face.filter(part => part.x > 0).length >= 2, 'a frame and a lens before each eye');
});

test('he is the same on both sides, apart from what the boss left on him', () => {
  const parts = partsOf({ ...HUANG_LOOK, slimed: false });
  const key = part => [part.joint.replace(/^(left|right)/, ''), part.tint, Math.abs(part.x).toFixed(3), part.y, part.z, part.width].join('|');
  const left = parts.filter(part => part.x < 0).map(key).sort();
  const right = parts.filter(part => part.x > 0).map(key).sort();
  assert.deepEqual(left, right);
});

test('the slime is extra parts and takes nothing away', () => {
  const clean = partsOf({ ...HUANG_LOOK, slimed: false });
  const slimed = partsOf(HUANG_LOOK);
  assert.ok(slimed.length > clean.length);
  assert.deepEqual(slimed.slice(0, clean.length), clean);
});

test('his colours come from the look he is given', () => {
  const recoloured = partsOf({ ...HUANG_LOOK, jacket: 1, sheen: 2, shirt: 3, trousers: 4, skin: 5, hair: 6 });
  for (const colour of [1, 2, 3, 4, 5, 6]) assert.ok(recoloured.some(part => part.tint === colour), String(colour));
});
