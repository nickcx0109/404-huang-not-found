import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { ScopeState } from '../web/js/weapons/ScopeState.js';
import { LoadoutHolder } from '../web/js/weapons/LoadoutHolder.js';
import { Sniper } from '../web/js/weapons/Sniper.js';
import { Bat } from '../web/js/weapons/Bat.js';
import { Bandage } from '../web/js/weapons/Bandage.js';
import { StarterPistol } from '../web/js/weapons/StarterPistol.js';

const dryFire = { fire: () => null };

function setup({ canAct = () => true, aimMode } = {}) {
  const events = new EventBus();
  const holder = new LoadoutHolder('p1', events);
  const sniper = holder.add(new Sniper(dryFire));
  holder.add(new StarterPistol(dryFire));
  holder.add(new Bat(dryFire));
  const state = { canAct };
  const scope = new ScopeState({ events, ownerId: 'p1', loadout: holder, canAct: () => state.canAct(), aimMode });
  const ctx = { events, time: 0, players: [] };
  const click = ownerId => events.emit(EVENTS.SECONDARY_REQUESTED, { ownerId });
  return { events, holder, sniper, scope, ctx, click, state };
}

test('right click with the sniper toggles the scope and its zoom', () => {
  const { events, holder, sniper, scope, click } = setup();
  holder.switchTo(0);
  assert.equal(holder.current, sniper);
  assert.equal(scope.scoped, false);
  assert.equal(scope.zoom, 1);
  click('p1');
  assert.equal(scope.scoped, true);
  events.emit(EVENTS.SECONDARY_RELEASED, { ownerId: 'p1' });
  assert.equal(scope.scoped, true);
  assert.equal(scope.zoom, sniper.scopeZoom);
  assert.ok(scope.zoom > 1);
  click('p1');
  assert.equal(scope.scoped, false);
  assert.equal(scope.zoom, 1);
});

test('hold mode stays up until the owner releases, and a canceled hold does not resume', () => {
  const { events, holder, scope, click } = setup({ aimMode: () => 'hold' });
  const release = ownerId => events.emit(EVENTS.SECONDARY_RELEASED, { ownerId });
  click('p1');
  click('p1');
  release('p2');
  assert.equal(scope.scoped, true);
  release('p1');
  assert.equal(scope.scoped, false);
  click('p1');
  holder.switchTo(1);
  holder.switchTo(0);
  scope.update();
  assert.equal(scope.scoped, false);
  release('p1');
  click('p1');
  assert.equal(scope.scoped, true);
});

test('another player\'s right click does nothing', () => {
  const { holder, scope, click } = setup();
  holder.switchTo(0);
  click('p2');
  assert.equal(scope.scoped, false);
});

test('weapons without a scope never raise it', () => {
  const { holder, scope, click } = setup();
  for (const index of [1, 2]) {
    holder.switchTo(index);
    assert.equal(holder.current.scopeZoom, null);
    click('p1');
    assert.equal(scope.scoped, false);
  }
});

test('switching weapon lowers the scope, and it does not come back on its own', () => {
  const { holder, scope, click } = setup();
  holder.switchTo(0);
  click('p1');
  holder.switchTo(1);
  assert.equal(scope.scoped, false);
  holder.switchTo(0);
  scope.update();
  assert.equal(scope.scoped, false);
});

test('a switch noticed only by update() (online hand swapped in a snapshot) lowers the scope', () => {
  const events = new EventBus();
  const sniper = new Sniper(dryFire);
  const loadout = { current: sniper };
  const scope = new ScopeState({ events, ownerId: 'p1', loadout });
  events.emit(EVENTS.SECONDARY_REQUESTED, { ownerId: 'p1' });
  assert.equal(scope.scoped, true);
  scope.update();
  assert.equal(scope.scoped, true);
  loadout.current = new Sniper(dryFire);
  scope.update();
  assert.equal(scope.scoped, false);
});

test('starting a reload lowers the scope; it cannot be raised during one', () => {
  const { holder, sniper, scope, ctx, click } = setup();
  holder.switchTo(0);
  sniper.ammo = 2;
  click('p1');
  assert.equal(sniper.reload(ctx), true);
  assert.equal(scope.scoped, false);
  click('p1');
  assert.equal(scope.scoped, false);
  ctx.time = sniper.reloadSeconds;
  sniper.update(0, ctx);
  click('p1');
  assert.equal(scope.scoped, true);
});

test('firing the last round (auto reload) drops the scope as the reload starts', () => {
  const { holder, sniper, scope, ctx, click, events } = setup();
  holder.switchTo(0);
  sniper.ammo = 1;
  click('p1');
  sniper.ownerId = 'p1';
  assert.equal(sniper.fire(ctx), true);
  assert.equal(scope.scoped, true);
  sniper.reload(ctx);
  assert.equal(scope.scoped, false);
  assert.ok(events);
});

test('losing the ability to act (dead, between rounds) lowers the scope', () => {
  const { holder, scope, click, state } = setup();
  holder.switchTo(0);
  click('p1');
  assert.equal(scope.scoped, true);
  state.canAct = () => false;
  scope.update();
  assert.equal(scope.scoped, false);
  click('p1');
  assert.equal(scope.scoped, false);
});

test('right click with the bandage falls back to healing: no scope, the weapon still gets its secondary', () => {
  const events = new EventBus();
  const heal = () => ({ position: { x: 0, z: 0 }, damageable: { alive: true, health: 100, maxHealth: 100, heal() {} } });
  const owner = { id: 'p1', ...heal() };
  const mate = { id: 'p2', position: { x: 0, z: -1.5 }, damageable: { alive: true, health: 20, maxHealth: 100, heal() {} } };
  const ctx = { events, time: 0, players: [owner, mate], aim: { origin: { x: 0, y: 1, z: 0 }, direction: { x: 0, y: 0, z: -1 } } };
  const bandage = new Bandage();
  bandage.ownerId = 'p1';
  const loadout = { current: bandage };
  const scope = new ScopeState({ events, ownerId: 'p1', loadout });
  // What GameSession does with the same event.
  events.on(EVENTS.SECONDARY_REQUESTED, request => loadout.current.secondary(ctx, request));
  events.emit(EVENTS.SECONDARY_REQUESTED, { ownerId: 'p1' });
  assert.equal(scope.scoped, false);
  assert.equal(bandage.task?.targetId, 'p2');
});

test('the sniper\'s own secondary stays a no-op, so the session never heals while scoping', () => {
  const sniper = new Sniper(dryFire);
  assert.equal(sniper.secondary({ time: 0 }), false);
});

test('dispose stops listening and lowers the scope', () => {
  const { holder, scope, click } = setup();
  holder.switchTo(0);
  click('p1');
  scope.dispose();
  assert.equal(scope.scoped, false);
  click('p1');
  assert.equal(scope.scoped, false);
});
