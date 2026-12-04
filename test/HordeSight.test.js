import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { LegacySight, CameraSight, BlindSight, createSight, createRestSight } from '../web/js/game/horde/HordeSight.js';

const DEG = Math.PI / 180;
const SIGHT = { verticalHalfAngle: 45, eyeHeight: 1.7, heights: [0.2, 0.9, 1.75], halfWidth: 0.35, cover: ['tree'], trunkScale: 1 };
const CAMERA = { fogDistance: 38, viewHalfAngle: 70, sight: SIGHT };
const LEGACY = { fogDistance: 28, viewHalfAngle: 55 };

function world(boxes = []) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -200, maxX: 200, minZ: -200, maxZ: 200 };
  for (const box of boxes) collision.add(box);
  return collision;
}

function camera(boxes = [], props = []) {
  return new CameraSight(CAMERA).bind({ collision: world(boxes), level: { props } });
}

/** A point `distance` m away at `angle` degrees off yaw 0 (positive is to the left, like yaw). */
function at(distance, angle) {
  return { x: -Math.sin(angle * DEG) * distance, z: -Math.cos(angle * DEG) * distance };
}

const eye = (yaw = 0, pitch = 0) => ({ x: 0, y: 0, z: 0, yaw, pitch });

test('LegacySight keeps the original answer: fog by distance, any collider, the view cone', () => {
  const wall = new Aabb(-50, 0, -11, 50, 3, -10, 'wall', false); // invisible, still hides for the old test
  const sight = new LegacySight(LEGACY).bind({ collision: world([wall]) });
  assert.equal(sight.unseenBy(eye(), 0, -9), false, 'in front and near');
  assert.equal(sight.unseenBy(eye(), 0, -20), true, 'behind the (invisible) wall');
  const open = new LegacySight(LEGACY).bind({ collision: world() });
  assert.equal(open.unseenBy(eye(), at(30, 40).x, at(30, 40).z), true, 'past the fog distance');
  assert.equal(open.unseenBy(eye(), at(20, 60).x, at(20, 60).z), true, 'outside 55 degrees');
  assert.equal(open.unseenBy({ x: 0, z: 0 }, at(20, 120).x, at(20, 120).z), false, 'no yaw: seen');
});

test('CameraSight fogs by view depth: a point to the side is clearer than its distance says', () => {
  const sight = camera();
  const ahead = at(39, 0);
  assert.equal(sight.unseenBy(eye(), ahead.x, ahead.z), true, 'straight ahead past the depth');
  const aside = at(42, 45); // 42 m away but only about 29.7 m deep in the view
  assert.equal(sight.unseenBy(eye(), aside.x, aside.z), false, 'off to the side, still in the view');
  const near = at(30, 0);
  assert.equal(sight.unseenBy(eye(), near.x, near.z), false);
});

test('CameraSight covers a wide screen: 65 degrees off is seen, 75 is not; and nothing behind the camera', () => {
  const sight = camera();
  for (const [angle, unseen] of [[65, false], [-65, false], [75, true], [-75, true], [180, true]]) {
    const point = at(20, angle);
    assert.equal(sight.unseenBy(eye(), point.x, point.z), unseen, `${angle} degrees`);
  }
  const point = at(20, 180);
  assert.equal(sight.unseenBy({ x: 0, y: 0, z: 0 }, point.x, point.z), false, 'no yaw known: only fog and cover can hide');
});

test('CameraSight uses the pitch: looking up at the sky does not see the road close by', () => {
  const point = at(12, 0);
  assert.equal(camera().unseenBy(eye(0, 0), point.x, point.z), false);
  assert.equal(camera().unseenBy(eye(0, 80 * DEG), point.x, point.z), true);
});

test('CameraSight: invisible walls hide nothing; a low visible box hides the legs but not the head', () => {
  const invisible = new Aabb(-50, 0, -11, 50, 3, -10, 'edge', false);
  const point = at(20, 0);
  assert.equal(camera([invisible]).unseenBy(eye(), point.x, point.z), false);
  const car = new Aabb(-3, 0, -11, 3, 1.4, -10, 'car');
  assert.equal(camera([car]).unseenBy(eye(), point.x, point.z), false, 'the head shows over the car');
  const truck = new Aabb(-3, 0, -11, 3, 3.2, -10, 'truck');
  assert.equal(camera([truck]).unseenBy(eye(), point.x, point.z), true, 'a truck hides all of it');
  const post = new Aabb(-0.1, 0, -10.1, 0.1, 3, -9.9, 'post');
  assert.equal(camera([post]).unseenBy(eye(), point.x, point.z), false, 'a thin post hides the middle, not the shoulders');
});

test('CameraSight: tree trunks hide a zombie only when they cover all of it', () => {
  const tree = (x, z, w) => ({ name: 'tree', x, z, size: { w, h: 9, d: w } });
  const point = at(20, 0);
  assert.equal(camera([], [tree(0, -18, 0.5)]).unseenBy(eye(), point.x, point.z), false, 'a thin trunk next to it');
  assert.equal(camera([], [tree(0, -10, 0.5)]).unseenBy(eye(), point.x, point.z), true, 'the same trunk halfway looks wider');
  assert.equal(camera([], [tree(-0.2, -15, 0.5), tree(0.25, -15.5, 0.5)]).unseenBy(eye(), point.x, point.z), true, 'two trunks side by side');
});

test('CameraSight: a sliver of a zombie through a narrow gap between trunks is seen', () => {
  const tree = (x, z, w) => ({ name: 'tree', x, z, size: { w, h: 9, d: w } });
  // Halfway to a zombie 20 m ahead, a 9 cm gap (x 0.05 to 0.14) between two trunks. The zombie's middle and
  // both shoulders are behind the trunks, but a strip between them shows through.
  const gap = [tree(-0.225, -10, 0.55), tree(0.37, -10, 0.46)];
  const point = at(20, 0);
  const sight = camera([], gap);
  assert.equal(sight.columns.length, 7, 'even columns about 12 cm apart across 70 cm');
  assert.equal(sight.unseenBy(eye(), point.x, point.z), false, 'the strip in the gap is seen');
  // A gap of 1.5 cm on the trunks (3 cm on the body) falls between the even columns; the columns beside
  // each trunk's shadow edge still find it.
  const narrow = [tree(-0.1, -10, 0.2), tree(0.1 + 0.015, -10, 0.2)];
  const even = camera([], narrow);
  even.cover.shadowEdges = (ex, ez, x, z, halfWidth, into) => { into.length = 0; return into; };
  assert.equal(even.unseenBy(eye(), point.x, point.z), true, 'the even columns alone miss it');
  assert.equal(camera([], narrow).unseenBy(eye(), point.x, point.z), false, 'seen through the 3 cm strip');
  const shut = [tree(-0.1, -10, 0.2), tree(0.1, -10, 0.2)];
  assert.equal(camera([], shut).unseenBy(eye(), point.x, point.z), true, 'trunks that touch hide it');
});

test('CameraSight: a narrow gap between two cars is seen, from the edges of their shadows', () => {
  const point = at(20, 0);
  // Two tall wrecks halfway with a 2 cm gap at x 0.03 to 0.05, between the even columns' shadows.
  const left = new Aabb(-3, 0, -10.5, 0.03, 3, -9.5, 'left');
  const right = new Aabb(0.05, 0, -10.5, 3, 3, -9.5, 'right');
  assert.equal(camera([left, right]).unseenBy(eye(), point.x, point.z), false);
  const closed = new Aabb(0.03, 0, -10.5, 3, 3, -9.5, 'closed');
  assert.equal(camera([left, closed]).unseenBy(eye(), point.x, point.z), true);
});

test('CameraSight: a level can say boxes hide nothing', () => {
  const truck = new Aabb(-3, 0, -11, 3, 3.2, -10, 'truck');
  const point = at(20, 0);
  const sight = new CameraSight({ ...CAMERA, sight: { ...SIGHT, boxCover: false } }).bind({ collision: world([truck]), level: { props: [] } });
  assert.equal(sight.unseenBy(eye(), point.x, point.z), false, 'seen through the truck');
  assert.equal(sight.unseenBy(eye(Math.PI), point.x, point.z), true, 'still not behind the camera');
});

test('who watches: standing players for the legacy test, every alive player (down too) for the camera', () => {
  const up = { id: 'a', damageable: { alive: true }, downed: false, controller: eye() };
  const down = { id: 'b', damageable: { alive: true }, downed: true, controller: eye() };
  const dead = { id: 'c', damageable: { alive: false }, downed: false, controller: eye() };
  const players = [up, down, dead];
  const standing = [up];
  assert.deepEqual(new LegacySight(LEGACY).watchers(players, standing, []).map(p => p.id), ['a']);
  assert.deepEqual(camera().watchers(players, standing, []).map(p => p.id), ['a', 'b']);
  assert.deepEqual(new BlindSight().watchers(players, standing, []), []);
  // A down player looking at the point keeps it from being used.
  const sight = camera();
  const point = at(15, 0);
  assert.equal(sight.unseen([{ controller: eye(Math.PI) }], point.x, point.z), true);
  assert.equal(sight.unseen([{ controller: eye(Math.PI) }, down], point.x, point.z), false);
});

test('the factories pick the camera only for a level with a sight block', () => {
  assert.ok(createSight(LEGACY) instanceof LegacySight);
  assert.ok(createSight(CAMERA) instanceof CameraSight);
  assert.ok(createRestSight(LEGACY) instanceof BlindSight);
  assert.ok(createRestSight(CAMERA) instanceof CameraSight);
  assert.equal(new BlindSight().unseenBy(eye(), 0, -1), true);
});
