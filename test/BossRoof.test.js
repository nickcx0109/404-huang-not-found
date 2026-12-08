import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession } from '../web/js/game/createSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { BossObjective } from '../web/js/game/objectives/BossObjective.js';
import { RescueObjective } from '../web/js/game/objectives/RescueObjective.js';
import { Boss } from '../web/js/enemies/boss/Boss.js';
import { BOSS_RULES } from '../web/js/enemies/boss/BossRules.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { StatusLine } from '../web/js/ui/hud/StatusLine.js';
import { FuelProgress } from '../web/js/game/fuel/FuelProgress.js';

// The final boss on the shipped chapter 3 roof (web/levels/ch3_roof.json), with the real Boss and session.
const STEP = 1 / 30;
const roof = () => JSON.parse(readFileSync(new URL('../web/levels/ch3_roof.json', import.meta.url), 'utf8'));
const markerOf = (level, id) => level.markers.find(marker => marker.id === id);

/** A fixed random sequence, so the small zombies' spots are the same every run. */
const seeded = () => {
  let seed = 7;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};

function run(ids = ['p1'], { sturdy = true } = {}) {
  const level = roof();
  const controllers = new Map(ids.map((id, index) => [id, { ...level.spawns.players[index], yaw: 0 }]));
  const session = createSession(level, { players: ids.map(id => ({ id, controller: controllers.get(id) })), rng: seeded() });
  // Keeps the players standing however long the fight runs.
  if (sturdy) for (const player of session.context.players) player.damageable.takeDamage = () => 0;
  const spawned = [];
  session.context.events.on(EVENTS.ENEMY_SPAWNED, ({ enemy }) => spawned.push(enemy));
  session.start();
  session.update(STEP);
  const steps = seconds => { for (let i = 0; i < Math.round(seconds / STEP); i++) session.update(STEP); };
  const go = (id, x, z) => { Object.assign(controllers.get(id), { x, z }); session.update(STEP); };
  const pad = markerOf(level, 'launch_pad');
  const toPad = (id = ids[0]) => go(id, pad.x, pad.z);
  const shoot = (enemy, amount) => session.context.events.emit(EVENTS.DAMAGE_REQUESTED,
    new DamageInfo({ amount, sourceId: ids[0], targetId: enemy.id }));
  return { level, session, controllers, spawned, steps, go, toPad, shoot, pad, objective: session.objective };
}

test('the shipped roof is a boss fight: nothing comes until a player reaches the launch pad', t => {
  const { session, spawned, steps, objective } = run();
  t.after(() => session.dispose());
  assert.ok(objective instanceof BossObjective);
  assert.ok(objective instanceof RescueObjective);
  assert.equal(objective.ownsSpawning, true);
  assert.equal(objective.finale, true, 'beating the boss finishes the story');
  steps(8);
  assert.equal(spawned.length, 0, 'no ordinary waves on the roof');
  assert.equal(session.context.enemies.length, 0);
  assert.equal(session.state, 'playing');
  assert.equal(objective.statusLine, 'status.boss.approach');
  assert.equal(objective.gauge, null);
});

test('the trigger is a marker over the whole pad: its far edge brings the boss, just off the pad does not', t => {
  const far = run();
  t.after(() => far.session.dispose());
  assert.equal(far.objective.triggerMarker.id, 'pad_deck');
  assert.deepEqual([far.objective.triggerMarker.x, far.objective.triggerMarker.z, far.objective.triggerMarker.r], [2, -18, 6.5]);
  far.go('p1', 2, -24.4);
  assert.equal(far.spawned.length, 1, 'a foot on the north edge of the pad');
  const off = run();
  t.after(() => off.session.dispose());
  off.go('p1', 2, -10.9);
  assert.equal(off.spawned.length, 0, '7.1 m from the middle of the pad');
});

test('before the boss the roof points at the pad: focus and the distance line', t => {
  const { session, objective } = run();
  t.after(() => session.dispose());
  assert.equal(objective.focus, 'pad_deck');
  const line = StatusLine.describe({ state: 'playing', statusLine: objective.statusLine, target: objective.hintTarget(session.context.level),
    x: -12.5, z: -41.2, yaw: 0 }, new I18n({ locale: 'zh-TW' }));
  assert.ok(line.startsWith('前往火箭發射台和老黃會合：'), line);
});

test('a player on the launch pad brings up one real Boss at the boss marker, sized for the team', t => {
  for (const [ids, health] of [[['p1'], 6600], [['p1', 'p2'], 13200], [['p1', 'p2', 'p3'], 26400]]) {
    const { level, session, spawned, toPad, objective } = run(ids);
    t.after(() => session.dispose());
    toPad();
    assert.equal(spawned.length, 1);
    const boss = spawned[0];
    assert.equal(boss.type, 'boss');
    assert.ok(boss instanceof Boss);
    const marker = markerOf(level, 'boss');
    assert.deepEqual([boss.position.x, boss.position.z], [marker.x, marker.z]);
    assert.equal(boss.maxHealth, health);
    assert.equal(boss.damageable.health, health);
    assert.deepEqual(objective.gauge, { label: 'boss.name', value: health, max: health, phase: 1 });
    assert.equal(objective.statusLine, 'status.boss.fight');
    toPad();
    assert.equal(spawned.length, 1, 'only ever one boss');
  }
});

test('the boss finds its way to the players on the roof and uses its moves there', t => {
  const { session, spawned, steps, go, toPad, pad } = run();
  t.after(() => session.dispose());
  const kinds = new Set();
  const blows = [];
  session.context.events.on(EVENTS.DAMAGE_REQUESTED, info => { if (info.sourceId === spawned[0]?.id) blows.push(info); });
  toPad();
  const boss = spawned[0];
  const startGap = Math.hypot(boss.position.x - pad.x, boss.position.z - pad.z);
  const climbedAt = { ...boss.position };
  // Its entrance: it has just climbed up, so for the first 2 seconds no warning, no step and no blow.
  for (let i = 0; i < 60; i++) {
    session.update(STEP);
    assert.equal(boss.telegraph, null);
  }
  assert.deepEqual(boss.position, climbedAt);
  assert.equal(blows.length, 0);
  steps(BOSS_RULES.entrance - 2);
  for (let i = 0; i < 90; i++) {
    session.update(STEP);
    if (boss.telegraph) kinds.add(boss.telegraph.kind);
  }
  const gap = Math.hypot(boss.position.x - pad.x, boss.position.z - pad.z);
  assert.ok(gap < startGap - 3, 'the boss came toward the player (' + startGap.toFixed(1) + ' m to ' + gap.toFixed(1) + ' m)');
  assert.ok(kinds.has('charge'), 'from its marker the player stands in charge range');
  // The player walks round behind the rocket, far from the boss: it has to walk round the rocket to them.
  go('p1', 2, -24);
  for (let i = 0; i < 30 * 15; i++) {
    session.update(STEP);
    if (boss.telegraph) kinds.add(boss.telegraph.kind);
  }
  assert.ok(Math.hypot(boss.position.x - 2, boss.position.z + 24) < BOSS_RULES.slamTrigger, 'it reached the player behind the rocket');
  assert.ok(kinds.has('slam'), 'close up it slams');
  // It stops at arm's length instead of walking into the player.
  steps(6);
  const reach = boss.hitRadius + session.context.players[0].body.radius;
  // At most one step (one frame of walking) past where its body meets the player's.
  const apart = Math.hypot(boss.position.x - 2, boss.position.z + 24);
  assert.ok(apart >= reach - boss.speed * STEP - 0.05, 'it does not stand inside the player: ' + apart.toFixed(2));
});

test('in phase 2 small zombies join, and the boss dead brings Huang out instead of winning', t => {
  const { session, spawned, steps, toPad, shoot, objective } = run();
  t.after(() => session.dispose());
  toPad();
  const boss = spawned[0];
  shoot(boss, 6250);
  steps(0.5);
  assert.equal(boss.phase, 2);
  assert.equal(objective.gauge.phase, 2);
  const walkers = spawned.filter(enemy => enemy.type === 'walker');
  assert.ok(walkers.length > 0, 'walkers arrive in phase 2');
  assert.equal(session.state, 'playing');
  shoot(boss, 50000);
  session.update(STEP);
  assert.equal(session.state, 'playing');
  assert.equal(objective.gauge, null);
  assert.equal(objective.huang.state, 'rising');
  assert.equal(objective.statusLine, 'status.rescue.escort');
});

test('every small zombie on the roof comes up the stairwell, none next to a player (G104)', t => {
  const { level, session, steps, toPad, shoot, spawned } = run();
  t.after(() => session.dispose());
  const [stairs] = level.spawns.zombies;
  assert.deepEqual(level.spawns.zombies.map(area => area.id), ['roof_stairs']);
  const born = [];
  session.context.events.on(EVENTS.ENEMY_SPAWNED, ({ enemy }) => {
    if (enemy.type !== 'boss') born.push({ x: enemy.position.x, z: enemy.position.z });
  });
  toPad();
  // Long enough for the opening summon, then phase 2 with its own summons and stream.
  steps(6);
  shoot(spawned[0], 6250);
  steps(25);
  assert.ok(born.length > 0, 'small zombies came');
  for (const { x, z } of born) {
    assert.ok(Math.hypot(x - stairs.x, z - stairs.z) <= stairs.r + 1e-9, `inside the stairwell: ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
});

test('arriving on the roof with the fuel run carried from below changes nothing in the boss fight', t => {
  const { session, spawned, toPad, objective } = run();
  t.after(() => session.dispose());
  const fuel = new FuelProgress({ delivered: ['fuel_01', 'fuel_02'], carried: { p1: 'fuel_03' } }).toJSON();
  assert.doesNotThrow(() => objective.restoreCarry(fuel, session));
  assert.equal(objective.carryState(), null, 'the boss fight carries nothing on');
  toPad();
  assert.equal(spawned.length, 1);
  assert.equal(spawned[0].type, 'boss');
});
