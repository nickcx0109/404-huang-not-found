import test from 'node:test';
import assert from 'node:assert/strict';
import { SessionRoomGame } from '../server/game/SessionRoomGame.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { FuelProgress } from '../web/js/game/fuel/FuelProgress.js';

// Online: the final boss on the shipped chapter 3 roof, run by the real room game and level file.
function setup(t, level = 'ch3_roof') {
  const sent = new Map([['p1', []], ['p2', []]]);
  const room = {
    level, players: [{ id: 'p1', name: 'A' }, { id: 'p2', name: 'B' }],
    broadcast() {}, announce() {}, sendTo: (id, message) => sent.get(id).push(message),
  };
  let seed = 11;
  const game = new SessionRoomGame({ now: () => 0, sessionOptions: { rng: () => (seed = (seed * 16807) % 2147483647) / 2147483647 } });
  game.start(room);
  t.after(() => game.end(room));
  const sturdy = () => { for (const player of game.session.context.players) player.damageable.takeDamage = () => 0; };
  sturdy();
  const step = (count = 1) => { for (let i = 0; i < count; i++) game.step(room, 0); };
  const go = (id, x, z) => { Object.assign(game.controllers.get(id), { x, z }); step(); };
  const last = id => sent.get(id).at(-1);
  const bossRecord = id => last(id).enemies.find(enemy => enemy.type === 'boss');
  return { room, game, step, go, last, bossRecord, sturdy };
}

test('online roof: the boss bar, the boss record and its warnings reach every browser, and Huang comes out', t => {
  const { room, game, step, go, last, bossRecord } = setup(t);
  step(3);
  assert.equal(last('p1').gauge, null, 'no bar before the boss is up');
  assert.equal(last('p1').line, 'status.boss.approach');
  for (const id of ['p1', 'p2']) assert.equal(last(id).focus, 'pad_deck');
  go('p1', 2, -11.6);
  step(2);
  for (const id of ['p1', 'p2']) {
    assert.deepEqual(last(id).gauge, { label: 'boss.name', value: 76800, max: 76800, phase: 1 }, 'two players: 76800');
    assert.equal(bossRecord(id).type, 'boss');
  }
  assert.equal(last('p1').line, 'status.boss.fight');
  for (const id of ['p1', 'p2']) assert.equal(last(id).focus, null, 'nothing to walk to during the fight');
  // Its entrance: for the first 2 seconds no warning reaches any browser and nobody is hurt.
  const hurt = [];
  const bossId = bossRecord('p1').id;
  game.session.context.events.on(EVENTS.DAMAGE_REQUESTED, info => { if (info.sourceId === bossId) hurt.push(info); });
  for (let i = 0; i < 30 * 2 - 3; i++) {
    step();
    assert.equal(bossRecord('p1').cast, undefined);
  }
  assert.equal(hurt.length, 0);
  const casts = new Set();
  let summonCast = null;
  for (let i = 0; i < 30 * 20; i++) {
    step();
    const cast = bossRecord('p1')?.cast;
    if (cast) casts.add(cast.kind);
    if (cast?.kind === 'summon' && !summonCast) summonCast = last('p1');
  }
  assert.ok(casts.has('charge') && casts.has('slam') && casts.has('summon'),
    'charge, slam and summon warnings were sent: ' + [...casts]);
  assert.ok(parseServerMessage(JSON.stringify(last('p1'))), 'the browser accepts the snapshot');
  assert.ok(parseServerMessage(JSON.stringify(summonCast)), 'and one with the summon warning');
  const roar = summonCast.enemies.find(enemy => enemy.type === 'boss').cast;
  assert.equal(roar.radius, 8);
  assert.deepEqual([roar.toX, roar.toZ], [roar.x, roar.z], 'a ring round the boss');
  const small = game.session.context.enemies.filter(enemy => enemy.type === 'walker' || enemy.type === 'runner');
  assert.ok(small.length > 0, 'the summoned zombies are in the field');
  assert.ok(last('p1').enemies.some(enemy => enemy.type === 'runner' || enemy.type === 'walker'), 'and in the snapshot');

  const boss = game.session.context.enemies.find(enemy => enemy.type === 'boss');
  game.session.context.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({ amount: 99999, sourceId: 'p1', targetId: boss.id }));
  step(3);
  assert.equal(game.session.state, 'playing');
  assert.equal(last('p2').state, 'playing');
  assert.equal(last('p2').gauge, null);
  assert.equal(last('p2').line, 'status.rescue.escort');
  assert.equal(last('p2').focus, 'huang_launch');
  assert.equal(last('p2').huang.state, 'rising');
  assert.equal(last('p2').finale, true, 'the roof still ends the story');
});

test('online: the team climbs to the roof with the fuel run carried, and the boss fight ignores it', t => {
  const { room, game, step, go, bossRecord, sturdy } = setup(t, 'ch3_2f');
  assert.equal(game.changeLevel(room, { target: 'ch3_roof', from: 'ch3_2f' }), true);
  assert.equal(room.level, 'ch3_roof');
  assert.ok(FuelProgress.fromJSON(game.objectiveCarry), 'the fuel run of the floors below came along');
  sturdy();
  assert.equal(game.session.objective.constructor.name, 'RescueObjective');
  assert.equal(game.session.objective.carryState(), null);
  go('p1', 2, -11.6);
  step(2);
  assert.equal(bossRecord('p1').type, 'boss');
  // Back down the stairs, the fuel run is still there: the roof passed it on untouched.
  const carried = game.objectiveCarry;
  assert.equal(game.changeLevel(room, { target: 'ch3_2f', from: 'ch3_roof' }), true);
  assert.deepEqual(game.objectiveCarry, carried);
});
