import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession } from '../web/js/game/createSession.js';
import { BlindSight, CameraSight, HordeSight } from '../web/js/game/horde/HordeSight.js';

// Resting and waking (HordeLod) in a level with a `sight` block: a zombie never vanishes or appears
// where a player looks; one that would be seen waits just inside wake range until nobody is looking.
const ch1 = JSON.parse(readFileSync(new URL('../web/levels/ch1.json', import.meta.url), 'utf8'));

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Chapter 1 with one player at (0, -40) looking down the road; the director's own spawns are silenced. */
function road(level = ch1) {
  const controller = { x: 0, y: 0, z: -40, yaw: 0, pitch: 0 };
  const session = createSession(level, { players: [{ id: 'p1', controller }], rng: seeded(5) });
  session.start();
  session.director.nextSpawn = () => false;
  session.update(1 / 30);
  return { session, ctx: session.context, controller, standing: session.context.players };
}

function run(session, seconds) {
  for (let tick = 0; tick < Math.round(seconds * 30); tick++) session.update(1 / 30);
}

const awake = ctx => ctx.enemies.filter(enemy => enemy.active && enemy.damageable.alive);

/** Always sees everything: a stand-in to show resting asks the sight. */
class AllSeeing extends HordeSight {
  watchers(players, standing, into) { into.length = 0; for (const player of standing) into.push(player); return into; }
  unseenBy() { return false; }
}

test('chapter 1 rests and wakes with the camera sight; a level without a sight block asks nobody', () => {
  const { session } = road();
  assert.ok(session.lod.sight instanceof CameraSight);
  assert.equal(session.lod.stop, ch1.horde.rest.wakeDistance - 1);
  session.dispose();
  const { sight, woods, ...plain } = ch1.horde; // eslint-disable-line no-unused-vars
  const old = road({ ...ch1, horde: plain });
  assert.ok(old.session.lod.sight instanceof BlindSight);
  assert.equal(old.session.lod.stop, 0.5, 'drifts right up to the players, as before');
  old.session.dispose();
});

test('a resting zombie the player looks at drifts in, waits just inside wake range, and wakes once they look away', () => {
  const { session, ctx, controller, standing } = road();
  const lod = session.lod;
  controller.z = -58; // past the wrecked truck, a clear view down the road
  lod.dormant.add('walker', 0, -92, 100, 3.8, standing); // 34 m straight ahead, inside the fog
  run(session, 0.5);
  assert.equal(lod.sight.unseen(standing, 0, -91), false, 'the player can see where it is');
  run(session, 20);
  assert.equal(lod.dormant.size, 1, 'never wakes in front of the player');
  assert.equal(awake(ctx).length, 0);
  const record = lod.dormant.at(0);
  const distance = Math.hypot(record.x - controller.x, record.z - controller.z);
  assert.ok(distance < ch1.horde.rest.wakeDistance && distance > ch1.horde.rest.wakeDistance - 1.5,
    'held a metre inside wake range: ' + distance);
  controller.yaw = Math.PI; // turns round
  run(session, 0.5);
  assert.equal(lod.dormant.size, 0);
  assert.equal(awake(ctx).length, 1, 'woken behind their back');
  assert.equal(lod.stats.woken, 1);
  session.dispose();
});

test('without a sight block the same zombie wakes in plain view, as it always did', () => {
  const { sight, woods, ...plain } = ch1.horde; // eslint-disable-line no-unused-vars
  const { session, ctx, standing } = road({ ...ch1, horde: { ...plain, fogDistance: 28, rest: { ...plain.rest, sleepDistance: 30 } } });
  session.lod.dormant.add('walker', 0, -60, 100, 3.8, standing);
  run(session, 0.5);
  assert.equal(session.lod.dormant.size, 0);
  assert.equal(awake(ctx).length, 1);
  session.dispose();
});

test('a zombie only goes to rest where no player sees it go', () => {
  const { session, ctx } = road();
  const lod = session.lod;
  const enemy = session.factory.create('walker', { x: 0, z: 10 }); // 50 m behind, past the fog
  ctx.enemies.push(enemy);
  lod.sight = new AllSeeing();
  run(session, 1);
  assert.equal(lod.stats.rested, 0, 'somebody is looking');
  assert.ok(ctx.enemies.includes(enemy));
  lod.sight = new CameraSight(lod.settings).bind(ctx);
  run(session, 1);
  assert.equal(lod.stats.rested, 1, 'past the fog nobody sees it go');
  assert.ok(!ctx.enemies.includes(enemy));
  session.dispose();
});
