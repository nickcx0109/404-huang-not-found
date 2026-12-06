import test from 'node:test';
import assert from 'node:assert/strict';
import { addHeroBody, heroBody } from '../web/js/play/bodies/heroBodies.js';
import { addHeroParts } from '../web/js/play/heroParts.js';
import { HERO_APPEARANCES } from '../web/js/play/heroAppearances.js';

const JOINTS = ['hips', 'chest', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
/** Every facet is a five-sided tapered cylinder: 10 side triangles and 5 on each cap. */
const TRIANGLES_PER_PART = 20;
/** MODEL_WISHLIST.md: a hero may cost 1,500 triangles. */
const BUDGET = 1500;

function partsOf(build, look) {
  const parts = [];
  build(look, (joint, tint, x, y, z, width, height, depth, taper = 0.8, tilt = 0) =>
    parts.push({ joint, tint, x, y, z, width, height, depth, taper, tilt }));
  return parts;
}
const own = HERO_APPEARANCES.filter(look => heroBody(look.id));

test('a hero without a body of their own is the shared block figure', () => {
  const look = { ...HERO_APPEARANCES[0], id: 'nobody' };
  assert.equal(heroBody('nobody'), null);
  assert.deepEqual(partsOf(addHeroBody, look), partsOf(addHeroParts, look));
});

test('every own body hangs its parts on real joints, with finite sizes, inside the triangle budget', () => {
  assert.ok(own.length > 0);
  for (const look of own) {
    const parts = partsOf(addHeroBody, look);
    assert.ok(parts.length * TRIANGLES_PER_PART <= BUDGET, look.id + ': ' + parts.length * TRIANGLES_PER_PART + ' triangles');
    for (const part of parts) {
      assert.ok(JOINTS.includes(part.joint), look.id + ' ' + part.joint);
      assert.ok(Number.isInteger(part.tint) && part.tint >= 0 && part.tint <= 0xffffff);
      for (const key of ['x', 'y', 'z', 'taper', 'tilt']) assert.ok(Number.isFinite(part[key]), look.id + ' ' + key);
      for (const key of ['width', 'height', 'depth']) assert.ok(part[key] > 0, look.id + ' ' + key);
      assert.ok(part.y > 0 && part.y < 1.9, look.id + ': inside the bind pose');
    }
    for (const joint of JOINTS) assert.ok(parts.some(part => part.joint === joint), look.id + ': ' + joint + ' carries something');
  }
});

test('an own body is more than the block figure and wears the look\'s skin, coat and trousers', () => {
  for (const look of own) {
    const parts = partsOf(addHeroBody, look);
    assert.ok(parts.length > partsOf(addHeroParts, look).length, look.id);
    const tints = new Set(parts.map(part => part.tint));
    for (const colour of [look.skin, look.coat, look.trousers]) assert.ok(tints.has(colour), look.id + ' uses its look\'s colours');
  }
});

test('the weapon is in the right hand, where the arm pose expects it', () => {
  for (const look of own) {
    const held = partsOf(addHeroBody, look).filter(part => part.joint === 'rightArm' && part.y < 0.8);
    assert.ok(held.length >= 3, look.id + ' holds something below the hand');
  }
});

test('a body that fails gives the block figure, whole, and never a half-built one', () => {
  const look = HERO_APPEARANCES[0];
  const warn = console.warn;
  const warnings = [];
  console.warn = (...words) => warnings.push(words);
  try {
    const broken = (_look, part) => {
      part('hips', 0x123456, 0, 1, 0, 0.3, 0.3, 0.3);
      throw new Error('broken body');
    };
    const empty = () => {};
    for (const body of [broken, empty]) {
      assert.deepEqual(partsOf((l, part) => addHeroBody(l, part, body), look), partsOf(addHeroParts, look));
    }
    assert.equal(warnings.length, 2, 'each failure is reported once');
  } finally {
    console.warn = warn;
  }
});
