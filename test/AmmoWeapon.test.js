import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AmmoWidget } from '../web/js/ui/hud/AmmoWidget.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';

function fakeNode(tag) {
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', children: [], attributes: {}, vars: {},
    style: { setProperty: (name, value) => { node.vars[name] = value; }, transform: '' },
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener() {},
    remove() {},
  };
  return node;
}
const doc = () => ({ createElement: fakeNode });
const css = readFileSync(fileURLToPath(new URL('../web/css/hud.css', import.meta.url)), 'utf8');

test('the weapon in hand is drawn over the ammunition, and stays when it uses no rounds', () => {
  const widget = new AmmoWidget(doc(), { i18n: new I18n() });
  const status = extra => ({ armed: true, ammo: 12, magazine: 12, reserve: 60, reloading: false,
    slots: [{ id: 'rifle' }, { id: 'pistol' }, { id: 'bat' }], selected: 1, ...extra });
  assert.equal(AmmoWidget.inHand(status()), 'pistol');
  assert.equal(AmmoWidget.inHand({ slots: [], selected: -1 }), null);
  widget.sync(status());
  assert.equal(widget.weapon.classList.contains('hud-inventory__icon--pistol'), true, 'the inventory\'s outline of the item');
  assert.equal(widget.weapon.textContent, 'PISTOL', 'named in type where there is no outline');
  assert.equal(widget.weapon.hidden, false);
  widget.sync(status({ selected: 2, armed: false }));
  assert.equal(widget.weapon.classList.contains('hud-inventory__icon--pistol'), false);
  assert.equal(widget.weapon.classList.contains('hud-inventory__icon--bat'), true);
  assert.equal(widget.el.classList.contains('is-unarmed'), true, 'the counters go, the outline stays');
  assert.match(css, /\.hud-ammo\.is-unarmed \.hud-ammo__count,/);
  assert.doesNotMatch(css, /\.hud-ammo\.is-unarmed \{\s*visibility: hidden/);
  widget.sync(status({ selected: -1, armed: false }));
  assert.equal(widget.weapon.hidden, true, 'empty hands, nothing drawn');
});

test('the refill flash shows for a finished or trigger-cut reload, not for one cancelled by going down', () => {
  const widget = new AmmoWidget(doc(), { i18n: new I18n() });
  const events = new EventBus();
  widget.bind(events, 'p1');
  const refilling = () => widget.el.classList.contains('is-refilling');
  const reload = extra => events.emit(EVENTS.WEAPON_RELOADED, { ownerId: 'p1', weaponId: 'pistol', ...extra });
  const clear = () => widget.tick(5);
  reload({ interrupted: true, cancelled: true });
  assert.equal(refilling(), false);
  reload({});
  assert.equal(refilling(), true);
  clear();
  assert.equal(refilling(), false);
  reload({ interrupted: true });
  assert.equal(refilling(), true, 'a shotgun reload cut by the trigger behaves as before');
  clear();
  reload({ ownerId: 'p2' });
  assert.equal(refilling(), false, 'someone else\'s reload');
});
