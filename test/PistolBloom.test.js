import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { Aabb, CollisionWorld } from '../web/js/CollisionWorld.js';
import { RecoilKick } from '../web/js/player/RecoilKick.js';
import { Pistol } from '../web/js/weapons/Pistol.js';
import { StarterPistol } from '../web/js/weapons/StarterPistol.js';
import { BloomFire } from '../web/js/weapons/BloomFire.js';

const degrees = radians => radians * 180 / Math.PI;

test('the pistol cannot fire faster than two and a half shots a second, however fast the trigger is pulled', () => {
  const pistol = new Pistol({ fire: () => null });
  assert.ok(pistol.cooldownSeconds >= 0.35 && pistol.cooldownSeconds <= 0.45, 'cooldown ' + pistol.cooldownSeconds);
  const ctx = { time: 0, events: new EventBus() };
  let shots = 0;
  for (let time = 0; time < 2; time += 0.01) {
    ctx.time = time;
    if (pistol.fire(ctx)) shots++;
  }
  assert.ok(shots <= 5 && shots >= 4, `a click every 10 ms still gives about 2.5 a second: ${shots} in 2 s`);
  assert.equal(new StarterPistol().cooldownSeconds, pistol.cooldownSeconds, 'the starter pistol shares it');
});

function bloomContext(rngValues) {
  const samples = [...rngValues];
  const seen = [];
  const aim = { origin: { x: 0, y: 1, z: 0 }, direction: { x: 0, y: 0, z: -1 } };
  const ctx = { time: 0, aim, rng: () => (samples.length ? samples.shift() : 0.5) };
  const mode = new BloomFire({ perShot: 0.02, max: 0.06, drainPerSecond: 0.04,
    fireMode: { fire: (shot, inner) => { seen.push({ ...inner.aim.direction }); return null; } } });
  return { ctx, mode, seen };
}

const tilt = direction => Math.hypot(direction.x, direction.y) / -direction.z;

test('BloomFire: the first shot is exact, quick shots spread more, waiting brings it back', () => {
  // each shot draws an angle then a radius sample; a radius sample of 1 gives the full spread
  const { ctx, mode, seen } = bloomContext([0.3, 1, 0.3, 1, 0.3, 1, 0.3, 1, 0.3, 1, 0.3, 1]);
  const shot = { damage: 34, range: 60 };
  for (const time of [0, 0.25, 0.5, 0.75]) {
    ctx.time = time;
    mode.fire(shot, ctx, 'p1', 'pistol');
  }
  assert.deepEqual(seen[0], { x: 0, y: 0, z: -1 }, 'first shot exact');
  assert.ok(Math.abs(tilt(seen[1]) - 0.01) < 1e-9, 'second: ' + tilt(seen[1]));
  assert.ok(Math.abs(tilt(seen[2]) - 0.02) < 1e-9, 'third: ' + tilt(seen[2]));
  assert.ok(Math.abs(tilt(seen[3]) - 0.03) < 1e-9, 'fourth: ' + tilt(seen[3]));
  ctx.time = 1.75;
  mode.fire(shot, ctx, 'p1', 'pistol');
  assert.ok(Math.abs(tilt(seen[4]) - 0.01) < 1e-9, 'a calm second drains 0.04 of the 0.05: ' + tilt(seen[4]));
  ctx.time = 5;
  mode.fire(shot, ctx, 'p1', 'pistol');
  assert.deepEqual(seen[5], { x: 0, y: 0, z: -1 }, 'long rest: exact again');
});

test('BloomFire never spreads past its maximum and leaves the shared aim alone', () => {
  const { ctx, mode, seen } = bloomContext([]);
  for (let index = 0; index < 20; index++) {
    ctx.time = index * 0.01;
    mode.fire({ damage: 34, range: 60 }, ctx, 'p1', 'pistol');
  }
  for (const direction of seen) assert.ok(tilt(direction) <= 0.06 + 1e-9);
  assert.deepEqual(ctx.aim.direction, { x: 0, y: 0, z: -1 });
  assert.throws(() => new BloomFire({ perShot: -1 }), /Invalid/);
});

test('the shot follows the view: after the kick the next click flies over the head the first one hit', () => {
  const events = new EventBus();
  const target = { id: 'z', position: { y: 0 }, headHeight: 1.5, damageable: { alive: true },
    hitVolume: new Aabb(-0.3, 0, -20.3, 0.3, 1.8, -19.7) };
  const damage = [];
  events.on(EVENTS.DAMAGE_REQUESTED, info => damage.push(info));
  const ctx = { time: 0, events, rng: () => 0.5, collision: new CollisionWorld(), enemies: [target],
    aim: { origin: { x: 0, y: 1.6, z: 0 }, direction: { x: 0, y: 0, z: -1 } } };
  const pistol = new Pistol();
  pistol.ownerId = 'p1';
  const recoil = RecoilKick.standard(events, 'p1', { rng: () => 0.5 });
  let pitch = 0;
  let now = 0;
  const shoot = () => {
    while (now < ctx.time) {
      pitch += recoil.update(1 / 60).pitch;
      now += 1 / 60;
    }
    ctx.aim.direction.y = Math.sin(pitch);
    ctx.aim.direction.z = -Math.cos(pitch);
    damage.length = 0;
    pistol.fire(ctx);
    return damage.length;
  };
  ctx.time = 0;
  assert.equal(shoot(), 1, 'the first shot is exact and hits');
  ctx.time = 0.4;
  assert.equal(shoot(), 0, 'one kick later the same click flies over the zombie: ' + degrees(pitch));
  recoil.dispose();
});
