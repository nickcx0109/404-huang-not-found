import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { RunEntrance } from '../web/js/game/GameplayLifecycle.js';
import { PauseExits } from '../web/js/game/PauseExits.js';

const lifecycle = () => ({ restarts: [], restart(entrance) { this.restarts.push(entrance); } });

test('the pause requests restart the run with the matching entrance, with no canRestart guard', () => {
  const events = new EventBus();
  const run = lifecycle();
  new PauseExits(events, run);
  events.emit(EVENTS.PAUSE_RESTART_REQUESTED);
  events.emit(EVENTS.PAUSE_MENU_REQUESTED);
  assert.deepEqual(run.restarts, [RunEntrance.RETRY, RunEntrance.MENU]);
});

test('nothing happens while allowed() says no', () => {
  const events = new EventBus();
  const run = lifecycle();
  let allowed = false;
  new PauseExits(events, run, { allowed: () => allowed });
  events.emit(EVENTS.PAUSE_RESTART_REQUESTED);
  events.emit(EVENTS.PAUSE_MENU_REQUESTED);
  assert.deepEqual(run.restarts, []);
  allowed = true;
  events.emit(EVENTS.PAUSE_MENU_REQUESTED);
  assert.deepEqual(run.restarts, [RunEntrance.MENU]);
});

test('the result screen requests do not trigger it', () => {
  const events = new EventBus();
  const run = lifecycle();
  new PauseExits(events, run);
  events.emit(EVENTS.RESTART_REQUESTED);
  events.emit(EVENTS.MENU_REQUESTED);
  assert.deepEqual(run.restarts, []);
});

test('dispose unsubscribes both routes and is idempotent', () => {
  const events = new EventBus();
  const run = lifecycle();
  const exits = new PauseExits(events, run);
  exits.dispose();
  events.emit(EVENTS.PAUSE_RESTART_REQUESTED);
  events.emit(EVENTS.PAUSE_MENU_REQUESTED);
  assert.deepEqual(run.restarts, []);
  assert.equal(events._listeners.has(EVENTS.PAUSE_RESTART_REQUESTED), false);
  assert.equal(events._listeners.has(EVENTS.PAUSE_MENU_REQUESTED), false);
  assert.doesNotThrow(() => exits.dispose());
});
