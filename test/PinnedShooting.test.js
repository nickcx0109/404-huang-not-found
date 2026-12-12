import test from 'node:test';
import assert from 'node:assert/strict';
import { pouncerWorld, STEP } from './support/pouncerWorld.js';
import { StarterPistol } from '../web/js/weapons/StarterPistol.js';
import { EVENTS } from '../web/js/game/events.js';
import { PLAYER_BODY } from '../web/js/player/PlayerBody.js';

const DEGREES = 180 / Math.PI;

/** A world where the Pouncer has just caught the first player, who holds the starter pistol. */
function pinned(x = 10, z = 0) {
  const world = pouncerWorld();
  world.player.weapons.add(new StarterPistol());
  const pouncer = world.spawn(x, z);
  assert.ok(world.until(() => world.player.pinned, 5) !== null, 'pinned');
  return { world, pouncer, player: world.player };
}

/** Turns the player's controller to look from their lying eye at the middle of the Pouncer's hit box; returns the pitch in degrees. */
function lookAt(player, pouncer) {
  const { x, y, z } = player.controller;
  const box = pouncer.hitVolume;
  const dx = (box.minX + box.maxX) / 2 - x;
  const dz = (box.minZ + box.maxZ) / 2 - z;
  const dy = (box.minY + box.maxY) / 2 - (y + PLAYER_BODY.lyingEyeHeight);
  player.controller.yaw = Math.atan2(-dx, -dz);
  player.controller.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  return player.controller.pitch * DEGREES;
}

function shoot(world, player, times) {
  const shots = [];
  world.ctx.events.on(EVENTS.WEAPON_FIRED, shot => shots.push(shot));
  for (let i = 0; i < times && player.pinned; i++) {
    player.aimInto(world.ctx.aim);
    world.ctx.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: player.id });
    world.run(0.5);
  }
  return shots;
}

test('a pinned player who looks at the Pouncer from the floor hits it, and a few shots free them', () => {
  const { world, pouncer, player } = pinned();
  const pitch = lookAt(player, pouncer);
  assert.ok(pitch > 15 && pitch < 65, `lying pitch ${pitch}`);
  const first = [];
  world.ctx.events.on(EVENTS.WEAPON_FIRED, shot => first.push(shot));
  player.aimInto(world.ctx.aim);
  assert.equal(world.ctx.aim.origin.y, PLAYER_BODY.lyingEyeHeight);
  world.ctx.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: player.id });
  assert.equal(first.length, 1);
  assert.equal(first[0].hit.targetId, pouncer.id);
  world.run(0.5);
  shoot(world, player, 30);
  assert.equal(player.pinned, false, 'thrown off or killed');
  assert.equal(world.session.isRooted(player.id), false);
});

test('a Pouncer sitting behind the player is hit too, past the quarter turn a downed view allows', () => {
  const { world, pouncer, player } = pinned(0, 10);
  const startYaw = player.controller.yaw = 0;
  lookAt(player, pouncer);
  const turn = Math.abs(Math.atan2(Math.sin(player.controller.yaw - startYaw), Math.cos(player.controller.yaw - startYaw)));
  assert.ok(turn > Math.PI * 0.6, `turned ${turn * DEGREES} degrees from the way they faced`);
  const shots = shoot(world, player, 1);
  assert.equal(shots[0].hit.targetId, pouncer.id);
});
