import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { GameSession } from '../web/js/game/GameSession.js';
import { ExampleWaveDirector } from '../web/js/game/WaveDirector.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { Pistol } from '../web/js/weapons/Pistol.js';
import { EVENTS } from '../web/js/game/events.js';

/** Two players and one walker; the session is in `playing` with the walker out. */
function fixture() {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  const events = new EventBus();
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision), events, rng: () => 0.5,
    level: { spawns: { zombies: [{ x: 5, z: 5, r: 1 }] }, markers: [] } });
  const a = new CombatPlayer('a', { x: 0, z: 0 }, events);
  const b = new CombatPlayer('b', { x: 1, z: 0 }, events);
  a.weapons.add(new Pistol());
  ctx.players.push(a, b);
  const factory = new EnemyFactory(ctx).register('walker', Walker);
  const director = new ExampleWaveDirector({ type: 'walker', initialCount: 1, maxCount: 2 });
  const session = new GameSession(ctx, { factory, director, breakSeconds: 0.1 });
  session.start();
  session.update(0.05);
  return { ctx, a, b, session };
}

test('a counted kill is announced with the killer and the weapon that dealt it', () => {
  const { ctx, session } = fixture();
  const heard = [];
  ctx.events.on(EVENTS.KILL_RECORDED, detail => heard.push(detail));
  const enemy = ctx.enemies[0];
  const info = new DamageInfo({ amount: 999, targetId: enemy.id, sourceId: 'b', weaponId: 'katana' });
  ctx.events.emit(EVENTS.DAMAGE_REQUESTED, info);
  assert.deepEqual(heard, [{ killerId: 'b', weaponId: 'katana', enemyId: enemy.id }]);
  assert.equal(session.kills, 1);
  ctx.events.emit(EVENTS.ENTITY_DIED, { entity: enemy, info });
  assert.equal(heard.length, 1, 'one kill, one event');
  session.dispose();
});

test('a blow with no weapon id still counts, with weaponId null; a death with no player source does not', () => {
  const { ctx, session } = fixture();
  const heard = [];
  ctx.events.on(EVENTS.KILL_RECORDED, detail => heard.push(detail));
  const enemy = ctx.enemies[0];
  enemy.damageable.takeDamage(new DamageInfo({ amount: 999, targetId: enemy.id, sourceId: 'blast-1' }));
  assert.deepEqual(heard, []);
  assert.equal(session.kills, 0);
  session.update(0.05);
  session.update(0.05);
  session.update(0.05);
  const next = ctx.enemies.find(candidate => candidate.damageable.alive);
  assert.ok(next, 'the next zombie came');
  ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({ amount: 999, targetId: next.id, sourceId: 'a' }));
  assert.deepEqual(heard, [{ killerId: 'a', weaponId: null, enemyId: next.id }]);
  session.dispose();
});

test('a player going down is announced once, a hit that leaves them standing is not', () => {
  const { ctx, a, session } = fixture();
  const heard = [];
  ctx.events.on(EVENTS.PLAYER_DOWNED, detail => heard.push(detail));
  a.damageable.takeDamage(new DamageInfo({ amount: 30, targetId: 'a', sourceId: 'z' }));
  assert.deepEqual(heard, []);
  a.damageable.takeDamage(new DamageInfo({ amount: 999, targetId: 'a', sourceId: 'z' }));
  a.damageable.takeDamage(new DamageInfo({ amount: 999, targetId: 'a', sourceId: 'z' }));
  assert.deepEqual(heard, [{ ownerId: 'a' }]);
  session.dispose();
});

test('finishing a revive is announced with who did it and who got up; an abandoned one is not', () => {
  const { ctx, a, b, session } = fixture();
  const heard = [];
  ctx.events.on(EVENTS.PLAYER_REVIVED, detail => heard.push(detail));
  b.damageable.takeDamage(new DamageInfo({ amount: 999, targetId: 'b', sourceId: 'z' }));
  session.revives.hold('a', true);
  session.revives.update(1.5);
  session.revives.hold('a', false);
  assert.deepEqual(heard, []);
  session.revives.hold('a', true);
  session.revives.update(3);
  assert.deepEqual(heard, [{ ownerId: 'a', targetId: 'b' }]);
  assert.equal(b.downed, false);
  session.revives.update(3);
  assert.equal(heard.length, 1, 'a standing player is not revived again');
  assert.equal(a.downed, false);
  session.dispose();
});

test('a session keeps a row per player and the rows add up to the kill total', () => {
  const { ctx, a, b, session } = fixture();
  assert.deepEqual(session.results.map(row => row.id), ['a', 'b']);
  ctx.events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'a', weaponId: 'pistol', ammo: 1, reserve: 1, hit: null });
  ctx.events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'z-9', weaponId: 'claw', ammo: null, reserve: null, hit: null });
  const enemy = ctx.enemies[0];
  ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({ amount: 999, targetId: enemy.id, sourceId: 'b', weaponId: 'bat' }));
  b.damageable.takeDamage(new DamageInfo({ amount: 999, targetId: 'b', sourceId: 'z' }));
  session.revives.hold('a', true);
  session.revives.update(3);
  assert.deepEqual(session.results, [
    { id: 'a', kills: 0, revives: 1, downs: 0, weapon: 'pistol', shots: 1, hits: 0, friendlyDamage: 0, rescued: 0, friendlyIncidents: 0 },
    { id: 'b', kills: 1, revives: 0, downs: 1, weapon: null, shots: 0, hits: 0, friendlyDamage: 0, rescued: 1, friendlyIncidents: 0 },
  ]);
  assert.equal(session.results.reduce((sum, row) => sum + row.kills, 0), session.kills);
  assert.equal(a.downed, false);
  session.dispose();
  assert.equal(session.stats.players.size, 0, 'dispose lets go of the bus');
});

test('results gain a grade and score only once the run is won or lost (G124)', () => {
  const won = fixture();
  assert.equal(won.session.results.every(row => !('grade' in row) && !('score' in row)), true, 'playing');
  won.ctx.events.emit(EVENTS.KILL_RECORDED, { killerId: 'a', weaponId: 'pistol', enemyId: 'z' });
  assert.equal(won.session.win(), true);
  assert.equal(won.session.state, 'victory');
  const [a, b] = won.session.results;
  assert.equal(a.kills, 1);
  assert.match(a.grade, /^[SABCD]$/);
  assert.ok(a.score > b.score, 'the killer scores above the idle player; both get the outcome points');
  assert.equal(won.session.results.every(row => Number.isFinite(row.score)), true);
  won.session.dispose();
  const lost = fixture();
  assert.equal(lost.session.lose(), true);
  assert.equal(lost.session.state, 'game-over');
  assert.equal(lost.session.results.every(row => /^[SABCD]$/.test(row.grade)), true);
  lost.session.dispose();
});
