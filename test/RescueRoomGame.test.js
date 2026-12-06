import test from 'node:test';
import assert from 'node:assert/strict';
import { SessionRoomGame } from '../server/game/SessionRoomGame.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { EVENTS } from '../web/js/game/events.js';
import { HuangMirror } from '../web/js/net/HuangMirror.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';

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
  const pressE = id => game.session.context.events.emit(EVENTS.PICKUP_REQUESTED, { ownerId: id });
  const me = id => last(id).players.find(player => player.id === id);
  return { room, game, step, go, last, bossRecord, sturdy, pressE, me };
}

test('online roof ending: Huang comes out, walks to the rocket, and E ends the room on its victory', t => {
  const { room, game, step, go, last, pressE, me } = setup(t);
  step(3);
  assert.equal(last('p1').huang.state, 'hidden');
  go('p1', 2, -11.6);
  step(2);
  const boss = game.session.context.enemies.find(enemy => enemy.type === 'boss');
  game.session.context.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({ amount: 99999, sourceId: 'p1', targetId: boss.id }));
  step(2);
  for (const id of ['p1', 'p2']) {
    assert.equal(last(id).line, 'status.rescue.escort');
    assert.equal(last(id).focus, 'huang_launch');
    assert.equal(last(id).huang.state, 'rising');
    assert.ok(Math.abs(last(id).huang.x - boss.position.x) < 0.05);
    assert.ok(Math.abs(last(id).huang.z - boss.position.z) < 0.05);
  }
  assert.equal(game.session.state, 'playing');

  go('p2', 2, -12);
  assert.equal(me('p2').offer.note, 'prompt.launch.waitHuang');
  pressE('p2');
  step(2);
  assert.equal(game.session.state, 'playing');

  for (let i = 0; i < 30 * 30 && last('p1').huang.state !== 'waiting'; i++) step();
  const huang = last('p1').huang;
  assert.equal(huang.state, 'waiting');
  assert.ok(Math.abs(huang.x - 2) < 0.01 && Math.abs(huang.z + 14.4) < 0.01);
  assert.equal(huang.yaw, 0);
  assert.equal(last('p1').line, 'status.rescue.launch');
  for (const id of ['p1', 'p2']) assert.equal(last(id).focus, 'launch_pad');
  assert.equal(me('p2').offer.verb, 'prompt.launch.go');
  assert.equal(new HuangMirror().apply(last('p2').huang), true);
  assert.ok(parseServerMessage(JSON.stringify(last('p1'))), 'the browser accepts the snapshot');

  pressE('p2');
  step(3);
  assert.equal(game.session.state, 'victory');
  assert.equal(last('p1').state, 'victory');
  assert.equal(last('p1').finale, true);
  // The roof ends the last chapter: there is nowhere to lead on to, so the room stays on its victory.
  assert.equal(game.advanceTried, true);
  assert.equal(game.nextChapter(room), false);
  step(5);
  assert.equal(game.session.state, 'victory');
  assert.equal(last('p1').level, 'ch3_roof');
  assert.equal(game.finished, true);
});
