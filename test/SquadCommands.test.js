import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { Settings } from '../web/js/core/Settings.js';
import { SquadCommands } from '../web/js/play/SquadCommands.js';
import { createSession } from '../web/js/game/createSession.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { levelFileLoader } from '../server/game/SessionRoomGame.js';

const level = levelFileLoader()('ch2');
const spawn = level.spawns.players[0];

/** A real session (for who is down), a fake squad that records what it was asked, and a real in-memory Settings. */
function rig(t, { size = 1, state = 'playing', joinResult = true, leaveResult = true } = {}) {
  const events = new EventBus();
  const session = createSession(level, {
    players: [{ id: 'me', controller: { x: spawn.x, y: 0, z: spawn.z, yaw: 0 } }], events, rng: () => 0.5,
  });
  t.after(() => session.dispose());
  if (state !== 'lobby') {
    session.start();
    session.update(0.01);
  }
  const calls = [];
  const squad = {
    size,
    join(near) { calls.push(['join', near]); if (joinResult) this.size++; return joinResult; },
    leave() { calls.push(['leave']); if (leaveResult) this.size--; return leaveResult; },
    toggleOrder() { calls.push(['order']); return 'hold'; },
    cycleAddressee() { calls.push(['addressee']); return true; },
    pointAt(aim) { calls.push(['point', aim]); return 'goto'; },
  };
  const settings = new Settings();
  const refreshes = [];
  const options = { allowed: true };
  const commands = new SquadCommands(events, {
    squad: () => squad, session: () => session, settings, near: () => ({ x: 1, z: 2, yaw: 3 }),
    allowed: () => options.allowed, refresh: () => refreshes.push(settings.get('aiTeammates')),
  });
  t.after(() => commands.dispose());
  return { events, session, squad, settings, calls, refreshes, options, commands };
}

test('a join request seats an AI beside the person, remembers the number and reads the HUD once (G74)', t => {
  const { events, calls, settings, refreshes } = rig(t);
  events.emit(EVENTS.SQUAD_JOIN_REQUESTED);
  assert.deepEqual(calls, [['join', { x: 1, z: 2, yaw: 3 }]]);
  assert.equal(settings.get('aiTeammates'), 2);
  assert.deepEqual(refreshes, [2], 'the HUD is read once, after the setting is written');
});

test('a leave request sends one away and remembers the number', t => {
  const { events, calls, settings, refreshes } = rig(t, { size: 2 });
  events.emit(EVENTS.SQUAD_LEAVE_REQUESTED);
  assert.deepEqual(calls, [['leave']]);
  assert.equal(settings.get('aiTeammates'), 1);
  assert.deepEqual(refreshes, [1]);
});

test('nothing happens when the owner vetoes', t => {
  const { events, calls, settings, refreshes, options } = rig(t);
  options.allowed = false;
  events.emit(EVENTS.SQUAD_JOIN_REQUESTED);
  events.emit(EVENTS.SQUAD_LEAVE_REQUESTED);
  assert.deepEqual(calls, []);
  assert.equal(settings.get('aiTeammates'), 0);
  assert.deepEqual(refreshes, []);
});

test('nothing happens while someone is down, in the lobby, at the limits, or when the squad says no', t => {
  const down = rig(t);
  down.session.playerById('me').damageable.takeDamage(new DamageInfo({ amount: 1000, sourceId: 'x', targetId: 'me' }));
  down.events.emit(EVENTS.SQUAD_JOIN_REQUESTED);
  down.events.emit(EVENTS.SQUAD_LEAVE_REQUESTED);
  assert.deepEqual(down.calls, []);

  const lobby = rig(t, { state: 'lobby' });
  lobby.events.emit(EVENTS.SQUAD_JOIN_REQUESTED);
  assert.deepEqual(lobby.calls, []);

  const full = rig(t, { size: 2 });
  full.events.emit(EVENTS.SQUAD_JOIN_REQUESTED);
  const empty = rig(t, { size: 0 });
  empty.events.emit(EVENTS.SQUAD_LEAVE_REQUESTED);
  assert.deepEqual([...full.calls, ...empty.calls], []);

  const refused = rig(t, { joinResult: false });
  refused.events.emit(EVENTS.SQUAD_JOIN_REQUESTED);
  assert.equal(refused.calls.length, 1, 'it was asked');
  assert.equal(refused.settings.get('aiTeammates'), 0, 'but nothing is remembered');
  assert.deepEqual(refused.refreshes, []);
});

test('with no squad a request does nothing, and after dispose events have no effect', t => {
  const events = new EventBus();
  const commands = new SquadCommands(events, { squad: () => null, session: () => null, near: () => ({ x: 0, z: 0, yaw: 0 }) });
  assert.doesNotThrow(() => events.emit(EVENTS.SQUAD_JOIN_REQUESTED));
  commands.dispose();

  const { events: bus, calls, commands: second } = rig(t);
  second.dispose();
  bus.emit(EVENTS.SQUAD_JOIN_REQUESTED);
  assert.deepEqual(calls, []);
  assert.doesNotThrow(() => second.dispose());
});

test('an order request toggles the squad\'s order once, with no refresh and no number written (G74b)', t => {
  const { events, calls, settings, refreshes, options } = rig(t);
  events.emit(EVENTS.SQUAD_ORDER_REQUESTED, { ownerId: 'me' });
  assert.deepEqual(calls, [['order']]);
  assert.deepEqual(refreshes, []);
  assert.equal(settings.get('aiTeammates'), 0);
  options.allowed = false;
  events.emit(EVENTS.SQUAD_ORDER_REQUESTED, { ownerId: 'me' });
  assert.equal(calls.length, 1, 'the owner\'s veto stops it');
});

test('T asks the squad for the next addressee, V points it at the session\'s shared aim (G81)', t => {
  const { events, calls, refreshes, options, session } = rig(t);
  events.emit(EVENTS.SQUAD_ADDRESSEE_REQUESTED, { ownerId: 'me' });
  events.emit(EVENTS.SQUAD_POINT_REQUESTED, { ownerId: 'me' });
  assert.deepEqual(calls, [['addressee'], ['point', session.context.aim]]);
  assert.deepEqual(refreshes, [], 'orders need no refresh');
  options.allowed = false;
  events.emit(EVENTS.SQUAD_ADDRESSEE_REQUESTED);
  events.emit(EVENTS.SQUAD_POINT_REQUESTED);
  assert.equal(calls.length, 2, 'the owner\'s veto stops both');
});

test('V uses the aim the owner gives, and asks nothing without one', t => {
  const events = new EventBus();
  const calls = [];
  const squad = { pointAt: aim => calls.push(aim) };
  const given = { origin: { x: 0, y: 1, z: 0 }, direction: { x: 0, y: -1, z: 0 } };
  let aim = given;
  const commands = new SquadCommands(events, { squad: () => squad, session: () => null, near: () => ({}), aim: () => aim });
  t.after(() => commands.dispose());
  events.emit(EVENTS.SQUAD_POINT_REQUESTED);
  aim = null;
  events.emit(EVENTS.SQUAD_POINT_REQUESTED);
  assert.deepEqual(calls, [given]);
});

test('an order request with no squad does nothing, and none after dispose', t => {
  const bus = new EventBus();
  const none = new SquadCommands(bus, { squad: () => null, session: () => null, near: () => ({}) });
  assert.doesNotThrow(() => bus.emit(EVENTS.SQUAD_ORDER_REQUESTED));
  none.dispose();
  const { events, calls, commands } = rig(t);
  commands.dispose();
  events.emit(EVENTS.SQUAD_ORDER_REQUESTED);
  assert.deepEqual(calls, []);
});
