import test from 'node:test';
import assert from 'node:assert/strict';
import { PinnedState } from '../web/js/player/PinnedState.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';

const holder = () => ({ id: 'enemy-1', active: true, damageable: { alive: true } });

test('a pin is over after its seconds, and its progress runs from 0 to 1', () => {
  const pin = new PinnedState(holder(), 10, 4);
  assert.equal(pin.over(10), false);
  assert.equal(pin.progress(10), 0);
  assert.equal(pin.progress(12), 0.5);
  assert.equal(pin.over(13.9), false);
  assert.equal(pin.over(14), true);
  assert.equal(pin.progress(20), 1);
});

test('a pin is over the moment its holder dies or leaves the field', () => {
  const dying = holder();
  const pin = new PinnedState(dying, 0, 4);
  dying.damageable.alive = false;
  assert.equal(pin.over(1), true);
  const gone = holder();
  gone.active = false;
  assert.equal(new PinnedState(gone, 0, 4).over(0), true);
});

test('a pin needs a holder and a positive time', () => {
  assert.throws(() => new PinnedState(null, 0, 4), TypeError);
  assert.throws(() => new PinnedState(holder(), 0, 0), RangeError);
  assert.throws(() => new PinnedState(holder(), 0, NaN), RangeError);
});

function player() {
  return new CombatPlayer('p1', { x: 0, z: 0 }, new EventBus());
}

test('a player is pinned by a holder, once, and cannot be pinned twice at the same time', () => {
  const p = player();
  assert.equal(p.pinned, false);
  assert.equal(p.pinBy(holder(), 0, 4), true);
  assert.equal(p.pinned, true);
  assert.equal(p.pinBy(holder(), 0, 4), false);
});

test('the player frees themselves by update after the escape time', () => {
  const p = player();
  p.pinBy(holder(), 0, 4);
  p.update(0.05, { time: 3.9 });
  assert.equal(p.pinned, true);
  p.update(0.05, { time: 4 });
  assert.equal(p.pinned, false);
});

test('freeing a player gives a short grace in which a new pin does not take', () => {
  const p = player();
  p.pinBy(holder(), 0, 4, 1.5);
  p.releasePin(4);
  assert.equal(p.pinBy(holder(), 4.5, 4, 1.5), false);
  assert.equal(p.pinBy(holder(), 5.5, 4, 1.5), true);
});

test('a downed player is released from a pin, and cannot be pinned while down', () => {
  const p = player();
  p.pinBy(holder(), 0, 4);
  p.damageable.takeDamage(new DamageInfo({ amount: 100, sourceId: 'x', targetId: 'p1' }));
  assert.equal(p.downed, true);
  assert.equal(p.pinned, false);
  assert.equal(p.pinBy(holder(), 1, 4), false);
});

test('a holder that died frees the player at the next update', () => {
  const p = player();
  const dying = holder();
  p.pinBy(dying, 0, 4);
  dying.damageable.alive = false;
  p.update(0.05, { time: 1 });
  assert.equal(p.pinned, false);
});
