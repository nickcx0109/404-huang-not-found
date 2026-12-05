import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession } from '../web/js/game/createSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { RescueObjective } from '../web/js/game/objectives/RescueObjective.js';
import { HuangRoute } from '../web/js/game/rescue/HuangRoute.js';
import { PLAYER_BODY } from '../web/js/player/PlayerBody.js';

// The roof's ending on the shipped chapter 3 level (web/levels/ch3_roof.json), single player, real Boss.
const STEP = 1 / 30;
const roof = () => JSON.parse(readFileSync(new URL('../web/levels/ch3_roof.json', import.meta.url), 'utf8'));
const markerOf = (level, id) => level.markers.find(marker => marker.id === id);

const seeded = () => {
  let seed = 7;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};

function run() {
  const level = roof();
  const controller = { ...level.spawns.players[0], yaw: 0 };
  const session = createSession(level, { players: [{ id: 'p1', controller }], rng: seeded() });
  for (const player of session.context.players) player.damageable.takeDamage = () => 0;
  session.start();
  session.update(STEP);
  const pad = markerOf(level, 'launch_pad');
  const go = (x, z) => { Object.assign(controller, { x, z }); session.update(STEP); };
  const kill = boss => session.context.events.emit(EVENTS.DAMAGE_REQUESTED,
    new DamageInfo({ amount: 99999, sourceId: 'p1', targetId: boss.id }));
  return { level, session, pad, go, kill, objective: session.objective };
}

test('the shipped roof ends with Huang: type, marker, and a free spot for him', t => {
  const { level, session, objective } = run();
  t.after(() => session.dispose());
  assert.equal(level.objective.type, 'boss_rescue');
  assert.ok(objective instanceof RescueObjective);
  const spot = markerOf(level, 'huang_launch');
  assert.deepEqual([spot.x, spot.z, spot.yaw], [2, -14.4, 0]);
  assert.equal(session.context.collision.hit(2, -14.4, PLAYER_BODY.radius, 0.1, 1.7), null);
});

test('from wherever the boss may fall, Huang has a route that ends at the marker and is free all the way', t => {
  const { level, session } = run();
  t.after(() => session.dispose());
  const finder = session.context.pathFinder;
  const goal = markerOf(level, 'huang_launch');
  const boss = markerOf(level, 'boss');
  for (const from of [boss, { x: 2, z: -24 }, { x: -10, z: -20 }, { x: 14, z: -15 }, { x: 12, z: -25 }, { x: 0, z: -40 }]) {
    assert.equal(session.context.collision.hit(from.x, from.z, 0.3, 0.1, 1.7), null, 'the boss can stand at the start');
    const route = HuangRoute.plan(finder, { x: from.x, z: from.z }, goal);
    assert.deepEqual(route.at(-1), { x: goal.x, z: goal.z });
    let anchor = from;
    for (const point of route) {
      assert.ok(finder.lineFree(anchor.x, anchor.z, point.x, point.z),
        'free leg from (' + anchor.x + ', ' + anchor.z + ') to (' + point.x + ', ' + point.z + ')');
      anchor = point;
    }
  }
});

/** Steps until Huang waits (at most 30 s), checking every step that he stands in no collision box. */
function walkAround(session, objective) {
  for (let i = 0; i < 30 * 30 && !objective.huang.arrived; i++) {
    session.update(STEP);
    const { x, z } = objective.huang;
    assert.equal(session.context.collision.hit(x, z, 0.3, 0.1, 1.7), null, 'Huang is inside a collider at (' + x + ', ' + z + ')');
  }
  assert.equal(objective.huang.arrived, true, 'Huang got to the rocket within 30 s');
}

test('the full ending: the boss falls, Huang gets up and walks round, E at the pad launches the rocket', t => {
  const { level, session, pad, go, kill, objective } = run();
  t.after(() => session.dispose());
  go(pad.x, pad.z);
  const boss = objective.boss;
  kill(boss);
  session.update(STEP);
  assert.equal(session.state, 'playing');
  assert.equal(objective.huang.state, 'rising');
  assert.ok(Math.hypot(objective.huang.x - 1, objective.huang.z + 1.5) < 0.1);
  walkAround(session, objective);
  const spot = markerOf(level, 'huang_launch');
  assert.ok(Math.hypot(objective.huang.x - spot.x, objective.huang.z - spot.z) < 1e-6);
  assert.equal(objective.statusLine, 'status.rescue.launch');
  const offer = session.pickups.offerFor(session.context.players[0], {}, session.context.time);
  assert.equal(offer.verb, 'prompt.launch.go');
  session.context.events.emit(EVENTS.PICKUP_REQUESTED, { ownerId: 'p1' });
  session.update(STEP);
  assert.equal(session.state, 'victory');
  assert.equal(objective.finale, true);
});

test('Huang also gets to the rocket when the boss falls far behind it', t => {
  const { session, pad, go, kill, objective } = run();
  t.after(() => session.dispose());
  go(pad.x, pad.z);
  const boss = objective.boss;
  boss.position.x = 0;
  boss.position.z = -40;
  kill(boss);
  session.update(STEP);
  assert.equal(objective.huang.state, 'rising');
  walkAround(session, objective);
});
