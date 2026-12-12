import test from 'node:test';
import assert from 'node:assert/strict';
import { Aabb, CollisionWorld } from '../web/js/CollisionWorld.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { GameSession } from '../web/js/game/GameSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { Revolver } from '../web/js/weapons/Revolver.js';
import { Shotgun } from '../web/js/weapons/Shotgun.js';
import { Sniper } from '../web/js/weapons/Sniper.js';
import { Bat } from '../web/js/weapons/Bat.js';
import { Chainsaw } from '../web/js/weapons/Chainsaw.js';
import { Bandage } from '../web/js/weapons/Bandage.js';
import { BotSquad } from '../web/js/bots/BotSquad.js';
import { LocalSeatLink } from '../web/js/bots/LocalSeatLink.js';
import { RemoteController } from '../web/js/seat/RemoteController.js';
import { ThrownGrenade } from '../web/js/effects/ThrownGrenade.js';
import { SessionRoomGame } from '../server/game/SessionRoomGame.js';

function arena(t, weapon, { x = 0, z = -3 } = {}) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -30, maxX: 30, minZ: -30, maxZ: 30 };
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision), events: new EventBus(), rng: () => 0 });
  const player = new CombatPlayer('shooter', new RemoteController({ x: 0, z: 0 }), ctx.events);
  const mate = new CombatPlayer('mate', new RemoteController({ x, z }), ctx.events);
  ctx.players.push(player, mate);
  player.weapons.add(weapon);
  player.aimInto(ctx.aim);
  const factory = new EnemyFactory(ctx).register('walker', Walker);
  const director = { openEnded: true, start() {}, update() {}, nextSpawn: () => false };
  const session = new GameSession(ctx, { factory, director });
  t.after(() => session.dispose());
  session.start();
  session.update(0);
  const fire = () => ctx.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: player.id });
  const hits = [];
  ctx.events.on(EVENTS.WEAPON_FIRED, detail => hits.push(detail.hit));
  return { ctx, player, mate, fire, hits, session };
}

test('a standing teammate takes body damage and stops a bullet at head height', t => {
  const { player, mate, fire, hits, session } = arena(t, new Revolver());
  const enemy = session.spawnEnemy('walker', { x: 0, z: -5 });
  fire();
  assert.equal(player.damageable.health, 100, 'the shooter is skipped');
  assert.equal(mate.damageable.health, 55);
  assert.equal(enemy.damageable.health, 68);
  assert.deepEqual(hits[0], { targetId: mate.id, hitPart: 'body', distance: 2.65 });
});

test('a wall shields a teammate, and a downed teammate does not block a bullet', t => {
  const { ctx, player, mate, fire, hits, session } = arena(t, new Revolver());
  ctx.collision.add(new Aabb(-1, 0, -2.1, 1, 2, -2));
  fire();
  assert.equal(mate.damageable.health, 100);
  assert.equal(hits[0], null);
  ctx.collision.boxes.length = 0;
  session.resolveDamage(new DamageInfo({ amount: 200, sourceId: player.id, targetId: mate.id }));
  const enemy = session.spawnEnemy('walker', { x: 0, z: -5 });
  ctx.time += 1;
  fire();
  assert.equal(mate.damageable.health, 0);
  assert.equal(hits[1].targetId, enemy.id);
  assert.equal(session.kills, 1);
});

test('each shotgun pellet can hit a teammate, with half damage per pellet', t => {
  const { mate, fire, hits, session } = arena(t, new Shotgun());
  const enemy = session.spawnEnemy('walker', { x: 0, z: -5 });
  fire();
  assert.equal(mate.damageable.health, 32.5);
  assert.equal(enemy.damageable.health, 68);
  assert.equal(hits[0].targetId, mate.id);
});

test('a sniper pierces enemies up to a teammate and stops at the teammate', t => {
  const { mate, fire, hits, session } = arena(t, new Sniper(), { z: -8 });
  const front = session.spawnEnemy('walker', { x: 0, z: -5 });
  const behind = session.spawnEnemy('walker', { x: 0, z: -11 });
  fire();
  assert.deepEqual(hits[0].hits.map(hit => hit.targetId), [front.id, mate.id]);
  assert.equal(front.damageable.health, 0);
  assert.equal(mate.damageable.health, 25);
  assert.equal(behind.damageable.health, 68);
  assert.equal(session.kills, 1);
});

test('a single-target melee attack chooses the closer teammate', t => {
  const { mate, fire, hits, session } = arena(t, new Chainsaw(), { z: -1.5 });
  const enemy = session.spawnEnemy('walker', { x: 0, z: -2.5 });
  fire();
  assert.equal(mate.damageable.health, 90);
  assert.equal(enemy.damageable.health, 68);
  assert.equal(hits[0].targetId, mate.id);
});

test('a charged bat checks the current pose and sweeps living teammates with the same arc and walls', t => {
  const { ctx, player, mate, fire, hits, session } = arena(t, new Bat(), { x: 1, z: -1 });
  const offArc = new CombatPlayer('off-arc', { x: 1, z: 0 }, ctx.events);
  const behindWall = new CombatPlayer('shielded', { x: 0, z: -2 }, ctx.events);
  ctx.players.push(offArc, behindWall);
  ctx.collision.add(new Aabb(-0.15, 0, -1.4, 0.15, 2, -1.2));
  const enemy = session.spawnEnemy('walker', { x: -1, z: -1.5 });
  fire();
  assert.equal(mate.damageable.health, 100);
  ctx.time += 0.7;
  // Other seats can overwrite the aim during the wind-up.
  ctx.aim.direction.z = 1;
  player.update(0, ctx);
  assert.equal(mate.damageable.health, 85);
  assert.equal(offArc.damageable.health, 100);
  assert.equal(behindWall.damageable.health, 100);
  assert.equal(enemy.damageable.health, 38);
  assert.equal(session.kills, 0);
  assert.equal(hits[0].targetId, mate.id);
});

function localBots(t, session, ids) {
  const controllers = new Map(session.context.players.map(player => [player.id, player.controller]));
  const squad = new BotSquad({ session, controllers, botIds: ids, createBrain: () => ({}) });
  t.after(() => squad.dispose());
  const link = new LocalSeatLink({ session, controllers, now: () => session.context.time * 1000 });
  return id => link.action(id, { kind: 'fire', at: link.now() });
}

test('solo AI waits for human and AI teammates to clear the shotgun spread', t => {
  const gun = new Shotgun();
  const { ctx, player, mate, session, hits } = arena(t, gun, { x: 0.45, z: -3 });
  const botMate = new CombatPlayer('bot-mate', { x: 3, z: -3 }, ctx.events);
  ctx.players.push(botMate);
  const fire = localBots(t, session, [player.id, botMate.id]);
  fire(player.id);
  assert.equal(gun.ammo, 6, 'the central ray misses the person, but a pellet could hit them');
  mate.controller.x = 3;
  botMate.controller.x = 0;
  fire(player.id);
  assert.equal(gun.ammo, 6);
  assert.deepEqual(hits, []);
  botMate.controller.x = 3;
  fire(player.id);
  assert.equal(gun.ammo, 5);
  assert.equal(hits.length, 1);
  assert.equal(mate.damageable.health, 100);
  assert.equal(botMate.damageable.health, 100);
});

test('an AI bat stays idle for a blocked swing and cancels if a teammate enters during the wind-up', t => {
  const bat = new Bat();
  const { ctx, player, mate, session, hits } = arena(t, bat, { x: 1, z: -1 });
  const fire = localBots(t, session, [player.id]);
  fire(player.id);
  assert.equal(bat.windupEndsAt, null);
  mate.controller.x = 3;
  fire(player.id);
  assert.equal(bat.windupEndsAt, 0.7);
  mate.controller.x = 1;
  ctx.time += 0.7;
  player.update(0, ctx);
  assert.equal(bat.windupEndsAt, null);
  assert.equal(bat.nextFireAt, 0);
  assert.deepEqual(hits, []);
  assert.equal(mate.damageable.health, 100);
});

test('an AI grenade applies half damage to its human and AI teammates', t => {
  const { ctx, player, mate, session } = arena(t, new Revolver(), { x: 6, z: -1 });
  const ai = new CombatPlayer('bot-mate', { x: 6, z: 1 }, ctx.events);
  ctx.players.push(ai);
  localBots(t, session, [player.id, ai.id]);
  const grenade = new ThrownGrenade({
    ownerId: player.id, position: { x: 6, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, thrownAt: 0,
  }, { fuseSeconds: 0, centreDamage: 40, edgeDamage: 40 });
  grenade.afterMove(ctx);
  assert.equal(mate.damageable.health, 80);
  assert.equal(ai.damageable.health, 80);
  assert.equal(session.kills, 0);
});

test('the same teammate can be bandaged after taking friendly damage', t => {
  const { ctx, player, mate, fire } = arena(t, new Revolver(), { z: -2 });
  fire();
  const bandage = new Bandage();
  player.weapons.add(bandage);
  player.weapons.switchTo(1);
  ctx.events.emit(EVENTS.SECONDARY_REQUESTED, { ownerId: player.id });
  assert.equal(bandage.task?.targetId, mate.id);
  ctx.time += 3;
  player.update(0, ctx);
  assert.equal(mate.damageable.health, 95);
  assert.equal(player.damageable.health, 100);
});

test('server fire actions publish human-to-human and human-to-AI damage and block an AI shot', t => {
  const level = { name: 'friendly-fire-test', bounds: { w: 50, d: 50 },
    spawns: { players: [{ x: 0, z: 0 }, { x: 0, z: -3 }, { x: 0, z: -6, yaw: 180 }],
      zombies: [{ x: 15, z: 15, r: 1 }] }, colliders: [], markers: [], props: [], bookmarks: [] };
  const game = new SessionRoomGame({ loadLevel: () => level, now: () => 1000, startGraceSeconds: 20,
    sessionOptions: { rng: () => 0 } });
  const messages = [];
  const room = { level: level.name, players: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3', bot: true }],
    broadcast: message => messages.push(message), announce() {}, sendTo() {} };
  t.after(() => game.end(room));
  game.start(room);
  game.session.update(0);
  const fire = id => game.action(room, id, { kind: 'fire', at: 1000 });
  const damage = () => messages.filter(message => message.name === EVENTS.ENTITY_DAMAGED).map(({ detail }) => detail);
  fire('p1');
  assert.deepEqual(damage().map(event => [event.sourceId, event.targetId, event.hitPart, event.amount]),
    [['p1', 'p2', 'body', 11]]);
  fire('p3');
  assert.equal(damage().length, 1);
  assert.equal(game.session.playerById('p3').weapons.current.ammo, 12);
  game.controllers.get('p2').x = 4;
  game.session.context.time += 1;
  fire('p1');
  assert.deepEqual(damage().map(event => [event.sourceId, event.targetId]), [['p1', 'p2'], ['p1', 'p3']]);
  assert.equal(game.session.kills, 0);
});
