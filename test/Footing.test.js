import test from 'node:test';
import assert from 'node:assert/strict';
import { Aabb, CollisionWorld } from '../web/js/CollisionWorld.js';
import { Footing, FOOTING } from '../web/js/player/Footing.js';
import { EyeSmoother } from '../web/js/player/EyeSmoother.js';
import { JumpMotion } from '../web/js/player/JumpMotion.js';

const DT = 1 / 60;

function worldWith(...colliders) {
  const world = new CollisionWorld();
  for (const c of colliders) world.add(Aabb.fromCollider({ y: 0, ...c }));
  return world;
}

/** A player walking along +X at `speed` from x = -3 toward a box face at x = 0; z stays 0. */
class Walker {
  constructor(world, { x = -3, speed = 4.5 } = {}) {
    this.footing = new Footing(world);
    this.x = x;
    this.z = 0;
    this.speed = speed;
    this.footing.place(this.x, this.z);
    this.highest = 0;
  }

  step(forward = true) {
    const moved = this.footing.move(this.x, this.z, forward ? this.speed * DT : 0, 0);
    this.x = moved.x;
    this.z = moved.z;
    this.footing.update(DT, this.x, this.z);
    this.highest = Math.max(this.highest, this.footing.y);
    return moved;
  }

  run(seconds, forward = true) {
    for (let t = 0; t < seconds; t += DT) this.step(forward);
  }

  /** Jumps now, then keeps walking forward for `seconds`. */
  jumpAndRun(seconds) {
    assert.equal(this.footing.jump(), true, 'jump starts');
    this.run(seconds);
  }
}

test('walking into a box lower than the step height puts the player on top without jumping', () => {
  const world = worldWith({ id: 'curb', x: 10, z: 0, w: 20, d: 6, h: 0.4 });
  const w = new Walker(world);
  w.run(1.5);
  assert.equal(w.footing.y, 0.4);
  assert.equal(w.footing.grounded, true);
  assert.ok(w.x > 0.2, 'walked on onto the box, x = ' + w.x);
});

test('the step height is a threshold: 0.45 m is stepped, 0.5 m is not', () => {
  const stepped = new Walker(worldWith({ x: 10, z: 0, w: 20, d: 6, h: FOOTING.stepHeight }));
  stepped.run(1.5);
  assert.equal(stepped.footing.y, FOOTING.stepHeight);

  const blocked = new Walker(worldWith({ x: 10, z: 0, w: 20, d: 6, h: 0.5 }));
  blocked.run(1.5);
  assert.equal(blocked.footing.y, 0);
  assert.ok(blocked.x < 0, 'stopped at the face, x = ' + blocked.x);
});

test('a box a jump can reach is blocked when walking but climbed when jumping at it', () => {
  const world = worldWith({ x: 10, z: 0, w: 20, d: 6, h: 0.8 });
  const walking = new Walker(world);
  walking.run(1.5);
  assert.equal(walking.footing.y, 0, 'not walked onto');

  const jumping = new Walker(world, { x: -1 });
  jumping.run(0.15); // close to the face, then jump
  jumping.jumpAndRun(1.5);
  assert.equal(jumping.footing.y, 0.8);
  assert.equal(jumping.footing.grounded, true);
  assert.ok(jumping.x > 0, 'standing on the box, x = ' + jumping.x);
});

test('jumping at a box taller than a jump reaches never lands on it', () => {
  for (const h of [0.9, 1.2, 3]) {
    const world = worldWith({ x: 10, z: 0, w: 20, d: 6, h });
    const w = new Walker(world, { x: -1 });
    w.jumpAndRun(1.5);
    assert.equal(w.footing.y, 0, 'h = ' + h);
    assert.ok(w.highest < 0.82, 'h = ' + h + ', highest ' + w.highest);
    assert.ok(w.x < 0, 'h = ' + h + ' blocked, x = ' + w.x);
  }
});

test('the highest box a jump can reach is the maxClimb limit', () => {
  const jump = new JumpMotion();
  assert.ok(jump.apex < FOOTING.maxClimb, 'a jump peaks at ' + jump.apex);
  assert.ok(jump.apex > 0.8);
  assert.ok(FOOTING.stepHeight < jump.apex);
});

test('walking off the edge drops the player; a small drop keeps them on the ground', () => {
  const tall = new Walker(worldWith({ x: 0, z: 0, w: 4, d: 6, h: 0.7 }), { x: 0 });
  tall.footing.motion.reset(0.7);
  tall.footing.base = 0.7;
  tall.run(1.0);
  assert.equal(tall.footing.y, 0, 'fell back to the ground');
  assert.equal(tall.footing.eyeLag, 0);

  const low = new Walker(worldWith({ x: 0, z: 0, w: 4, d: 6, h: 0.3 }), { x: 0 });
  low.footing.motion.reset(0.3);
  low.footing.base = 0.3;
  low.run(0.6);
  low.step();
  assert.equal(low.footing.y, 0);
});

test('a fall takes time: after walking off a 0.7 m box the feet are still above the ground', () => {
  const w = new Walker(worldWith({ x: 0, z: 0, w: 2, d: 6, h: 0.7 }), { x: 0 });
  w.footing.motion.reset(0.7);
  w.footing.base = 0.7;
  let airborne = 0;
  for (let i = 0; i < 120; i++) {
    w.step();
    if (!w.footing.grounded) airborne++;
  }
  assert.ok(airborne >= 5, 'fell for ' + airborne + ' frames');
  assert.equal(w.footing.y, 0);
});

test('standing on a box, the player can walk across and jump off to another box', () => {
  const world = worldWith(
    { id: 'a', x: 0, z: 0, w: 2, d: 6, h: 0.7 },
    { id: 'b', x: 2.2, z: 0, w: 20, d: 6, h: 0.7 },
  );
  const w = new Walker(world, { x: 0 });
  w.footing.motion.reset(0.7);
  w.footing.base = 0.7;
  w.run(0.4);
  assert.equal(w.footing.y, 0.7);
  w.jumpAndRun(1.2);
  assert.equal(w.footing.y, 0.7);
  assert.ok(w.x > 1.2, 'now on box b, x = ' + w.x);
});

test('invisible boundary walls always block, even low ones and from the top of a box', () => {
  for (const h of [0.3, 0.45, 1, 3]) {
    const world = worldWith({ id: 'wall', x: 1, z: 0, w: 1, d: 8, h, visible: false });
    const w = new Walker(world, { x: -1 });
    w.run(1.5);
    assert.equal(w.footing.y, 0, 'walking, h = ' + h);
    assert.ok(w.x < 0.5, 'walking, h = ' + h + ', x = ' + w.x);
  }
  for (const h of [1, 3]) {
    const world = worldWith({ id: 'wall', x: 1, z: 0, w: 1, d: 8, h, visible: false });
    const w = new Walker(world, { x: -1 });
    w.jumpAndRun(1.5);
    assert.equal(w.footing.y, 0, 'jumping, h = ' + h);
    assert.ok(w.x < 0.5, 'jumping, h = ' + h + ', x = ' + w.x);
  }
  const world = worldWith({ id: 'crate', x: -1, z: 0, w: 1, d: 1, h: 0.4 }, { id: 'wall', x: 0.5, z: 0, w: 0.5, d: 8, h: 3, visible: false });
  const w = new Walker(world, { x: -1 });
  w.run(0.3);
  w.jumpAndRun(1.5);
  assert.ok(w.x < 0.1, 'stayed inside the boundary, x = ' + w.x);
  assert.ok(w.highest < 1);
});

test('a ceiling stops the head: a jump under a low beam is cut short', () => {
  const world = worldWith({ x: 0, z: 0, w: 4, d: 4, y: 2.2, h: 0.3 });
  const f = new Footing(world);
  f.place(0, 0);
  assert.equal(f.jump(), true);
  let highest = 0;
  for (let i = 0; i < 90; i++) {
    f.update(DT, 0, 0);
    highest = Math.max(highest, f.y);
  }
  assert.ok(highest <= 2.2 - 1.8 + 1e-9, 'highest ' + highest);
  assert.equal(f.y, 0);
});

test('place puts a player who spawns on a low box on top of it', () => {
  const f = new Footing(worldWith({ x: 0, z: 0, w: 2, d: 2, h: 0.3 }));
  f.place(0, 0);
  assert.equal(f.y, 0.3);
  f.place(5, 5);
  assert.equal(f.y, 0);
});

test('the eye lags behind a step up and catches up smoothly', () => {
  const world = worldWith({ x: 10, z: 0, w: 20, d: 6, h: 0.4 });
  const w = new Walker(world);
  let stepFrame = -1;
  const lags = [];
  for (let i = 0; i < 90; i++) {
    const before = w.footing.y;
    w.step();
    if (stepFrame < 0 && w.footing.y > before) stepFrame = i;
    if (stepFrame >= 0) lags.push(w.footing.eyeLag);
  }
  assert.ok(stepFrame > 0);
  assert.ok(lags[0] < -0.2, 'first frame lags by ' + lags[0]);
  for (let i = 1; i < lags.length; i++) assert.ok(lags[i] >= lags[i - 1] - 1e-12, 'never gets worse');
  assert.equal(lags.at(-1), 0);
  assert.ok(lags[0] > -0.4 - 1e-9, 'the glide starts from the old eye, not below it');
});

test('EyeSmoother: a jolt fades out; a step down lags upward', () => {
  const eyes = new EyeSmoother({ rate: 10 });
  eyes.jolt(0.4);
  assert.equal(eyes.offset, -0.4);
  eyes.update(0.1);
  assert.ok(Math.abs(eyes.offset + 0.4 * Math.exp(-1)) < 1e-9);
  for (let i = 0; i < 100; i++) eyes.update(0.05);
  assert.equal(eyes.offset, 0);
  eyes.jolt(-0.3);
  assert.equal(eyes.offset, 0.3);
  assert.throws(() => new EyeSmoother({ rate: 0 }), RangeError);
});

test('JumpMotion lands on a raised floor and snapTo stops a rise', () => {
  const jump = new JumpMotion();
  jump.floor = 0.5;
  jump.height = 0.5;
  assert.equal(jump.grounded, true);
  assert.equal(jump.jump(), true);
  jump.update(DT);
  assert.ok(jump.height > 0.5);
  jump.snapTo(0.9);
  assert.equal(jump.height, 0.9);
  assert.equal(jump.velocity, 0);
  assert.equal(jump.grounded, true);
  assert.equal(jump.bump(5), false);
});
