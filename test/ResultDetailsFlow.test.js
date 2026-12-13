import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../web/js/game/createSession.js';
import { Difficulty } from '../web/js/game/Difficulty.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { gradeFor } from '../web/js/game/stats/Grade.js';
import { RunTally } from '../web/js/game/stats/RunTally.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { SnapshotWriter } from '../server/game/SnapshotWriter.js';
import { RemoteController } from '../server/game/RemoteController.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';
import { ResultDetails } from '../web/js/ui/hud/logic/ResultDetails.js';
import { I18n } from '../web/js/i18n/I18n.js';

function arena(t, { continues = null } = {}) {
  const level = {
    name: 'arena', bounds: { w: 200, d: 200 }, colliders: [], props: [], bookmarks: [], markers: [],
    spawns: { players: [{ x: 0, z: 0 }], zombies: [{ x: 0, z: -6, r: 0 }] },
  };
  const session = createSession(level, {
    players: [{ id: 'p1', name: 'Ann', controller: new RemoteController({ x: 0, z: 0 }) }, { id: 'p2', name: 'Bo', controller: new RemoteController({ x: 1, z: 0 }) }],
    difficulty: new Difficulty({ count: 0.5, speed: 0.001 }), rng: () => 0,
  });
  t.after(() => session.dispose());
  if (continues) session.continueStats(continues);
  session.start();
  for (let i = 0; i < 90 && session.context.enemies.length === 0; i++) session.update(1 / 30);
  return session;
}
const wait = (session, seconds) => { for (let i = 0; i < Math.round(seconds * 30); i++) session.update(1 / 30); };
/** `sourceId` hurts `targetId` the way a bullet, grenade or fire does: through the session, which halves it between teammates. */
const hurt = (session, sourceId, targetId, amount) =>
  session.context.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({ amount, sourceId, targetId, kind: 'bullet', friendlyFire: true }));
const endRun = session => {
  for (const player of session.context.players) player.damageable.takeDamage(new DamageInfo({ amount: 999, sourceId: 'z', targetId: player.id }));
  session.update(1 / 30);
  assert.equal(session.state, 'game-over');
};

test('a real session counts incidents, not damage events, and the count rides along the results without touching the grade', t => {
  const session = arena(t);
  hurt(session, 'p1', 'p2', 10);
  wait(session, 0.2);
  hurt(session, 'p1', 'p2', 10); // same incident
  wait(session, 1.5);
  hurt(session, 'p1', 'p2', 10); // a new one
  endRun(session);
  const rows = session.results;
  assert.equal(rows.find(r => r.id === 'p1').friendlyIncidents, 2);
  assert.equal(rows.find(r => r.id === 'p2').friendlyIncidents, 0);
  assert.equal(rows.find(r => r.id === 'p1').friendlyDamage, 15, 'three hits of 10, halved between teammates');
  for (const { friendlyIncidents, score, grade, ...plain } of rows) {
    const again = gradeFor(plain, rows.map(({ friendlyIncidents: _skip, score: _s, grade: _g, ...rest }) => rest), { won: false });
    assert.deepEqual([score, grade], [again.score, again.grade], 'the incident count is not an input of the grade');
  }
});

test('the server sends the display numbers, the client keeps them, and the table reads them', t => {
  const session = arena(t);
  hurt(session, 'p1', 'p2', 25);
  session.context.events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'p2', weaponId: 'pistol', ammo: 1, reserve: 1, hit: null });
  endRun(session);
  const message = parseServerMessage(JSON.stringify(new SnapshotWriter().forViewer(new SnapshotWriter().frame(session, { tick: 2, time: 0 }), 0)));
  const p1 = message.stats.find(entry => entry.id === 'p1');
  assert.deepEqual([p1.friendlyDamage, p1.friendlyIncidents, p1.shots, p1.hits, p1.rescued], [12.5, 1, 0, 0, 0]);

  const status = new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, {});
  status._copyResults({ canRestart: true, latest: message, nameOf: id => id === 'p1' ? 'ANN' : 'BO', heroOf: () => null }, 'p1');
  assert.equal(status.results.length, 2);
  const model = ResultDetails.build(status.results, new I18n());
  const cell = (key, index) => model.rows.find(r => r.key === key).cells[index].text;
  assert.deepEqual([cell('friendlyDamage', 0), cell('friendlyHits', 0), cell('hitsShots', 1), cell('accuracy', 1)], ['12.5', '1', '0/1', '0%']);
  assert.deepEqual(model.head.map(h => h.title), ['ANN（你）', 'BO']);
});

test('an older server (no display numbers on the wire) gives unknown, not zero, and no table when nothing else is there', () => {
  const old = { t: 'snapshot', stats: [{ id: 'p1', kills: 3, revives: 0, downs: 0, weapon: null, grade: 'B', score: 66 }, { id: 'p2', kills: 1, revives: 0, downs: 1, weapon: null }] };
  const status = new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, {});
  status._copyResults({ canRestart: true, latest: old, nameOf: id => id, heroOf: () => null }, 'p1');
  assert.deepEqual(status.results.map(r => [r.shots, r.hits, r.friendlyDamage, r.rescued, r.friendlyIncidents]), [[null, null, null, null, null], [null, null, null, null, null]]);
  const model = ResultDetails.build(status.results, new I18n());
  assert.deepEqual(model.rows.find(r => r.key === 'score').cells.map(c => c.text), ['66', '\u2014']);
  assert.deepEqual(model.rows.find(r => r.key === 'friendlyHits').cells.map(c => c.text), ['\u2014', '\u2014']);
  const bare = new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, {});
  bare._copyResults({ canRestart: true, latest: { stats: [{ id: 'p1', kills: 3, revives: 0, downs: 0, weapon: null }] }, nameOf: id => id, heroOf: () => null }, 'p1');
  assert.equal(ResultDetails.build(bare.results, new I18n()), null);
});

test('hostile numbers on the wire never reach the screen', () => {
  const status = new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, {});
  const hostile = { id: 'p1', kills: 1, revives: 0, downs: 0, weapon: null, shots: -4, hits: 'x', friendlyDamage: Infinity, rescued: 2.5, friendlyIncidents: {}, friendlyHits: -1 };
  status._copyResults({ canRestart: true, latest: { stats: [hostile] }, nameOf: id => id, heroOf: () => null }, 'p1');
  assert.deepEqual(status.results.map(r => [r.shots, r.hits, r.friendlyDamage, r.rescued, r.friendlyIncidents, r.friendlyHits]), [[null, null, null, null, null, null]]);
});

test('single player: the local PlayerStatus rows carry the numbers straight through', t => {
  const session = arena(t);
  hurt(session, 'p1', 'p2', 10);
  endRun(session);
  const status = new PlayerStatus();
  status._readResults(session, session.context, session.playerById('p1'));
  const mine = status.results.find(r => r.you);
  assert.equal(mine.friendlyIncidents, 1);
  assert.ok(Number.isFinite(mine.shots) && Number.isFinite(mine.friendlyDamage));
  assert.ok(ResultDetails.build(status.results, new I18n()));
});

test('across levels: the next floor goes on from the hand-off (online) and from the JSON hop (solo)', t => {
  const first = arena(t);
  hurt(first, 'p1', 'p2', 10);
  wait(first, 2);
  hurt(first, 'p1', 'p2', 10);
  const handOff = first.carryStats();
  assert.equal(handOff.of('p1').friendlyIncidents, 2);

  const online = arena(t, { continues: handOff });
  hurt(online, 'p1', 'p2', 10);
  assert.equal(online.results.find(r => r.id === 'p1').friendlyIncidents, 3);
  assert.equal(online.results.find(r => r.id === 'p1').friendlyDamage, 15, 'damage keeps counting too, from the same hand-off');

  const solo = arena(t, { continues: RunTally.fromJSON(JSON.parse(JSON.stringify(handOff))) });
  assert.equal(solo.results.find(r => r.id === 'p1').friendlyIncidents, 2);
  hurt(solo, 'p1', 'p2', 10);
  assert.equal(solo.results.find(r => r.id === 'p1').friendlyIncidents, 3);
  assert.equal(solo.carryStats().of('p1').friendlyIncidents, 3, 'and goes on to the floor after');
});

test('a run whose earlier floors were not counted says no data instead of a count for the last floor only', t => {
  const old = RunTally.fromJSON({ kills: 9, players: [{ id: 'p1', kills: 5, revives: 0, downs: 0, uses: [] }] });
  const session = arena(t, { continues: old });
  hurt(session, 'p1', 'p2', 10);
  const rows = session.results;
  assert.equal(rows.find(r => r.id === 'p1').friendlyIncidents, null);
  assert.equal(rows.find(r => r.id === 'p2').friendlyIncidents, 0, 'a player who had no record starts from zero');
  endRun(session);
  const cell = ResultDetails.build(session.results.map(r => ({ ...r, name: r.id })), new I18n()).rows.find(r => r.key === 'friendlyHits').cells[0];
  assert.deepEqual([cell.text, cell.unknown], ['\u2014', true]);
});
