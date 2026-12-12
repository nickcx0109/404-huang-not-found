import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession } from '../web/js/game/createSession.js';
import { Difficulty } from '../web/js/game/Difficulty.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { Pouncer } from '../web/js/enemies/Pouncer.js';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';
import { SnapshotWriter } from '../server/game/SnapshotWriter.js';
import { parseServerMessage } from '../web/js/net/protocol.js';

const STEP = 1 / 30;
/** A small seeded generator, so the stream always spawns the Pouncer at the same places. */
const seeded = seed => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
/** Chapter 2 with a stream of nothing but Pouncers, so the shared session (the one the server runs) meets one. */
const pouncerStream = { ...ch2, stream: { ...ch2.stream, maxAlive: 1, perExtraPlayer: 0, types: { pouncer: 1 } } };

function session(t, ids = ['p1'], seed = 3) {
  const spots = ch2.spawns.players;
  const players = ids.map((id, index) => ({ id, name: id, controller: { x: spots[index % spots.length].x, y: 0, z: spots[index % spots.length].z, yaw: 0, pitch: 0 } }));
  const game = createSession(pouncerStream, { players, difficulty: new Difficulty({ count: 10 }), rng: seeded(seed) });
  t.after(() => game.dispose());
  game.start();
  return game;
}

function run(game, until, seconds = 90) {
  for (let elapsed = 0; elapsed < seconds; elapsed += STEP) {
    if (until()) return true;
    game.update(STEP);
  }
  return until();
}

test('in the shared session a Pouncer stalks a standing player, pins them, and shooting still works, rooted', t => {
  const game = session(t);
  const player = game.playerById('p1');
  assert.ok(run(game, () => player.pinned), 'a Pouncer pinned the player');
  const pouncer = game.context.enemies.find(enemy => enemy instanceof Pouncer);
  assert.ok(pouncer, 'the stream spawned a Pouncer');
  assert.equal(game.isRooted('p1'), true);
  const shots = [];
  game.context.events.on(EVENTS.WEAPON_FIRED, shot => shots.push(shot));
  game.context.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: 'p1' });
  assert.equal(shots.length, 1, 'a pinned player can fire');
  assert.equal(game.isRooted('p1'), true, 'but still cannot walk');
  const status = new PlayerStatus().read(game, 'p1');
  assert.equal(status.pinned, true);
  assert.ok(player.damageable.health < 100 || run(game, () => player.damageable.health < 100, 2), 'the claws hurt');
});

test('a lone player gets free by themselves and can shoot again, no soft lock', t => {
  const game = session(t);
  const player = game.playerById('p1');
  assert.ok(run(game, () => player.pinned));
  assert.ok(run(game, () => !player.pinned, 6), 'free within 6 s');
  assert.equal(player.downed, false);
  assert.equal(game.isRooted('p1'), false);
  const shots = [];
  game.context.events.on(EVENTS.WEAPON_FIRED, shot => shots.push(shot));
  game.context.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: 'p1' });
  assert.equal(shots.length, 1, 'the pistol fires again');
});

test('a teammate who kills the Pouncer frees the pinned player at once, and the kill counts', t => {
  const game = session(t, ['p1', 'p2']);
  const victim = game.playerById('p1');
  const mate = game.playerById('p2');
  mate.controller.x = victim.controller.x + 30;
  mate.controller.z = victim.controller.z + 30;
  assert.ok(run(game, () => victim.pinned || mate.pinned));
  const held = victim.pinned ? victim : mate;
  const rescuer = held === victim ? mate : victim;
  const pouncer = game.context.enemies.find(enemy => enemy instanceof Pouncer);
  game.context.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({
    amount: 1000, sourceId: rescuer.id, targetId: pouncer.id, hitPart: 'head', kind: 'bullet', weaponId: 'pistol',
  }));
  game.update(STEP);
  assert.equal(held.pinned, false);
  assert.equal(game.kills, 1);
});

test('a downed player is let go of, and the snapshot the server would send is valid at every step of an attack', t => {
  const game = session(t);
  const player = game.playerById('p1');
  const writer = new SnapshotWriter();
  const poses = new Set();
  let pinnedSeen = false;
  for (let step = 0; step < 90 / STEP && !player.downed; step++) {
    game.update(STEP);
    const message = parseServerMessage(JSON.stringify(writer.forViewer(writer.frame(game, { tick: step, time: step * 33 }), 0)));
    assert.ok(message, 'the client accepts every snapshot');
    for (const enemy of message.enemies) if (enemy.pose) poses.add(enemy.pose);
    if (message.players[0].pinned) pinnedSeen = true;
    // The player never gets free of a pin before the escape time except by being downed: let the claws run.
    if (player.pinned) player.damageable.health = Math.min(player.damageable.health, 6);
  }
  assert.ok(poses.has('crouch') && poses.has('leap') && poses.has('pin'), 'poses seen: ' + [...poses]);
  assert.equal(pinnedSeen, true);
  assert.equal(player.downed, true);
  assert.equal(player.pinned, false, 'downed: the Pouncer let go');
});

test('wherever the stream puts it, a Pouncer works its way to a player standing still and pins them', t => {
  for (let seed = 1; seed <= 12; seed++) {
    const game = session(t, ['p1'], seed);
    assert.ok(run(game, () => game.playerById('p1').pinned, 60), 'seed ' + seed + ' pinned');
    game.dispose();
  }
});
