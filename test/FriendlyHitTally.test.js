import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { FriendlyHitTally } from '../web/js/game/stats/FriendlyHitTally.js';
import { RunTally } from '../web/js/game/stats/RunTally.js';

const PLAYERS = new Set(['p1', 'p2', 'p3']);

function setup(options = {}) {
  const events = new EventBus();
  const clock = { time: 0 };
  const tally = new FriendlyHitTally(events, { isPlayer: id => PLAYERS.has(id), now: () => clock.time, ...options });
  const hurt = (targetId, sourceId, amount = 10, at = clock.time) => {
    clock.time = at;
    events.emit(EVENTS.ENTITY_DAMAGED, { entity: { id: targetId }, info: { sourceId }, amount, health: 50 });
  };
  return { events, clock, tally, hurt };
}

test('a burst of damage from one player to one teammate is a single incident', () => {
  const { tally, hurt } = setup();
  hurt('p2', 'p1', 10, 0);
  hurt('p2', 'p1', 10, 0.2);
  hurt('p2', 'p1', 10, 0.9);
  assert.equal(tally.hitsOf('p1'), 1);
});

test('the window runs from the previous hit, so a burning floor ticking every half second stays one incident', () => {
  const { tally, hurt } = setup();
  for (let tick = 0; tick < 12; tick++) hurt('p2', 'p1', 12.5, tick * 0.5);
  assert.equal(tally.hitsOf('p1'), 1);
});

test('a gap of more than one second, or another teammate, starts a new incident', () => {
  const { tally, hurt } = setup();
  hurt('p2', 'p1', 10, 0);
  hurt('p2', 'p1', 10, 1.0); // exactly one second: still the same incident
  assert.equal(tally.hitsOf('p1'), 1);
  hurt('p2', 'p1', 10, 2.01);
  assert.equal(tally.hitsOf('p1'), 2);
  hurt('p3', 'p1', 10, 2.02);
  assert.equal(tally.hitsOf('p1'), 3, 'a different teammate is a different incident');
  hurt('p1', 'p2', 10, 2.03);
  assert.equal(tally.hitsOf('p2'), 1, 'and the other direction is counted for the other shooter');
});

test('self damage, zombie damage, damage to a zombie, no source and zero damage are not teammate hits', () => {
  const { tally, hurt } = setup();
  hurt('p1', 'p1', 40, 0);
  hurt('p1', 'z1', 40, 5);
  hurt('z1', 'p1', 40, 10);
  hurt('p2', undefined, 40, 15);
  hurt('p2', 'p1', 0, 20);
  hurt('p2', 'p1', NaN, 25);
  assert.equal(tally.hitsOf('p1'), 0);
  assert.equal(tally.hitsOf('p2'), 0);
});

test('a downed teammate that is hit again counts like any other hit', () => {
  const { tally, hurt } = setup();
  hurt('p2', 'p1', 30, 0); // goes down
  hurt('p2', 'p1', 5, 3);  // a hit while downed (DownedHealth reports damage the same way)
  assert.equal(tally.hitsOf('p1'), 2);
});

test('a player nobody saw shooting a teammate reads 0, not unknown', () => {
  const { tally } = setup();
  assert.equal(tally.hitsOf('p3'), 0);
});

test('annotate adds friendlyIncidents to the rows and never changes the rest of them', () => {
  const { tally, hurt } = setup();
  hurt('p2', 'p1', 10, 0);
  const rows = Object.freeze([Object.freeze({ id: 'p1', kills: 3, score: 80 }), Object.freeze({ id: 'p2', kills: 1, score: 50 })]);
  assert.deepEqual(tally.annotate(rows), [{ id: 'p1', kills: 3, score: 80, friendlyIncidents: 1 }, { id: 'p2', kills: 1, score: 50, friendlyIncidents: 0 }]);
});

test('a count the game keeps itself (friendlyHits) is left alone and wins over the Observer', () => {
  const { tally, hurt } = setup();
  hurt('p2', 'p1', 10, 0);
  const [row] = tally.annotate([{ id: 'p1', friendlyHits: 7 }]);
  assert.deepEqual(row, { id: 'p1', friendlyHits: 7 });
});

test('stamp writes run totals onto the tally for the next level and seed reads them back, so the count spans levels', () => {
  const first = setup();
  first.hurt('p2', 'p1', 10, 0);
  first.hurt('p2', 'p1', 10, 5);
  const tally = first.tally.stamp(new RunTally(4, [
    { id: 'p1', kills: 1, revives: 0, downs: 0, uses: [], shots: 0, hits: 0, friendlyDamage: 0, rescued: 0 },
    { id: 'p2', kills: 0, revives: 0, downs: 0, uses: [], shots: 0, hits: 0, friendlyDamage: 0, rescued: 0 },
  ]));
  assert.deepEqual(tally.players.map(record => record.friendlyIncidents), [2, 0]);
  const carried = RunTally.fromJSON(JSON.parse(JSON.stringify(tally))); // the solo hop reloads the page: sessionStorage JSON
  assert.deepEqual(carried.players.map(record => record.friendlyIncidents), [2, 0]);

  const second = setup();
  second.tally.seed(carried);
  assert.equal(second.tally.hitsOf('p1'), 2);
  second.hurt('p3', 'p1', 10, 0);
  assert.equal(second.tally.hitsOf('p1'), 3);
  assert.equal(second.tally.hitsOf('p3'), 0, 'a player with no earlier record starts at 0');
  const again = second.tally.stamp(new RunTally(0, [{ ...carried.players[0] }]));
  assert.equal(again.players[0].friendlyIncidents, 3, 'and the totals keep growing level after level');
});

test('a player who left still keeps their earlier incidents in the carried tally', () => {
  const { tally } = setup();
  tally.seed(new RunTally(0, [{ id: 'gone', kills: 0, revives: 0, downs: 0, uses: [], shots: 0, hits: 0, friendlyDamage: 0, rescued: 0, friendlyIncidents: 4 }]));
  const next = tally.stamp(new RunTally(0, [{ id: 'gone' }]));
  assert.equal(next.players[0].friendlyIncidents, 4);
});

test('an earlier record that has no count (an old tally) makes that player unknown, not zero, and null survives the JSON hop', () => {
  const { tally, hurt } = setup();
  const old = RunTally.fromJSON({ kills: 5, players: [
    { id: 'p1', kills: 1, revives: 0, downs: 0, uses: [], shots: 0, hits: 0, friendlyDamage: 0, rescued: 0 },
    { id: 'p2', kills: 1, revives: 0, downs: 0, uses: [], shots: 0, hits: 0, friendlyDamage: 0, rescued: 0, friendlyIncidents: -1 },
  ] });
  tally.seed(old);
  hurt('p2', 'p1', 10, 0);
  assert.equal(tally.hitsOf('p1'), null, 'part of the run was not counted');
  assert.equal(tally.hitsOf('p3'), 0);
  const stamped = tally.stamp(new RunTally(0, [{ id: 'p1' }]));
  assert.equal(stamped.players[0].friendlyIncidents, null);
  const reread = RunTally.fromJSON(JSON.parse(JSON.stringify(new RunTally(0, [{ id: 'p1', kills: 0, revives: 0, downs: 0, uses: [], friendlyIncidents: null }]))));
  assert.equal(reread.players[0].friendlyIncidents, null);
  assert.equal('friendlyIncidents' in old.players[0], false, 'a tally without the number stays without it');
  assert.deepEqual(tally.annotate([{ id: 'p1' }]), [{ id: 'p1', friendlyIncidents: null }]);
});

test('dispose stops listening', () => {
  const { tally, hurt } = setup();
  tally.dispose();
  hurt('p2', 'p1', 10, 0);
  assert.equal(tally.hitsOf('p1'), 0);
});
