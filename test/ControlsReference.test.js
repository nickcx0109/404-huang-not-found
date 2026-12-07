import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ControlsReference, CONTROL_ROWS } from '../web/js/ui/hud/logic/ControlsReference.js';
import { zhTW } from '../web/js/i18n/locales/zh-TW.js';
import { en } from '../web/js/i18n/locales/en.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { LOADOUT_SLOTS } from '../web/js/weapons/LoadoutHolder.js';
import { allowsGameplayKey } from '../web/js/gameplayKeyPolicy.js';

const source = path => readFileSync(new URL(`../web/js/${path}`, import.meta.url), 'utf8');

test('the sheet lists these rows, in this order', () => {
  assert.deepEqual(ControlsReference.standard().rows().map(row => row.id),
    ['move', 'look', 'sprint', 'jump', 'fire', 'secondary', 'reload', 'interact', 'holdInteract', 'slots', 'cycle', 'throw', 'flashlight', 'squadOrder', 'squadAddressee', 'squadPoint', 'menu']);
  assert.ok(Object.isFrozen(CONTROL_ROWS));
});

test('every row key exists in both locales', () => {
  for (const dict of [zhTW, en]) {
    for (const row of CONTROL_ROWS) {
      for (const key of [row.labelKey, ...row.capKeys]) assert.ok(dict[key], `missing ${key}`);
    }
  }
});

test('describe gives translated words with no key left over', () => {
  const rows = ControlsReference.standard().describe(new I18n());
  assert.equal(rows.length, 17);
  assert.deepEqual(rows[0], { id: 'move', caps: ['W A S D', '↑ ↓ ← →'], label: '移動' });
  for (const row of rows) {
    for (const text of [row.label, ...row.caps]) assert.ok(!text.startsWith('controls.'), text);
  }
});

test('the rows still match the input code', () => {
  const controller = source('PlayerController.js');
  for (const text of ["KeyW: 'forward'", "ArrowUp: 'forward'", "ShiftLeft: 'sprint'", "Space: 'jump'"]) assert.ok(controller.includes(text), text);
  const combat = source('player/PlayerCombat.js');
  for (const text of ["'KeyR'", "'KeyE'", 'Digit[1-9]', 'event.button === 2', "'wheel'"]) assert.ok(combat.includes(text), text);
  assert.ok(source('player/SquadOrderKey.js').includes("'KeyG'"), 'G is the squad order key');
  assert.ok(source('player/SquadOrderKey.js').includes("'KeyT'"), 'T chooses who the next order is for (G81)');
  assert.ok(source('player/SquadOrderKey.js').includes("'KeyV'"), 'V is go there / pick that up (G81)');
});

test('the squad keys T and V are bound by nothing else in the game (G81)', () => {
  const others = ['PlayerController.js', 'player/PlayerCombat.js', 'App.js', 'gameplayKeyPolicy.js', 'level/installLevelFlow.js',
    'play/installGameplay.js'];
  for (const file of others) {
    const text = source(file);
    for (const code of ["'KeyT'", "'KeyV'", 'KeyT:', 'KeyV:']) assert.ok(!text.includes(code), `${file} uses ${code}`);
  }
  for (const code of ['KeyT', 'KeyV']) {
    assert.equal(allowsGameplayKey(code, { play: true, debug: true, pointerLocked: true }), false, `${code} is not a page key`);
  }
  assert.equal(LOADOUT_SLOTS.length, 7);
  assert.equal(LOADOUT_SLOTS[4], 'throwable');
  assert.equal(allowsGameplayKey('KeyF', { play: true, debug: false, pointerLocked: true }), true);
});

test('no row mentions the debug-only KeyB or a bookmark', () => {
  const text = JSON.stringify(ControlsReference.standard().describe(new I18n())) + JSON.stringify(CONTROL_ROWS);
  assert.ok(!/KeyB|書籤|bookmark/i.test(text));
  const english = new I18n({ locale: 'en' });
  assert.ok(!/KeyB|bookmark/i.test(JSON.stringify(ControlsReference.standard().describe(english))));
});
