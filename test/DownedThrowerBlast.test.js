import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { GameSession } from '../web/js/game/GameSession.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { Walker } from '../web/js/enemies/Walker.js';

const pathFinder = { radius: 0.35, height: 1.8, createRoute: () => ({ points: new Float32Array(8), length: 0 }) };

// A grenade still in the air, or a fire still burning, when its thrower goes down keeps hurting both teams.
test('area damage from a player who has gone down still reaches zombies, as it reaches teammates', () => {
  const events = new EventBus();
  const ctx = new GameContext({ events, pathFinder });
  const thrower = new CombatPlayer('a', { x: 0, z: 0 }, events);
  const mate = new CombatPlayer('b', { x: 1, z: 0 }, events);
  ctx.players.push(thrower, mate);
  const session = new GameSession(ctx, { factory: { dispose() {} }, director: {
    remaining: 1, start() {}, update() {}, nextSpawn() { return false; } } });
  session.start();
  session.update(0);
  const zombie = new Walker({ events, pathFinder });
  zombie.activate('enemy-1', { x: 2, z: 0 }, ctx);
  ctx.enemies.push(zombie);
  thrower.damageable.takeDamage(new DamageInfo({ sourceId: 'test', targetId: 'a', amount: 100 }));
  assert.equal(thrower.downed, true);
  const blast = targetId => new DamageInfo({ amount: 30, sourceId: 'a', targetId, kind: 'explosion', friendlyFire: true });
  assert.equal(session.resolveDamage(blast('b')), 15, 'the teammate takes half damage');
  assert.equal(session.resolveDamage(blast('enemy-1')), 30, 'and so is the zombie');
  assert.equal(session.resolveDamage(new DamageInfo({ amount: 10, sourceId: 'a', targetId: 'enemy-1' })), 0,
    'a downed player\'s own shot still does nothing');
  session.dispose();
});
