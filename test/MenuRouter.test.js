import test from 'node:test';
import assert from 'node:assert/strict';
import { MenuRouter } from '../web/js/ui/hud/logic/MenuRouter.js';

test('registered menu states enter and exit in order and back retraces the path', () => {
  const router = new MenuRouter();
  const calls = [];
  for (const id of ['main', 'settings', 'profile']) {
    router.register(id, { enter: () => calls.push('+' + id), exit: () => calls.push('-' + id) });
  }
  assert.equal(router.back(), false);
  assert.equal(router.go('main'), true);
  assert.equal(router.go('main'), false);
  router.go('settings');
  router.go('profile');
  assert.equal(router.back(), true);
  assert.equal(router.current, 'settings');
  assert.equal(router.back(), true);
  assert.equal(router.current, 'main');
  assert.equal(router.back(), false);
  assert.deepEqual(calls, ['+main', '-main', '+settings', '-settings', '+profile',
    '-profile', '+settings', '-settings', '+main']);
});

test('an invalid route and duplicate registration leave state and history intact', () => {
  const router = new MenuRouter();
  const screen = { enter() {}, exit() {} };
  router.register('main', screen).register('multiplayer', screen);
  router.go('main');
  router.go('multiplayer');
  assert.throws(() => router.go('missing'), /Unknown menu screen/);
  assert.throws(() => router.register('main', screen), /Duplicate menu screen/);
  assert.equal(router.current, 'multiplayer');
  router.back();
  assert.equal(router.current, 'main');
  assert.equal(router.back(), false);
});
