import test from 'node:test';
import assert from 'node:assert/strict';
import { ControlsSheet } from '../web/js/ui/hud/menu/ControlsSheet.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const node = {
    tag, className: '', textContent: '', children: [], tabIndex: 0, focused: 0,
    appendChild(child) { node.children.push(child); return child; },
    focus() { node.focused++; },
  };
  return node;
}
const fakeDoc = () => ({ createElement: fakeNode });
const walk = node => [node, ...node.children.flatMap(walk)];

test('the sheet has a title and one row per key, with kbd caps', () => {
  const sheet = new ControlsSheet(fakeDoc(), undefined, { i18n: new I18n() });
  assert.equal(sheet.el.className, 'hud-controls-sheet');
  const [title, ...rows] = sheet.el.children;
  assert.equal(title.tag, 'h2');
  assert.equal(title.textContent, '按鍵一覽');
  assert.equal(rows.length, 17, 'G81 added T and V');
  const caps = rows[0].children[0].children;
  assert.deepEqual(caps.map(cap => cap.tag), ['kbd', 'kbd']);
  assert.deepEqual(caps.map(cap => cap.textContent), ['W A S D', '↑ ↓ ← →']);
  assert.equal(rows[0].children[1].textContent, '移動');
});

test('it follows the language and takes no focus', () => {
  const i18n = new I18n();
  const sheet = new ControlsSheet(fakeDoc(), undefined, { i18n });
  i18n.setLocale('en');
  sheet.retranslate();
  assert.equal(sheet.el.children[0].textContent, 'Key Bindings');
  assert.match(sheet.el.children[5].children[1].textContent, /^Fire, swing/);
  for (const node of walk(sheet.el)) {
    assert.ok(node.tabIndex <= 0, 'no positive tabIndex');
    assert.ok(!['button', 'input'].includes(node.tag));
    assert.equal(node.focused, 0);
  }
  assert.doesNotThrow(() => sheet.dispose());
});
