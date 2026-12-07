import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** A server path and the web/js path it re-exports (G70: the browser cannot load server/). */
const MOVED = [
  ['server/game/BotSquad.js', 'web/js/bots/BotSquad.js'],
  ['server/game/RemoteController.js', 'web/js/seat/RemoteController.js'],
  ['server/game/MoveBudget.js', 'web/js/seat/MoveBudget.js'],
  ['server/game/FeetCheck.js', 'web/js/seat/FeetCheck.js'],
  ['server/game/actions/ActionRegistry.js', 'web/js/seat/actions/ActionRegistry.js'],
  ['server/game/actions/ActionHandlers.js', 'web/js/seat/actions/ActionHandlers.js'],
  ['server/game/actions/InteractAction.js', 'web/js/seat/actions/InteractAction.js'],
];
const root = new URL('../', import.meta.url);

for (const [oldPath, newPath] of MOVED) {
  test(`${oldPath} re-exports ${newPath}`, async () => {
    const [old, moved] = await Promise.all([import(new URL(oldPath, root)), import(new URL(newPath, root))]);
    const names = Object.keys(moved);
    assert.ok(names.length > 0);
    assert.deepEqual(Object.keys(old).sort(), names.sort());
    for (const name of names) assert.equal(old[name], moved[name], name);
  });
}

function sources(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return path.endsWith('.js') ? [path] : [];
  });
}

test('nothing under web/js imports server/ (the deployed server only serves web/ and art/)', () => {
  const pattern = /from\s+['"][^'"]*\/server\/|import\(\s*['"][^'"]*\/server\//;
  const offenders = sources(fileURLToPath(new URL('web/js', root))).filter(file => pattern.test(readFileSync(file, 'utf8')));
  assert.deepEqual(offenders, []);
});
