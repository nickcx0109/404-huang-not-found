import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { HitShake } from '../web/js/player/HitShake.js';
import { HitStop } from '../web/js/player/HitStop.js';
import { ViewKicks } from '../web/js/player/ViewKicks.js';
import { RecoilKick } from '../web/js/player/RecoilKick.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { EntityStandIns } from '../web/js/net/EntityStandIns.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { EVENTS } from '../web/js/game/events.js';

const standIns = new EntityStandIns().register('walker', Walker);
const zombie = standIns.enemy('enemy-1', { type: 'walker', x: 0, z: 0 });

function hit(events, weaponId, { sourceId = 'p1', entity = zombie, amount = 40, kind } = {}) {
  events.emit(EVENTS.ENTITY_DAMAGED, { entity, info: new DamageInfo({ amount, sourceId, targetId: 'x', weaponId, kind }), amount, health: 10 });
}

/** Runs the shake for `seconds` and returns what it added to the view, frame by frame. */
function run(shake, seconds, dt = 1 / 60) {
  const pitches = [];
  let total = { pitch: 0, yaw: 0 };
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    const turn = shake.update(dt);
    pitches.push(turn.pitch);
    total = { pitch: total.pitch + turn.pitch, yaw: total.yaw + turn.yaw };
  }
  return { pitches, total };
}

test('a katana hit shakes the view after the hit stop, dips, and settles back to where it was', () => {
  const events = new EventBus();
  const shake = new HitShake(events, 'p1', { rng: () => 0.8 });
  hit(events, 'katana', { amount: 70 });
  const { pitches, total } = run(shake, 0.03);
  assert.ok(pitches.every(p => p === 0), 'nothing during the 0.05 s hit stop');
  const after = run(shake, 1.5);
  assert.ok(after.pitches.some(p => p < 0), 'the view dips');
  assert.ok(after.pitches.some(p => p > 0), 'and rings back');
  assert.ok(Math.abs(after.total.pitch + total.pitch) < 1e-4, 'the aim ends where it began');
  assert.ok(Math.abs(after.total.yaw) < 1e-4);
  assert.deepEqual(Object.values(shake.update(0.016)), [0, 0], 'and is still');
});

test('the bat shakes harder than the katana, and the shake stays small', () => {
  const peak = id => {
    const events = new EventBus();
    const shake = new HitShake(events, 'p1', { rng: () => 0.5 });
    hit(events, id);
    let low = 0;
    let sum = 0;
    for (const p of run(shake, 1).pitches) {
      sum += p;
      low = Math.min(low, sum);
    }
    return -low * 180 / Math.PI;
  };
  const katana = peak('katana');
  assert.ok(katana > 0.3 && katana < 3, 'a degree or so: ' + katana);
  assert.ok(peak('bat') > katana);
});

test('guns, other shooters, players and unknown weapons do not shake the view', () => {
  const events = new EventBus();
  const shake = new HitShake(events, 'p1');
  hit(events, 'pistol');
  hit(events, 'katana', { sourceId: 'p2' });
  hit(events, 'katana', { entity: standIns.player('p1') });
  hit(events, null, { kind: 'melee' });
  assert.deepEqual(Object.values(run(shake, 0.5).total), [0, 0]);
  shake.dispose();
  hit(events, 'katana');
  assert.deepEqual(Object.values(run(shake, 0.5).total), [0, 0]);
});

test('the shake is stable for a huge frame and blows add up', () => {
  const events = new EventBus();
  const shake = new HitShake(events, 'p1', { rng: () => 0.5 });
  hit(events, 'bat');
  shake.update(0.5);
  const one = run(shake, 0.3).total;
  assert.ok(Number.isFinite(one.pitch));
  hit(events, 'katana');
  hit(events, 'katana');
  assert.ok(shake.waiting.length === 2);
});

test('HitStop holds the weapon for the hit reaction\'s freeze and then lets time through', () => {
  const events = new EventBus();
  const stop = new HitStop(events, 'p1');
  assert.equal(stop.consume(0.016), 0.016, 'no hit, no stop');
  hit(events, 'katana', { amount: 70 });
  assert.ok(Math.abs(stop.remaining - 0.05) < 1e-9);
  assert.equal(stop.consume(0.02), 0);
  assert.equal(stop.consume(0.02), 0);
  assert.ok(Math.abs(stop.consume(0.02) - 0.01) < 1e-9, 'the last 0.01 s of the stop is taken out of this frame');
  assert.equal(stop.consume(0.02), 0.02);
  hit(events, 'bat');
  hit(events, 'katana');
  assert.ok(Math.abs(stop.remaining - 0.06) < 1e-9, 'the longer stop wins, they do not add');
});

test('HitStop only follows this player\'s blows on zombies with a freeze', () => {
  const events = new EventBus();
  const stop = new HitStop(events, 'p1');
  hit(events, 'pistol');
  hit(events, 'katana', { sourceId: 'p2' });
  hit(events, 'katana', { entity: standIns.player('p1') });
  assert.equal(stop.remaining, 0);
  stop.dispose();
  hit(events, 'katana');
  assert.equal(stop.remaining, 0);
});

test('combined hit shakes settle back to the recoil-shifted aim', t => {
  const events = new EventBus();
  let aim;
  const recoil = RecoilKick.standard(events, 'p1', (pitch, yaw) => { aim = { pitch, yaw }; }, { rng: () => 0.8 });
  t.after(() => recoil.dispose());
  const kicks = new ViewKicks(new HitShake(events, 'p1', { rng: () => 0.5 }), new HitShake(events, 'p2', { rng: () => 0.8 }));
  events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'p1', weaponId: 'pistol' });
  hit(events, 'bat');
  hit(events, 'katana', { sourceId: 'p2' });
  const { pitches, total } = run(kicks, 1.5);
  assert.ok(aim.pitch > 0 && aim.yaw > 0);
  assert.ok(pitches.some(pitch => pitch < 0) && pitches.some(pitch => pitch > 0));
  assert.ok(Math.abs(total.pitch) < 1e-10 && Math.abs(total.yaw) < 1e-10);
  kicks.dispose();
  hit(events, 'bat');
  hit(events, 'katana', { sourceId: 'p2' });
  assert.ok(run(kicks, 0.5).pitches.every(pitch => pitch === 0));
  assert.deepEqual(Object.values(new ViewKicks().update(0.02)), [0, 0]);
});
