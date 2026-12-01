import test from 'node:test';
import assert from 'node:assert/strict';
import { GameMode } from '../web/js/game/modes/GameMode.js';
import { ModeSwitch } from '../web/js/game/modes/ModeSwitch.js';
import { PageUnloadLifecycle } from '../web/js/game/modes/PageUnloadLifecycle.js';

class FakeMode extends GameMode {
  constructor(log, name) {
    super();
    this.log = log;
    this.name = name;
    log.push('build ' + name);
  }

  dispose() {
    this.log.push('dispose ' + this.name);
  }
}

test('GameMode is abstract and defaults to a mode that blocks movement and restart', () => {
  assert.throws(() => new GameMode(), TypeError);
  const mode = new FakeMode([], 'a');
  assert.equal(mode.canMove, false);
  assert.equal(mode.canRestart, false);
  assert.equal(mode.blocksLevelFlow(), false);
  assert.doesNotThrow(() => { mode.start(); mode.frame(0.016, true); });
});

test('ModeSwitch disposes the old mode before building the new one', () => {
  const log = [];
  const modes = new ModeSwitch();
  const a = modes.use(() => new FakeMode(log, 'a'));
  assert.equal(modes.current, a);
  const b = modes.use(() => {
    assert.equal(modes.current, null, 'no mode is handed out mid-switch');
    return new FakeMode(log, 'b');
  });
  assert.equal(modes.current, b);
  assert.deepEqual(log, ['build a', 'dispose a', 'build b']);
});

test('ModeSwitch refuses non-modes and nested switches', () => {
  const modes = new ModeSwitch();
  assert.throws(() => modes.use(() => ({})), TypeError);
  assert.equal(modes.current, null);
  assert.throws(() => modes.use(() => {
    modes.use(() => new FakeMode([], 'inner'));
    return new FakeMode([], 'outer');
  }), /being built/);
  // After a failed build the switch still works.
  assert.ok(modes.use(() => new FakeMode([], 'c')) instanceof FakeMode);
});

test('ModeSwitch.dispose disposes the current mode once and ignores later switches', () => {
  const log = [];
  const modes = new ModeSwitch();
  modes.use(() => new FakeMode(log, 'a'));
  modes.dispose();
  modes.dispose();
  assert.equal(modes.use(() => new FakeMode(log, 'late')), null);
  assert.deepEqual(log, ['build a', 'dispose a']);
});

class UnloadAwareMode extends FakeMode {
  unload() {
    this.log.push('unload ' + this.name);
  }
}

test('GameMode.unload defaults to dispose and ModeSwitch.unload calls unload once', () => {
  const defaultLog = [];
  const defaultModes = new ModeSwitch();
  defaultModes.use(() => new FakeMode(defaultLog, 'local'));
  defaultModes.unload();
  defaultModes.unload();
  defaultModes.dispose();
  assert.equal(defaultModes.use(() => new FakeMode(defaultLog, 'late')), null);
  assert.deepEqual(defaultLog, ['build local', 'dispose local']);

  const onlineLog = [];
  const onlineModes = new ModeSwitch();
  onlineModes.use(() => new UnloadAwareMode(onlineLog, 'online'));
  onlineModes.unload();
  onlineModes.dispose();
  assert.deepEqual(onlineLog, ['build online', 'unload online']);
});

function fakeWindow() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    emit(type, event) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn(event);
    },
    count(type) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

test('PageUnloadLifecycle ignores persisted BFCache pagehide and unloads once on real pagehide', () => {
  const win = fakeWindow();
  let unloads = 0;
  const life = new PageUnloadLifecycle(win, () => { unloads++; });
  assert.equal(win.count('pagehide'), 1);

  win.emit('pagehide', { persisted: true });
  assert.equal(unloads, 0, 'BFCache freeze must not tear down the live mode');
  assert.equal(life.disposed, false);
  assert.equal(win.count('pagehide'), 1, 'listener stays attached for a later real unload');

  win.emit('pagehide', { persisted: false });
  assert.equal(unloads, 1);
  assert.equal(life.disposed, true);
  assert.equal(win.count('pagehide'), 0);

  win.emit('pagehide', { persisted: false });
  assert.equal(unloads, 1, 'unload runs at most once');
});

test('PageUnloadLifecycle.dispose detaches without running onUnload', () => {
  const win = fakeWindow();
  let unloads = 0;
  const life = new PageUnloadLifecycle(win, () => { unloads++; });
  life.dispose();
  life.dispose();
  win.emit('pagehide', { persisted: false });
  assert.equal(unloads, 0);
  assert.equal(win.count('pagehide'), 0);
});
