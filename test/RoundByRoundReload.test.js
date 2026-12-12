import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { RoundByRoundWeapon } from '../web/js/weapons/RoundByRoundWeapon.js';
import { Revolver } from '../web/js/weapons/Revolver.js';
import { Shotgun } from '../web/js/weapons/Shotgun.js';
import { TimedEffects } from '../web/js/player/TimedEffects.js';

const silent = { fire: () => null };

function recorded() {
  const events = new EventBus();
  const log = [];
  events.on(EVENTS.ROUND_LOADED, detail => log.push(['round', detail.ammo]));
  events.on(EVENTS.WEAPON_RELOADED, detail => log.push(['reloaded', detail.interrupted]));
  return { ctx: { events, time: 0 }, log };
}

test('RoundByRoundWeapon puts one round in at a time, each with its own event', () => {
  const { ctx, log } = recorded();
  const gun = new Revolver(silent);
  gun.ammo = 3;
  assert.equal(gun.reload(ctx), true);
  ctx.time = gun.openSeconds + gun.roundSeconds - 0.01;
  gun.update(0, ctx);
  assert.equal(gun.ammo, 3, 'nothing before the first round is in');
  ctx.time += 0.01;
  gun.update(0, ctx);
  assert.equal(gun.ammo, 4);
  assert.equal(gun.reserve, 35);
  assert.equal(gun.reloading, true, 'still loading the rest');
  ctx.time += gun.roundSeconds * 2;
  gun.update(0, ctx);
  assert.equal(gun.ammo, 6);
  assert.equal(gun.reserve, 33);
  assert.equal(gun.reloading, false);
  assert.deepEqual(log, [['round', 4], ['round', 5], ['round', 6], ['reloaded', false]]);
});

test('RoundByRoundWeapon: a long frame loads every round that is due', () => {
  const { ctx, log } = recorded();
  const gun = new Shotgun(silent);
  gun.ammo = 0;
  gun.reload(ctx);
  ctx.time = 100;
  gun.update(0, ctx);
  assert.equal(gun.ammo, 6);
  assert.equal(log.filter(([kind]) => kind === 'round').length, 6);
});

test('RoundByRoundWeapon stops when the reserve runs out', () => {
  const { ctx, log } = recorded();
  const gun = new Shotgun(silent);
  gun.ammo = 0;
  gun.reserve = 2;
  gun.reload(ctx);
  ctx.time = 10;
  gun.update(0, ctx);
  assert.equal(gun.ammo, 2);
  assert.equal(gun.reserve, 0);
  assert.deepEqual(log.at(-1), ['reloaded', false]);
  assert.equal(gun.reload(ctx), false, 'nothing left to load');
});

test('RoundByRoundWeapon: the trigger stops the reload and fires one loaded round', () => {
  const { ctx, log } = recorded();
  ctx.events.on(EVENTS.WEAPON_FIRED, detail => log.push(['fired', detail.ammo]));
  let shots = 0;
  const gun = new Shotgun({ fire: () => { shots++; return null; } });
  gun.ammo = 0;
  gun.reload(ctx);
  assert.equal(gun.fire(ctx), false, 'an empty gun cannot fire, and the reload goes on');
  assert.equal(gun.reloading, true);
  assert.deepEqual(log, []);
  ctx.time = gun.openSeconds + gun.roundSeconds;
  assert.equal(gun.fire(ctx), true, 'one round in is enough');
  assert.equal(shots, 1);
  assert.equal(gun.ammo, 0);
  assert.equal(gun.reloading, false);
  ctx.time += gun.roundSeconds * 10;
  gun.update(0, ctx);
  assert.deepEqual(log, [['round', 1], ['reloaded', true], ['fired', 0]]);
});

test('RoundByRoundWeapon: a click while the gun is still cycling does not cut the reload short', () => {
  const { ctx } = recorded();
  class Slow extends RoundByRoundWeapon {
    createShot() { return {}; }
  }
  const gun = new Slow({ id: 'slow', magazine: 6, reserve: 6, cooldownSeconds: 1, fireMode: silent,
    openSeconds: 0, roundSeconds: 0.2 });
  gun.fire(ctx);
  gun.ammo = 0;
  gun.reload(ctx);
  ctx.time = 0.5;
  assert.equal(gun.fire(ctx), false, 'still cycling');
  assert.equal(gun.reloading, true, 'the reload goes on');
  ctx.time = 1;
  assert.equal(gun.fire(ctx), true);
});

test('RoundByRoundWeapon reports the time left for every round still to go', () => {
  const { ctx } = recorded();
  const gun = new Revolver(silent);
  assert.equal(gun.reloadSecondsLeft(0), null);
  gun.ammo = 2;
  gun.reload(ctx);
  assert.ok(Math.abs(gun.reloadSecondsLeft(0) - (gun.openSeconds + 4 * gun.roundSeconds)) < 1e-9);
  gun.reserve = 1;
  assert.ok(Math.abs(gun.reloadSecondsLeft(0) - (gun.openSeconds + gun.roundSeconds)) < 1e-9, 'only what the reserve holds');
});

test('RoundByRoundWeapon announces the whole reload and loads twice as fast on adrenaline', () => {
  const { ctx, log } = recorded();
  const started = [];
  ctx.events.on(EVENTS.WEAPON_RELOAD_STARTED, detail => started.push(detail));
  const effects = new TimedEffects();
  effects.refresh('adrenaline', 100, { reloadRate: 2 }, 0);
  const gun = new Shotgun(silent);
  gun.ownerId = 'p';
  ctx.players = [{ id: 'p', effects }];
  gun.ammo = 4;
  gun.reload(ctx);
  const full = gun.openSeconds + 2 * gun.roundSeconds;
  assert.equal(started.length, 1);
  assert.ok(Math.abs(started[0].duration - full / 2) < 1e-9, 'both rounds, at double speed');
  assert.equal(started[0].ammo, 4);
  ctx.time = full / 2;
  gun.update(0, ctx);
  assert.equal(gun.ammo, 6);
  assert.deepEqual(log, [['round', 5], ['round', 6], ['reloaded', false]]);
});

test('RoundByRoundWeapon rejects bad timings; magazine guns keep their single reload', () => {
  class Bad extends RoundByRoundWeapon {}
  assert.throws(() => new Bad({ id: 'x', magazine: 2, reserve: 2, cooldownSeconds: 1, fireMode: silent,
    openSeconds: 0, roundSeconds: 0 }), TypeError);
  const full = new Revolver(silent);
  assert.equal(full.reloadSeconds, full.openSeconds + full.magazine * full.roundSeconds);
});

test('online: the server relays every round loaded, and the page takes its count', async () => {
  const { standardRelayedEvents } = await import('../server/game/EventRelay.js');
  const { NetworkedSession } = await import('../web/js/net/NetworkedSession.js');
  const relay = standardRelayedEvents().find(event => event.name === EVENTS.ROUND_LOADED);
  assert.ok(relay, 'ROUND_LOADED is relayed');
  assert.deepEqual(relay.detail({ ownerId: 'p2', weaponId: 'shotgun', ammo: 3, reserve: 20 }),
    { ownerId: 'p2', weaponId: 'shotgun', ammo: 3, reserve: 20 });
  const cut = standardRelayedEvents().find(event => event.name === EVENTS.WEAPON_RELOADED);
  assert.equal(cut.detail({ ownerId: 'p2', weaponId: 'shotgun', ammo: 3, reserve: 20, interrupted: true }).interrupted, true);
  assert.equal(cut.detail({ ownerId: 'p2', weaponId: 'shotgun', ammo: 3, reserve: 20, interrupted: true, cancelled: true }).cancelled, true,
    'the cancelled mark reaches the online HUD');
  assert.equal(cut.detail({ ownerId: 'p2', weaponId: 'shotgun', ammo: 3, reserve: 20, interrupted: true }).cancelled, false);
  const view = new NetworkedSession({ you: 'p2', room: { players: [] } });
  view.applyEvent(EVENTS.ROUND_LOADED, { ownerId: 'p2', ammo: 3, reserve: 20 });
  assert.deepEqual([view.ammo, view.reserve], [3, 20]);
});

test('cancelReload keeps the rounds already in, loses the one in progress and leaves a cancelled mark', () => {
  const { ctx, log } = recorded();
  const marks = [];
  ctx.events.on(EVENTS.WEAPON_RELOADED, detail => marks.push(detail.cancelled));
  const gun = new Revolver(silent);
  gun.ammo = 3;
  gun.reload(ctx);
  ctx.time = gun.openSeconds + gun.roundSeconds;
  gun.update(0, ctx);
  assert.equal(gun.ammo, 4);
  assert.equal(gun.cancelReload(ctx), true);
  assert.deepEqual(log, [['round', 4], ['reloaded', true]]);
  assert.deepEqual(marks, [true]);
  assert.deepEqual([gun.ammo, gun.reserve, gun.reloading], [4, 35, false]);
  ctx.time += 10;
  gun.update(0, ctx);
  assert.deepEqual([gun.ammo, gun.reserve, log.length], [4, 35, 2]);
});

test('a trigger that cuts a round-by-round reload short is interrupted but not cancelled', () => {
  const { ctx } = recorded();
  const details = [];
  ctx.events.on(EVENTS.WEAPON_RELOADED, detail => details.push(detail));
  const gun = new Revolver(silent);
  gun.ammo = 3;
  gun.reload(ctx);
  ctx.time = gun.openSeconds + gun.roundSeconds;
  gun.update(0, ctx);
  assert.equal(gun.fire(ctx), true);
  assert.equal(details.length, 1);
  assert.equal(details[0].interrupted, true);
  assert.notEqual(details[0].cancelled, true);
});
