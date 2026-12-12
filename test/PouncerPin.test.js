import test from 'node:test';
import assert from 'node:assert/strict';
import { pouncerWorld, STEP } from './support/pouncerWorld.js';
import { POUNCER_SETTINGS } from '../web/js/enemies/pouncer/pouncerSettings.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { EVENTS } from '../web/js/game/events.js';

const S = POUNCER_SETTINGS;
const phase = pouncer => pouncer.machine.current.name;

/** A world where the Pouncer has just caught the first player. */
function pinned(options) {
  const world = pouncerWorld(options);
  const pouncer = world.spawn(10, 0);
  assert.ok(world.until(() => phase(pouncer) === 'pin', 5) !== null, 'pinned');
  return { world, pouncer, player: world.player };
}

test('a pinned player cannot move or act, and the HUD reads their pin', () => {
  const { world, player } = pinned();
  assert.equal(player.pinned, true);
  assert.equal(world.session.isRooted(player.id), true);
  assert.equal(world.session.canAct(player), false);
  assert.equal(world.session.canUseWeapon(player), true);
  assert.ok(player.pin.progress(world.ctx.time) < 0.3);
});

test('the Pouncer lands on its victim and claws them for steady damage', () => {
  const { world, pouncer, player } = pinned();
  const hurt = [];
  world.ctx.events.on(EVENTS.ENTITY_DAMAGED, ({ entity, amount, info }) => {
    if (entity === player) hurt.push({ amount, kind: info.kind, source: info.sourceId });
  });
  assert.ok(Math.hypot(pouncer.position.x - player.position.x, pouncer.position.z - player.position.z) < 1);
  world.run(2);
  assert.ok(hurt.length >= 3 && hurt.length <= 5, 'claws: ' + hurt.length);
  for (const claw of hurt) assert.deepEqual(claw, { amount: S.pinDamage, kind: 'melee', source: pouncer.id });
  assert.equal(player.damageable.health, 100 - hurt.length * S.pinDamage);
});

test('a teammate who shoots the Pouncer dead frees the player at once', () => {
  const { world, pouncer, player } = pinned({ players: [{ id: 'p1', x: 0, z: 0 }, { id: 'p2', x: 3, z: 6 }] });
  world.hurt(pouncer, 1000, 'p2');
  assert.equal(pouncer.damageable.alive, false);
  world.run(STEP);
  assert.equal(player.pinned, false);
  assert.equal(world.session.isRooted('p1'), false);
  assert.equal(world.session.canAct(player), true);
});

test('a few hits throw the Pouncer off before it dies: it lets go and lands away from the player', () => {
  const { world, pouncer, player } = pinned({ players: [{ id: 'p1', x: 0, z: 0 }, { id: 'p2', x: 3, z: 6 }] });
  const before = pouncer.damageable.health;
  world.hurt(pouncer, S.shakeOffDamage / 2, 'p2');
  world.run(STEP);
  assert.equal(phase(pouncer), 'pin', 'one hit is not enough');
  world.hurt(pouncer, S.shakeOffDamage / 2, 'p2');
  world.run(STEP);
  assert.equal(pouncer.damageable.health, before - S.shakeOffDamage);
  assert.equal(phase(pouncer), 'recover');
  assert.equal(player.pinned, false);
  assert.ok(pouncer.damageable.alive);
  assert.ok(Math.hypot(pouncer.position.x - player.position.x, pouncer.position.z - player.position.z) > 1);
});

test('a lone player frees themselves after the escape time and the Pouncer lets go', () => {
  const { world, pouncer, player } = pinned();
  const started = world.ctx.time;
  world.until(() => !player.pinned, 6);
  const held = world.ctx.time - started;
  assert.ok(Math.abs(held - S.escapeSeconds) <= 3 * STEP, 'held for ' + held);
  assert.equal(phase(pouncer), 'recover');
  assert.ok(player.damageable.alive && !player.downed);
});

test('after the escape the player is safe from a new pin for a moment, then the Pouncer waits its cooldown', () => {
  const { world, pouncer, player } = pinned();
  world.until(() => !player.pinned, 6);
  assert.equal(player.pinBy(pouncer, world.ctx.time, 4), false, 'grace');
  world.run(S.recoverSeconds + 0.2);
  assert.equal(phase(pouncer), 'stalk');
  world.run(1);
  assert.notEqual(phase(pouncer), 'leap', 'cooldown');
});

test('a player downed under the claws is let go of, and the Pouncer looks for someone else', () => {
  const { world, pouncer, player } = pinned({ players: [{ id: 'p1', x: 0, z: 0 }, { id: 'p2', x: 10, z: 10 }] });
  world.ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({ amount: 100, sourceId: pouncer.id, targetId: 'p1' }));
  assert.equal(player.downed, true);
  assert.equal(player.pinned, false);
  world.run(STEP);
  assert.equal(phase(pouncer), 'recover');
  assert.equal(pouncer.victim, null);
  world.run(S.recoverSeconds + 0.3);
  assert.equal(pouncer.chaseTarget?.id, 'p2');
});

test('claws that down the lone player end the run (no soft lock): the game is over', () => {
  const world = pouncerWorld();
  world.player.damageable.health = 4;
  world.spawn(10, 0);
  world.until(() => world.session.state === 'game-over', 8);
  assert.equal(world.session.state, 'game-over');
  assert.equal(world.player.downed, true);
  assert.equal(world.player.pinned, false);
});

test('a Pouncer that dies pinning someone leaves them free in the same step it is removed', () => {
  const { world, pouncer, player } = pinned();
  world.hurt(pouncer, 1000);
  world.run(STEP * 2);
  assert.equal(player.pinned, false);
  assert.equal(world.ctx.enemies.includes(pouncer), false);
});

test('a second player is not pinned while the first is held; one Pouncer pins one player', () => {
  const { world, pouncer, player } = pinned({ players: [{ id: 'p1', x: 0, z: 0 }, { id: 'p2', x: 0.4, z: 0.3 }] });
  const other = world.players[1];
  assert.equal(pouncer.victim === player || pouncer.victim === other, true);
  assert.equal(world.players.filter(p => p.pinned).length, 1);
});
