import test from 'node:test';
import assert from 'node:assert/strict';
import { TeammateAlert } from '../web/js/views/outline/TeammateAlert.js';

test('TeammateAlert asks for help while a teammate is downed or pinned', () => {
  const alert = new TeammateAlert();
  assert.equal(alert.needsHelp({ downed: true, alive: false }), true, 'online: downed players are not alive');
  assert.equal(alert.needsHelp({ downed: true, alive: true }), true, 'single player poses stay alive');
  assert.equal(alert.needsHelp({ downed: false, pinned: true }), true);
  assert.equal(alert.needsHelp({ downed: true, pinned: true }), true);
});

test('TeammateAlert stays off for a standing, free teammate and once they are revived or freed', () => {
  const alert = new TeammateAlert();
  const record = { downed: true, alive: false };
  assert.equal(alert.needsHelp(record), true);
  Object.assign(record, { downed: false, alive: true });
  assert.equal(alert.needsHelp(record), false, 'revived');
  record.pinned = true;
  assert.equal(alert.needsHelp(record), true);
  delete record.pinned;
  assert.equal(alert.needsHelp(record), false, 'freed: snapshots drop `pinned` instead of sending false');
  assert.equal(alert.needsHelp({}), false);
  assert.equal(alert.needsHelp(null), false);
  assert.equal(alert.needsHelp(undefined), false);
});
