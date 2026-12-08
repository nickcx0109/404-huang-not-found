import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { FuelField } from '../web/js/game/fuel/FuelField.js';
import { FuelSetDown } from '../web/js/game/fuel/FuelSetDown.js';
import { BARREL_STATE } from '../web/js/game/fuel/FuelBarrel.js';

const LEVEL = { markers: [
  { id: 'fuel_01', type: 'fuel', x: 0, z: 0, r: 0.8 },
  { id: 'lift', type: 'objective', x: 0, z: -30, r: 1.6 },
] };

function fixture(collision) {
  const events = new EventBus();
  const ctx = { events, players: [], enemies: [], time: 0, collision };
  const field = FuelField.fromLevel(LEVEL, { depot: 'lift', required: 1, total: 1 });
  const player = new CombatPlayer('p1', { x: 0, z: 0 }, events);
  ctx.players.push(player);
  const carry = (x, z, yaw = 0) => {
    if (!field.barrelOf('p1')) field.take(player, ctx);   // lifted where it stands, then walked to the spot
    player.controller.x = player.position.x = x;
    player.controller.z = player.position.z = z;
    player.controller.yaw = yaw;
  };
  return { ctx, field, player, carry, setDown: new FuelSetDown(field) };
}

const spot = barrel => [Number(barrel.position.x.toFixed(3)), Number(barrel.position.z.toFixed(3))];

test('with nothing on the back there is nothing to offer and nothing to take', () => {
  const { ctx, player, setDown } = fixture();
  assert.equal(setDown.offerFor(player, {}), null);
  assert.equal(setDown.take(player, ctx), false);
});

test('a carrier is offered setting the barrel down', () => {
  const { player, carry, setDown } = fixture();
  carry(0, 0);
  const out = {};
  assert.equal(setDown.offerFor(player, out), out);
  assert.equal(out.verb, 'prompt.fuel.setDown');
});

test('the barrel goes about a metre in front: yaw 0 looks toward -Z, a quarter turn toward -X', () => {
  const { ctx, field, player, carry, setDown } = fixture();
  carry(5, 5, 0);
  assert.equal(setDown.take(player, ctx), true);
  assert.deepEqual([field.barrels[0].state, ...spot(field.barrels[0])], [BARREL_STATE.GROUND, 5, 4]);
  assert.equal(field.barrelOf('p1'), null);
  assert.equal(setDown.take(player, ctx), false, 'a barrel on the ground is not on the back');
});

test('other yaws put it in front of where the carrier looks', () => {
  for (const [yaw, expected] of [[Math.PI / 2, [4, 5]], [Math.PI, [5, 6]], [-Math.PI / 2, [6, 5]]]) {
    const { ctx, field, player, carry, setDown } = fixture();
    carry(5, 5, yaw);
    setDown.take(player, ctx);
    assert.deepEqual(spot(field.barrels[0]), expected, `yaw ${yaw}`);
  }
});

test('a wall in the way sets it down at the feet', () => {
  const { ctx, field, player, carry, setDown } = fixture({ raycast: () => 0.4, hit: () => false });
  carry(5, 5, 0);
  setDown.take(player, ctx);
  assert.deepEqual(spot(field.barrels[0]), [5, 5]);
});

test('a prop where the barrel would stand sets it down at the feet', () => {
  const { ctx, field, player, carry, setDown } = fixture({ raycast: () => Infinity, hit: () => true });
  carry(5, 5, 0);
  setDown.take(player, ctx);
  assert.deepEqual(spot(field.barrels[0]), [5, 5]);
});

test('outside the level bounds sets it down at the feet', () => {
  const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  const { ctx, field, player, carry, setDown } = fixture({ raycast: () => Infinity, hit: () => false, bounds });
  carry(0, -9.9, 0);
  setDown.take(player, ctx);
  assert.deepEqual(spot(field.barrels[0]), [0, -9.9]);
});

test('a clear way with a collision world still puts it in front', () => {
  const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  const { ctx, field, player, carry, setDown } = fixture({ raycast: () => Infinity, hit: () => false, bounds });
  carry(0, 0, 0);
  setDown.take(player, ctx);
  assert.deepEqual(spot(field.barrels[0]), [0, -1]);
});
