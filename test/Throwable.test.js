import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CarriedItem } from '../web/js/weapons/CarriedItem.js';
import { Throwable } from '../web/js/weapons/Throwable.js';
import { ThrowFire } from '../web/js/weapons/ThrowFire.js';
import { EVENTS } from '../web/js/game/events.js';

class IncompleteThrowable extends Throwable {}

class StubThrowable extends Throwable {
  constructor(options = {}) {
    super({ id: 'stub', ...options });
    this.launched = [];
  }

  launch(options) {
    const effect = { kind: this.id, ...options };
    this.launched.push(effect);
    return effect;
  }
}

function createContext(time = 0) {
  return {
    events: new EventBus(),
    time,
    effects: [],
    aim: { origin: { x: 0, y: 1.6, z: 0 }, direction: { x: 0, y: 0, z: -1 } },
  };
}

test('Throwable is abstract and validates stack count and weapon configuration', () => {
  assert.throws(() => new Throwable({ id: 'x' }), /abstract/);
  for (const count of [0, 3, -1, 1.5]) {
    assert.throws(() => new StubThrowable({ count }), /Invalid item stack/);
  }
  assert.throws(() => new StubThrowable({ cooldownSeconds: 0 }), /Invalid weapon configuration/);
  assert.throws(() => new StubThrowable({ cooldownSeconds: -0.5 }), /Invalid weapon configuration/);
  assert.throws(() => new StubThrowable({ fireMode: {} }), /Invalid weapon configuration/);
});

test('Throwable defaults to throwable slot, maxCount 2, ThrowFire mode, frozen shot, and no ammo', () => {
  const ctx = createContext();
  const item = new StubThrowable({ id: 'decoy' });
  assert.ok(item instanceof CarriedItem);
  assert.equal(item.slot, 'throwable');
  assert.equal(item.count, 1);
  assert.equal(item.maxCount, 2);
  assert.equal(item.cooldownSeconds, 0.8);
  assert.ok(item.fireMode instanceof ThrowFire);
  assert.equal(item.usesAmmo, false);
  assert.equal(item.canRefill, false);
  assert.equal(item.reload(ctx), false);

  const shot = item.createShot();
  assert.equal(shot, item.shot);
  assert.equal(Object.isFrozen(shot), true);
  assert.equal(shot.itemId, 'decoy');
  assert.equal(shot.speed, 13);
  assert.equal(shot.lift, 3);
  assert.equal(typeof shot.launch, 'function');

  const custom = new StubThrowable({ id: 'heavy', count: 2, speed: 18, lift: 4.5, cooldownSeconds: 1.2 });
  assert.equal(custom.count, 2);
  assert.equal(custom.cooldownSeconds, 1.2);
  assert.equal(custom.createShot().speed, 18);
  assert.equal(custom.createShot().lift, 4.5);
});

test('Subclass without launch() throws on launch() and fire() without consuming the stack', () => {
  const ctx = createContext();
  const fired = [];
  const thrown = [];
  ctx.events.on(EVENTS.WEAPON_FIRED, detail => fired.push(detail));
  ctx.events.on(EVENTS.ITEM_THROWN, detail => thrown.push(detail));

  const item = new IncompleteThrowable({ id: 'incomplete', count: 2 });
  assert.throws(() => item.launch({}), /Implement Throwable\.launch/);
  assert.throws(() => item.fire(ctx), /Implement Throwable\.launch/);
  assert.equal(item.count, 2);
  assert.equal(item.depleted, false);
  assert.equal(ctx.effects.length, 0);
  assert.equal(fired.length, 0);
  assert.equal(thrown.length, 0);
});

test('Firing consumes the stack, enforces cooldown, emits post-consume snapshots, and stops when depleted', () => {
  const ctx = createContext(0);
  const fired = [];
  const thrown = [];
  ctx.events.on(EVENTS.WEAPON_FIRED, detail => fired.push(detail));
  ctx.events.on(EVENTS.ITEM_THROWN, detail => thrown.push(detail));

  const item = new StubThrowable({ id: 'flare', count: 2, speed: 10, lift: 2, cooldownSeconds: 0.8 });
  item.ownerId = 'p1';

  assert.equal(item.fire(ctx), true);
  assert.equal(item.count, 1);
  assert.equal(item.depleted, false);
  assert.equal(item.launched.length, 1);
  assert.equal(ctx.effects.length, 1);
  assert.deepEqual(fired[0], {
    ownerId: 'p1', weaponId: 'flare', ammo: null, reserve: null, count: 1, hit: null,
  });
  assert.equal(thrown.length, 1);

  ctx.time = 0.5;
  assert.equal(item.fire(ctx), false, 'still on cooldown');
  assert.equal(item.count, 1);
  assert.equal(item.launched.length, 1);
  assert.equal(fired.length, 1);

  ctx.time = 0.8;
  assert.equal(item.fire(ctx), true);
  assert.equal(item.count, 0);
  assert.equal(item.depleted, true);
  assert.equal(item.launched.length, 2);
  assert.equal(ctx.effects.length, 2);
  assert.equal(fired[1].count, 0);
  assert.equal(thrown.length, 2);

  ctx.time = 5.0;
  assert.equal(item.fire(ctx), false, 'depleted stack cannot fire even after cooldown');
  assert.equal(item.count, 0);
  assert.equal(item.launched.length, 2);
  assert.equal(ctx.effects.length, 2);
  assert.equal(fired.length, 2);
  assert.equal(thrown.length, 2);
});

test('Custom fireMode receives the frozen shot and ownerId, and is not invoked once depleted', () => {
  const calls = [];
  const customFireMode = {
    fire(shot, ctx, ownerId) {
      calls.push({ shot, ctx, ownerId });
      return null;
    },
  };
  const ctx = createContext(1);
  const item = new StubThrowable({ id: 'smoke', count: 1, fireMode: customFireMode });
  item.ownerId = 'p2';

  assert.equal(item.fire(ctx), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].shot, item.shot);
  assert.equal(calls[0].ctx, ctx);
  assert.equal(calls[0].ownerId, 'p2');
  assert.equal(item.count, 0);
  assert.equal(item.depleted, true);

  ctx.time = 10;
  assert.equal(item.fire(ctx), false);
  assert.equal(calls.length, 1, 'fireMode is skipped when already depleted');
});

test('Same-id Throwables stack up to 2 while full stacks refuse and different ids swap', () => {
  const carried = new StubThrowable({ id: 'flare', count: 1 });
  const extra = new StubThrowable({ id: 'flare', count: 1 });
  const otherKind = new StubThrowable({ id: 'smoke', count: 1 });

  assert.equal(carried.canAbsorb(extra), true);
  assert.equal(carried.absorb(extra), true);
  assert.equal(carried.count, 2);
  assert.equal(extra.count, 0);

  const third = new StubThrowable({ id: 'flare', count: 1 });
  assert.equal(carried.canAbsorb(third), false);
  assert.equal(carried.refuses(third), true);

  assert.equal(carried.canAbsorb(otherKind), false);
  assert.equal(carried.refuses(otherKind), false);
});
