import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { PLAYER_BODY } from '../web/js/player/PlayerBody.js';
import { PLAYER_SPEED } from '../web/js/player/PlayerSpeed.js';
import { RemoteController, InputResult, MAX_INPUT_GAP_SECONDS } from '../server/game/RemoteController.js';

function fixture({ walls = [] } = {}) {
  const collision = new CollisionWorld();
  for (const wall of walls) collision.add(wall);
  const session = { canMove: true, rooted: false, context: { collision }, isRooted() { return this.rooted; } };
  const controller = new RemoteController({ x: 0, z: 0, yaw: 0.5 }, { now: 1000 }).attach(session, 'p1');
  return { session, controller };
}

const input = (seq, fields) => ({ t: 'input', seq, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, ...fields });
const sprint = (seq, fields) => input(seq, { sprint: true, ...fields });

test('RemoteController starts as plain data at its spawn', () => {
  const { controller } = fixture();
  assert.deepEqual([controller.x, controller.y, controller.z, controller.yaw, controller.pitch], [0, 0, 0, 0.5, 0]);
  assert.equal(controller.speedMultiplier, 1);
  assert.equal(controller.ack, -1);
  assert.equal(controller.speed, PLAYER_SPEED.sprint);
});

test('a legal move is taken as is and advances ack; old or repeated seq is ignored', () => {
  const { controller } = fixture();
  assert.equal(controller.accept(input(1, { x: 0.1, z: -0.2, yaw: 1, pitch: 0.2 }), 1033), InputResult.MOVED);
  assert.deepEqual([controller.x, controller.z, controller.yaw, controller.pitch, controller.ack], [0.1, -0.2, 1, 0.2, 1]);
  assert.equal(controller.accept(input(1, { x: 5 }), 1066), InputResult.STALE);
  assert.equal(controller.accept(input(0, { x: 5 }), 1066), InputResult.STALE);
  assert.equal(controller.x, 0.1);
  assert.equal(controller.ack, 1);
});

test('a move longer than speed × time × 1.5 + 0.5 m is cut to that length', () => {
  const { controller } = fixture();
  const seconds = 0.1;
  const limit = PLAYER_SPEED.sprint * seconds * 1.5 + 0.5;
  assert.equal(controller.accept(sprint(1, { x: 20 }), 1000 + seconds * 1000), InputResult.CLAMPED);
  assert.ok(Math.abs(controller.x - limit) < 1e-9);
  assert.equal(controller.z, 0);
});

test('the allowance follows the speed multiplier and a long silence earns at most one second', () => {
  const { controller } = fixture();
  controller.speedMultiplier = 2;
  assert.ok(Math.abs(controller.allowance(0.1, true) - (PLAYER_SPEED.sprint * 2 * 0.1 * 1.5 + 0.5)) < 1e-9);
  controller.speedMultiplier = 1;
  controller.accept(sprint(1, { x: 100 }), 1000 + 60_000);
  assert.ok(Math.abs(controller.x - controller.allowance(MAX_INPUT_GAP_SECONDS, true)) < 1e-9);
});

test('flooding 300 inputs a second cannot outrun speed × 1.5 plus the capped slack', () => {
  const { controller } = fixture();
  const seconds = 2;
  const perSecond = 300;
  let now = 1000;
  for (let seq = 1; seq <= seconds * perSecond; seq++) {
    now += 1000 / perSecond;
    // Every message claims a full 0.5 m step, which the old per-message slack would have allowed.
    controller.accept(input(seq, { x: controller.x + 0.5 }), now);
  }
  const ceiling = PLAYER_SPEED.sprint * 1.5 * seconds + 0.5 + 0.5 * seconds;
  assert.ok(controller.x <= ceiling + 1e-6, `moved ${controller.x} m in ${seconds} s, at most ${ceiling}`);
});

test('a legit 30 Hz sprint with arrival jitter and late bursts is never clamped', () => {
  const { controller } = fixture();
  const step = 1 / 30;
  let arrived = 1000;
  let x = 0;
  for (let seq = 1; seq <= 120; seq++) { // four seconds: a full stamina bar lasts longer than that
    x += PLAYER_SPEED.sprint * step;
    // Sent every 33 ms; arrives 10..70 ms later, with a 250 ms hiccup every 50 inputs, in order.
    const delay = 40 + 30 * Math.sin(seq * 1.7) + (seq % 50 === 25 ? 250 : 0);
    arrived = Math.max(arrived, 1000 + seq * step * 1000 + delay);
    assert.equal(controller.accept(sprint(seq, { x }), arrived), InputResult.MOVED, `input ${seq} was clamped`);
  }
  assert.ok(Math.abs(controller.x - x) < 1e-9);
});

test('a burst after a one-second network stall is taken without clamping', () => {
  const { controller } = fixture();
  let x = 0;
  for (let seq = 1; seq <= 30; seq++) {
    x += PLAYER_SPEED.sprint / 30;
    // Nothing arrives for a second, then all 30 inputs come in a millisecond apart.
    assert.equal(controller.accept(sprint(seq, { x }), 2000 + seq), InputResult.MOVED, `input ${seq} was clamped`);
  }
});

test('walls stop the move: a reported position behind a wall is pulled back in front of it', () => {
  const wall = new Aabb(-5, 0, -1.5, 5, 3, -1);
  const { controller } = fixture({ walls: [wall] });
  assert.equal(controller.accept(input(1, { z: -2 }), 1500), InputResult.CLAMPED);
  assert.ok(controller.z > wall.maxZ + PLAYER_BODY.radius - 1e-6, `stays in front of the wall, z=${controller.z}`);
});

test('rooted or not-playing players only turn; feet height stays within a jump', () => {
  const { session, controller } = fixture();
  session.rooted = true;
  assert.equal(controller.accept(input(1, { x: 0.2, yaw: 2 }), 1033), InputResult.ROOTED);
  assert.deepEqual([controller.x, controller.yaw, controller.ack], [0, 2, 1]);
  session.rooted = false;
  session.canMove = false;
  assert.equal(controller.accept(input(2, { x: 0.2 }), 1066), InputResult.ROOTED);
  session.canMove = true;
  assert.equal(controller.accept(input(3, { y: 9, pitch: 3 }), 1100), InputResult.CLAMPED);
  assert.ok(controller.y > 0 && controller.y < 1, 'cut to what a jump reaches, y = ' + controller.y);
  assert.equal(controller.pitch, 65 * (Math.PI / 180));
  const detached = new RemoteController({ x: 0, z: 0 });
  assert.equal(detached.accept(input(1, { x: 0.1, pitch: -3 }), 0), InputResult.ROOTED);
  assert.equal(detached.pitch, -65 * (Math.PI / 180));
});

test('a player downed in mid-jump comes down to the ground (or the box under them), not hovering till revived', () => {
  const { session, controller } = fixture({ walls: [new Aabb(1, 0, -1, 3, 0.8, 1)] });
  let now = 1000;
  let seq = 0;
  const send = fields => controller.accept(input(++seq, fields), now += 50);
  for (const y of [0.21, 0.4, 0.55]) send({ y });
  assert.ok(controller.y > 0.5, 'in the air, y = ' + controller.y);
  session.rooted = true; // downed at the top of the jump
  assert.equal(send({ y: 0.6 }), InputResult.ROOTED);
  assert.equal(controller.y, 0, 'down on the floor');
  assert.equal(controller.x, 0, 'without moving sideways');
  session.rooted = false;
  assert.equal(send({ y: 0 }), InputResult.MOVED, 'back up where the browser says it lies');
  // Over a crate: it lands on the crate's top.
  Object.assign(controller, { x: 2, y: 1.3 });
  controller.feet.reset(0.8);
  controller.feet.airTime = 0.2;
  session.rooted = true;
  send({ x: 2, y: 1.3 });
  assert.equal(controller.y, 0.8);
});

test('aimInto casts from the eyes: yaw 0 looks toward −Z, positive yaw turns left, positive pitch up', () => {
  const { controller } = fixture();
  const aim = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 0 } };
  Object.assign(controller, { x: 1, y: 0.25, z: 2, yaw: 0, pitch: 0 });
  controller.aimInto(aim);
  assert.deepEqual(aim.origin, { x: 1, y: 0.25 + PLAYER_BODY.eyeHeight, z: 2 });
  assert.deepEqual(aim.direction, { x: -0, y: 0, z: -1 });
  Object.assign(controller, { yaw: Math.PI / 2, pitch: Math.PI / 6 });
  controller.aimInto(aim);
  assert.ok(Math.abs(aim.direction.x + Math.cos(Math.PI / 6)) < 1e-9, 'left is −X');
  assert.ok(Math.abs(aim.direction.y - 0.5) < 1e-9);
  assert.ok(Math.abs(aim.direction.z) < 1e-9);
});
