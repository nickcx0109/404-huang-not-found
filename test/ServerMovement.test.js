import test from 'node:test';
import assert from 'node:assert/strict';
import { Aabb, CollisionWorld } from '../web/js/CollisionWorld.js';
import { Footing, FOOTING } from '../web/js/player/Footing.js';
import { PLAYER_SPEED, SPRINT_MIN_SPEED_SHARE } from '../web/js/player/PlayerSpeed.js';
import { Stamina, STAMINA } from '../web/js/player/Stamina.js';
import { RemoteController, InputResult } from '../server/game/RemoteController.js';
import { FeetCheck } from '../server/game/FeetCheck.js';

const STEP = 1 / 30;

function worldWith(...colliders) {
  const world = new CollisionWorld();
  for (const c of colliders) world.add(Aabb.fromCollider({ y: 0, ...c }));
  return world;
}

function serverFor(world, spawn = { x: 0, z: 0 }) {
  const session = { canMove: true, context: { collision: world }, isRooted: () => false };
  return new RemoteController(spawn, { now: 1000 }).attach(session, 'p1');
}

/** Sends one input per 1/30 s, arriving with a little jitter like a real connection. */
class Sender {
  constructor(controller) {
    this.controller = controller;
    this.seq = 0;
    this.time = 0;
    this.results = [];
  }

  send(pose) {
    this.seq++;
    this.time += STEP;
    const jitter = 15 * (1 + Math.sin(this.seq * 1.7));
    const arrival = 1000 + this.time * 1000 + jitter;
    this.arrived = Math.max(this.arrived ?? 0, arrival);
    const result = this.controller.accept({ t: 'input', seq: this.seq, yaw: 0, pitch: 0, sprint: false, ...pose }, this.arrived);
    this.results.push(result);
    return result;
  }

  get clamped() {
    return this.results.filter(result => result !== InputResult.MOVED).length;
  }
}

/**
 * A browser player the way PlayerController plays it: Footing for the feet, Stamina for sprinting,
 * walking along +X at the best speed it may.
 */
class Client {
  constructor(world, sender, { x = 0 } = {}) {
    this.footing = new Footing(world);
    this.stamina = new Stamina();
    this.sender = sender;
    this.x = x;
    this.z = 0;
    this.footing.place(this.x, this.z);
    this.wantsSprint = true;
  }

  frame({ forward = true, jump = false } = {}) {
    const sprinting = forward && this.wantsSprint && this.stamina.canSprint;
    const speed = sprinting ? PLAYER_SPEED.sprint : PLAYER_SPEED.walk;
    if (jump && this.footing.jump()) this.stamina.spendJump();
    const moved = this.footing.move(this.x, this.z, forward ? speed * STEP : 0, 0);
    const walked = moved.x - this.x;
    this.x = moved.x;
    this.z = moved.z;
    this.footing.update(STEP, this.x, this.z);
    this.stamina.update(STEP, sprinting && walked / STEP > PLAYER_SPEED.walk * SPRINT_MIN_SPEED_SHARE);
    return this.sender.send({ x: this.x, y: this.footing.y, z: this.z, sprint: sprinting });
  }
}

test('a browser that does not say it sprints is held to walking speed', () => {
  const server = serverFor(worldWith());
  const sender = new Sender(server);
  const seconds = 6;
  let x = 0;
  for (let i = 0; i < seconds / STEP; i++) {
    x += PLAYER_SPEED.sprint * STEP;
    sender.send({ x, y: 0, z: 0 }); // moves at sprint speed without claiming it
  }
  const ceiling = PLAYER_SPEED.walk * 1.2 * seconds + PLAYER_SPEED.walk * 1.2 + 0.5 + 0.5 * seconds;
  assert.ok(server.x <= ceiling + 1e-6, `moved ${server.x} m, at most ${ceiling}`);
  assert.ok(server.x < PLAYER_SPEED.sprint * seconds * 0.9, 'clearly slower than sprinting');
});

/** What a player who sprints whenever the bar allows covers in `seconds`, the best an honest client can do. */
function honestMetres(seconds) {
  const bar = new Stamina();
  let metres = 0;
  for (let i = 0; i < seconds / STEP; i++) {
    const sprinting = bar.canSprint;
    bar.update(STEP, sprinting);
    metres += (sprinting ? PLAYER_SPEED.sprint : PLAYER_SPEED.walk) * STEP;
  }
  return metres;
}

test('claiming sprint all the time cannot beat what a player with a stamina bar can do', () => {
  const server = serverFor(worldWith());
  const sender = new Sender(server);
  const seconds = 30;
  let dryAt = null;
  for (let i = 0; i < seconds / STEP; i++) {
    // A cheat that is always one sprint step ahead of where the server has it, and always says "sprint".
    sender.send({ x: server.x + PLAYER_SPEED.sprint * STEP, y: 0, z: 0, sprint: true });
    if (dryAt === null && !server.stamina.canSprint) dryAt = i * STEP;
  }
  assert.ok(dryAt > 4.5 && dryAt < 6, 'ran dry after about 5 s, at ' + dryAt);
  const honest = honestMetres(seconds);
  const unlimited = PLAYER_SPEED.sprint * seconds;
  // The cheat's edge is the slack of winded walking (about 0.7 m/s); with a bar that refills at once the honest
  // player already sprints most of the time, so the edge is measured against the honest player.
  assert.ok(server.x < honest * 1.13, `cheat ${server.x} m, honest ${honest} m`);
  assert.ok(server.x - honest < 0.8 * seconds, `cheat gains ${server.x - honest} m in ${seconds} s`);
  assert.ok(server.x < unlimited * 0.98, `cheat ${server.x} m, unlimited ${unlimited} m`);
});

test('once the bar is dry a sprint claim earns no more than winded walking, and the lock ends when it refills', () => {
  const server = serverFor(worldWith());
  const sender = new Sender(server);
  for (let i = 0; i < 6 / STEP; i++) sender.send({ x: server.x + PLAYER_SPEED.sprint * STEP, y: 0, z: 0, sprint: true });
  assert.equal(server.stamina.canSprint, false, 'dry after six seconds of sprinting');
  assert.equal(server.allowance(STEP, true), server.allowance(STEP, false));
  assert.ok(server.allowance(STEP, true) < PLAYER_SPEED.walk * (0.3 + STEP) + 0.5 + 1e-9);
  for (let i = 0; i < 4 / STEP; i++) sender.send({ x: server.x, y: 0, z: 0 });
  assert.equal(server.stamina.canSprint, true, 'rested for four seconds');
  assert.ok(server.allowance(STEP, true) > server.allowance(STEP, false), 'sprinting is allowed again');
});

test('an honest player who sprints while the bar allows is never clamped, over a minute with jitter', () => {
  const world = worldWith();
  const server = serverFor(world);
  const sender = new Sender(server);
  const client = new Client(world, sender);
  for (let i = 0; i < 60 / STEP; i++) client.frame();
  assert.equal(sender.clamped, 0, sender.clamped + ' inputs were clamped');
  assert.ok(client.x > 250, 'covered ' + client.x + ' m');
});

test('standing still with sprint held neither costs stamina nor earns walking room', () => {
  const server = serverFor(worldWith());
  const sender = new Sender(server);
  for (let i = 0; i < 3 / STEP; i++) sender.send({ x: 0, y: 0, z: 0, sprint: true });
  assert.equal(server.stamina.ratio, 1);
  assert.equal(server.stamina.canSprint, true);
});

test('an honest jump onto a box, walking across it and dropping off is never clamped', () => {
  const world = worldWith({ id: 'crate', x: 4, z: 0, w: 2, d: 4, h: 0.7 });
  const server = serverFor(world, { x: 0, z: 0 });
  const sender = new Sender(server);
  const client = new Client(world, sender);
  client.wantsSprint = false;
  let onTop = 0;
  for (let i = 0; i < 4 / STEP; i++) {
    client.frame({ jump: i === 12 });
    if (client.footing.y === 0.7 && server.y === 0.7) onTop++;
  }
  assert.equal(sender.clamped, 0, 'inputs clamped: ' + sender.results.filter(r => r !== 'moved').length);
  assert.ok(onTop > 10, 'stood on the box for ' + onTop + ' inputs');
  assert.equal(client.footing.y, 0, 'dropped off the far side');
  assert.equal(server.y, 0);
  assert.ok(Math.abs(server.x - client.x) < 1e-6);
});

test('standing on a box is not rubber-banded: the server keeps the player on top', () => {
  const world = worldWith({ id: 'crate', x: 3, z: 0, w: 4, d: 4, h: 0.8 });
  const server = serverFor(world, { x: -1, z: 0 });
  const sender = new Sender(server);
  const client = new Client(world, sender, { x: -1 });
  client.wantsSprint = false;
  // The crate face is at x = 1: walk up to it, jump, land on top and stop there.
  let lowest = Infinity;
  for (let i = 0; i < 1.0 / STEP; i++) {
    client.frame({ jump: i === 8 });
    lowest = Math.min(lowest, server.stamina.value);
  }
  for (let i = 0; i < 1.5 / STEP; i++) client.frame({ forward: false });
  assert.equal(client.footing.y, 0.8);
  assert.equal(sender.clamped, 0);
  assert.equal(server.y, 0.8);
  assert.ok(Math.abs(server.x - client.x) < 1e-6, `server ${server.x}, client ${client.x}`);
  assert.ok(lowest < server.stamina.cap - 0.07, 'the jump cost stamina, lowest ' + lowest);
});

test('a low curb is stepped onto without a jump and without clamping', () => {
  const world = worldWith({ id: 'curb', x: 5, z: 0, w: 10, d: 6, h: 0.4 });
  const server = serverFor(world, { x: -2, z: 0 });
  const sender = new Sender(server);
  const client = new Client(world, sender, { x: -2 });
  client.wantsSprint = false;
  for (let i = 0; i < 2 / STEP; i++) client.frame();
  assert.equal(client.footing.y, 0.4);
  assert.equal(server.y, 0.4);
  assert.equal(sender.clamped, 0);
  assert.equal(server.stamina.ratio, 1, 'stepping up is free');
});

test('hovering in mid air is cut short: a reported height must follow a jump arc', () => {
  const world = worldWith();
  const server = serverFor(world);
  const sender = new Sender(server);
  let highest = 0;
  for (let i = 0; i < 2 / STEP; i++) {
    sender.send({ x: 0, y: 0.8, z: 0 });
    if (i * STEP > 0.8) highest = Math.max(highest, server.y);
  }
  assert.equal(server.y, 0, 'back on the ground although the browser kept saying 0.8');
  assert.equal(highest, 0);
});

test('walking off a box is a fall, not a jump: a body that keeps reporting the box height comes down at once', () => {
  // An AI seat reports the last height it was given; a modified browser can do the same on purpose.
  const world = worldWith({ id: 'crate', x: -1, z: 0, w: 2, d: 4, h: 0.8 });
  const server = serverFor(world, { x: -1, z: 0 });
  server.y = 0.8;
  server.feet.reset(0.8);
  const sender = new Sender(server);
  let x = -1;
  let floatedTo = null;
  for (let i = 0; i < 1.5 / STEP; i++) {
    x += PLAYER_SPEED.walk * STEP;
    sender.send({ x, y: 0.8, z: 0 });
    if (server.x > 0.35 && server.y > 0.4) floatedTo = server.x;
  }
  assert.equal(server.y, 0);
  // A real fall from 0.8 m at walking speed passes half way down about 1.5 m out (body edge 0.35 m + 0.25 s of falling).
  assert.ok(floatedTo === null || floatedTo < 1.7, `it walked on air at the box height to x = ${floatedTo}`);
  assert.equal(server.stamina.ratio, 1, 'falling off is not a jump');
});

test('a jump from the very edge of a box, a step after the server lost the box, still gets the jump arc', () => {
  const world = worldWith({ id: 'crate', x: -1, z: 0, w: 2, d: 4, h: 0.8 });
  const feet = new FeetCheck();
  feet.reset(0.8);
  // Off the box at the same height (the server's rounded x is already past the edge), then the jump arrives.
  feet.settle(world, 0.5, 0, 0.8, STEP);
  const verdict = feet.settle(world, 0.55, 0, 0.95, STEP);
  assert.equal(verdict.y, 0.95, 'the jump is not cut down to a fall');
  assert.equal(verdict.jumped, true);
});

test('a reported height is never more than a jump above the surface under the feet', () => {
  const server = serverFor(worldWith());
  const sender = new Sender(server);
  assert.equal(sender.send({ x: 0, y: 3, z: 0 }), InputResult.CLAMPED);
  assert.ok(server.y <= FOOTING.maxClimb + 0.02 + 1e-9, 'y = ' + server.y);
  assert.equal(sender.send({ x: 0, y: -4, z: 0 }), InputResult.CLAMPED);
  assert.equal(server.y, 0);
});

test('a box too tall to climb still blocks a player who reports being higher than they are', () => {
  const world = worldWith({ id: 'wall', x: 3, z: 0, w: 1, d: 8, h: 1.2 });
  const server = serverFor(world);
  const sender = new Sender(server);
  for (let i = 0; i < 2 / STEP; i++) sender.send({ x: Math.min(6, 4 * STEP * (i + 1)), y: 0.85, z: 0 });
  assert.ok(server.x < 2.5, 'stopped in front of the box, x = ' + server.x);
});

test('an invisible boundary wall stops a player however high they claim to be', () => {
  const world = worldWith({ id: 'edge', x: 3, z: 0, w: 1, d: 8, h: 3, visible: false });
  const server = serverFor(world);
  const sender = new Sender(server);
  for (let i = 0; i < 2 / STEP; i++) sender.send({ x: Math.min(6, 4 * STEP * (i + 1)), y: 0.85, z: 0 });
  assert.ok(server.x < 2.5, 'stopped in front of the wall, x = ' + server.x);
});

test('FeetCheck follows the surface: base rises on a box and falls back, and a jump is paid for once', () => {
  const world = worldWith({ id: 'crate', x: 0, z: 0, w: 2, d: 2, h: 0.7 });
  const feet = new FeetCheck();
  assert.deepEqual(feet.settle(world, 5, 5, 0, STEP), { y: 0, jumped: false });
  assert.deepEqual(feet.settle(world, 0, 0, 0.7, STEP), { y: 0.7, jumped: false, });
  assert.equal(feet.base, 0.7);
  assert.equal(feet.prepare(world, 0, 0, 0.69), 0.7, 'a hair below the top snaps up onto it');
  assert.equal(feet.prepare(world, 0, 0, 5), 0.7 + FOOTING.maxClimb + 0.02);
  assert.deepEqual(feet.settle(world, 5, 5, 0.85, STEP), { y: 0.85, jumped: true });
  assert.equal(feet.settle(world, 5, 5, 1.0, STEP).jumped, false, 'the same jump is not charged twice');
  feet.settle(world, 5, 5, 0, STEP);
  assert.equal(feet.base, 0);
});

test('arrival jitter during a steady sprint is not turned into a refill', () => {
  const server = serverFor(worldWith());
  const sender = new Sender(server);
  const seconds = STAMINA.drainSeconds - 0.5;
  for (let i = 0; i < seconds / STEP; i++) sender.send({ x: server.x + PLAYER_SPEED.sprint * STEP, y: 0, z: 0, sprint: true });
  const honest = new Stamina(STAMINA, { grace: 0.5 });
  for (let i = 0; i < seconds / STEP; i++) honest.update(STEP, true);
  assert.ok(Math.abs(server.stamina.ratio - honest.ratio) < 0.04, `server ${server.stamina.ratio}, steady ${honest.ratio}`);
  for (let i = 0; i < 0.5 / STEP; i++) sender.send({ x: server.x, y: 0, z: 0 });
  honest.update(0.5, false);
  assert.ok(Math.abs(server.stamina.ratio - honest.ratio) < 0.04, 'the rest is paid out once the sprint ends');
});
