import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { StarterPistol } from '../web/js/weapons/StarterPistol.js';
import { Bat } from '../web/js/weapons/Bat.js';
import { Rifle } from '../web/js/weapons/Rifle.js';
import { LoadoutHolder } from '../web/js/weapons/LoadoutHolder.js';
import { WeaponCatalog } from '../web/js/pickups/WeaponCatalog.js';
import { WeaponPickup } from '../web/js/pickups/WeaponPickup.js';
import { PickupField } from '../web/js/pickups/PickupField.js';
import { AmmoCrate } from '../web/js/pickups/AmmoCrate.js';
import { AmmoCrateField } from '../web/js/pickups/AmmoCrateField.js';
import { PickupInteraction } from '../web/js/pickups/PickupInteraction.js';
import { ReviveInteraction } from '../web/js/pickups/ReviveInteraction.js';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';
import { PromptWidget } from '../web/js/ui/hud/PromptWidget.js';
import { I18n } from '../web/js/i18n/I18n.js';

// Just enough of the DOM for one widget: nodes remember what was set on them.
function fakeNode() {
  const classes = new Set();
  return {
    textContent: '', style: { setProperty() {} },
    classList: {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); },
    },
    appendChild: child => child,
    remove() {},
  };
}

function setup() {
  const events = new EventBus();
  const player = new CombatPlayer('p1', { x: 0, z: 0 }, events, new LoadoutHolder('p1', events));
  player.weapons.add(new StarterPistol());
  player.weapons.add(new Bat());
  player.weapons.inSlot('sidearm').ammo = 2;
  const catalog = new WeaponCatalog().register('rifle', { create: () => new Rifle(), name: 'RIFLE' });
  const weaponPickups = new PickupField(catalog, [new WeaponPickup('gun', { x: 0, z: 0 }, new Rifle(), 1.2)]);
  const ammoCrates = new AmmoCrateField([new AmmoCrate('box', { x: 0, z: 0 }, { radius: 1.2, cooldownSeconds: 60 })]);
  const session = { state: 'playing', wave: 1, canMove: true,
    pickups: new PickupInteraction({ weaponPickups, ammoCrates }),
    context: { time: 0, players: [player], enemies: [] } };
  const i18n = new I18n();
  const prompt = new PromptWidget({ createElement: fakeNode }, { i18n });
  const status = new PlayerStatus();
  const show = () => { prompt.sync(status.read(session, 'p1')); return prompt.text.textContent; };
  return { events, player, session, weaponPickups, i18n, prompt, show };
}

test('The pickup prompt names a ground weapon in the current language', () => {
  const { i18n, prompt, show } = setup();
  assert.equal(show(), 'E  拾取 步槍');
  i18n.setLocale('en');
  assert.equal(prompt.text.textContent, 'E  PICK UP RIFLE', 'English stays as it was');
  prompt.dispose();
});

test('An ammo box or a downed teammate does not keep the name of the gun offered before', () => {
  const { events, player, session, weaponPickups, prompt, show } = setup();
  assert.equal(show(), 'E  拾取 步槍');
  weaponPickups.take(player, { events, time: 0 });
  assert.equal(show(), 'E  補充 彈藥');

  const mate = { id: 'p2', name: 'Mako', downed: true, position: { x: 0.5, z: 0 }, damageable: { alive: true } };
  session.pickups = null;
  session.revives = new ReviveInteraction([player, mate]);
  assert.match(show(), /Mako$/);
  prompt.dispose();
});

test('The pickup line comes back when a prompt shown over it is taken down', () => {
  const { prompt, show } = setup();
  assert.equal(show(), 'E  拾取 步槍');
  // Another part of the game shows its own line (for example 「先救起倒地的隊友」) and takes it down again.
  prompt.show({ id: 'revive-first', text: 'REVIVE FIRST' });
  assert.equal(show(), 'REVIVE FIRST', 'the pickup words did not change, so the other line stays');
  prompt.show({ id: 'revive-first', text: null });
  assert.equal(prompt.el.classList.contains('is-on'), false);
  assert.equal(show(), 'E  拾取 步槍');
  assert.equal(prompt.el.classList.contains('is-on'), true, 'the player still stands at the gun');
  prompt.dispose();
});

test('A language key without a translation falls back to the name that came with it', () => {
  const prompt = new PromptWidget({ createElement: fakeNode }, { i18n: new I18n() });
  prompt.sync({ action: null, pickup: 'RAILGUN', pickupKey: 'item.railgun', pickupVerb: 'PICK UP', pickupSwap: false, pickupNote: null });
  assert.equal(prompt.text.textContent, 'E  拾取 RAILGUN');
  prompt.dispose();
});
