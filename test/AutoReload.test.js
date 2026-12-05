import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { AutoReload } from '../web/js/weapons/AutoReload.js';
import { Pistol } from '../web/js/weapons/Pistol.js';
import { StarterPistol } from '../web/js/weapons/StarterPistol.js';
import { Bat } from '../web/js/weapons/Bat.js';
import { WeaponHolder } from '../web/js/weapons/WeaponHolder.js';

function setup(weapon) {
  const events = new EventBus();
  const ctx = { events, time: 0 };
  const requests = [];
  events.on(EVENTS.RELOAD_REQUESTED, request => requests.push(request));
  const auto = new AutoReload(events);
  const holder = new WeaponHolder('p', events);
  const gun = holder.add(weapon);
  return { ctx, events, requests, auto, gun };
}

/** Runs the session forward in steps it accepts (at most 0.05 s each). */
function advance(session, seconds) {
  for (let left = seconds; left > 1e-9; left -= 0.05) session.update(Math.min(0.05, left));
}

function emptyMagazine(gun, ctx) {
  while (gun.ammo > 0) {
    ctx.time += 1;
    assert.equal(gun.fire(ctx), true);
  }
}

test('the shot that empties the magazine asks for a reload, earlier shots do not', () => {
  const { ctx, requests, gun } = setup(new Pistol({ fire: () => null }));
  for (let shot = 1; shot < gun.magazine; shot++) {
    ctx.time += 1;
    gun.fire(ctx);
  }
  assert.deepEqual(requests, []);
  ctx.time += 1;
  gun.fire(ctx);
  assert.deepEqual(requests, [{ ownerId: 'p' }]);
});

test('a weapon wired to the request really starts reloading', () => {
  const { ctx, events, gun } = setup(new Pistol({ fire: () => null }));
  events.on(EVENTS.RELOAD_REQUESTED, () => gun.reload(ctx));
  emptyMagazine(gun, ctx);
  assert.equal(gun.reloading, true);
});

test('an empty reserve means no automatic reload', () => {
  const { ctx, requests, gun } = setup(new Pistol({ fire: () => null }));
  gun.reserve = 0;
  emptyMagazine(gun, ctx);
  assert.deepEqual(requests, []);
});

test('an endless reserve still reloads', () => {
  const { ctx, requests, gun } = setup(new StarterPistol({ fire: () => null }));
  emptyMagazine(gun, ctx);
  assert.equal(requests.length, 1);
});

test('melee swings report no ammunition and never reload', () => {
  const { ctx, requests, gun } = setup(new Bat({ fire: () => null }));
  gun.fire(ctx);
  assert.deepEqual(requests, []);
});

test('a shot the client only predicted is ignored', () => {
  const { events, requests } = setup(new Pistol({ fire: () => null }));
  events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'p', weaponId: 'pistol', ammo: 0, reserve: 30, hit: null, predicted: true });
  assert.deepEqual(requests, []);
});

test('dispose stops listening', () => {
  const { ctx, auto, requests, gun } = setup(new Pistol({ fire: () => null }));
  auto.dispose();
  auto.dispose();
  emptyMagazine(gun, ctx);
  assert.deepEqual(requests, []);
});

test('in a session, a starter pistol emptied by firing starts reloading, and not before', async () => {
  const { CollisionWorld } = await import('../web/js/CollisionWorld.js');
  const { PathFinder } = await import('../web/js/PathFinder.js');
  const { GameContext } = await import('../web/js/game/GameContext.js');
  const { GameSession } = await import('../web/js/game/GameSession.js');
  const { ExampleWaveDirector } = await import('../web/js/game/WaveDirector.js');
  const { EnemyFactory } = await import('../web/js/enemies/EnemyFactory.js');
  const { Walker } = await import('../web/js/enemies/Walker.js');
  const { CombatPlayer } = await import('../web/js/player/CombatPlayer.js');
  const collision = new CollisionWorld();
  collision.bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  const events = new EventBus();
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision), events, rng: () => 0.5,
    level: { spawns: { zombies: [{ x: 5, z: 5, r: 1 }] }, markers: [] } });
  const player = new CombatPlayer('player', { x: 0, z: 0 }, events);
  const pistol = player.weapons.add(new StarterPistol({ fire: () => null }));
  ctx.players.push(player);
  const factory = new EnemyFactory(ctx).register('walker', Walker);
  const session = new GameSession(ctx, { factory, director: new ExampleWaveDirector({ type: 'walker', initialCount: 1, maxCount: 2 }) });
  const started = [];
  events.on(EVENTS.WEAPON_RELOAD_STARTED, detail => started.push(detail));
  session.start();
  session.update(0.05);
  for (let shot = 1; shot < pistol.magazine; shot++) {
    advance(session, 1);
    events.emit(EVENTS.FIRE_REQUESTED, { ownerId: 'player' });
  }
  assert.equal(pistol.reloading, false, 'one round is still in');
  advance(session, 1);
  events.emit(EVENTS.FIRE_REQUESTED, { ownerId: 'player' });
  assert.equal(pistol.ammo, 0);
  assert.equal(pistol.reloading, true);
  assert.equal(started.length, 1);
  advance(session, pistol.reloadSeconds + 0.1);
  assert.equal(pistol.ammo, pistol.magazine);
  session.dispose();
  events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'player', weaponId: 'pistol', ammo: 0, reserve: 5, hit: null });
  assert.equal(started.length, 1, 'a disposed session no longer reloads');
});
