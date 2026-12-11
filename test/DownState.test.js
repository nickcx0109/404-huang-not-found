import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HealthWidget } from '../web/js/ui/hud/HealthWidget.js';
import { TeamWidget } from '../web/js/ui/hud/TeamWidget.js';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';
import { I18n } from '../web/js/i18n/I18n.js';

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

test('being down is said in words with a mark, for you and for a teammate', () => {
  const i18n = new I18n();
  const health = new HealthWidget(doc(), { i18n });
  health.sync({ health: 80, maxHealth: 100, down: false });
  assert.equal(health.downLine.hidden, true);
  health.sync({ health: 20, maxHealth: 100, down: true });
  assert.equal(health.downLine.hidden, false);
  assert.equal(health.downLine.textContent, '倒地　等隊友救援');
  assert.match(health.downLine.className, /\bhud-down\b/, 'the wedge mark comes with the words');
  assert.equal(health.el.classList.contains('is-down'), true);
  i18n.setLocale('en');
  assert.equal(health.downLine.textContent, 'DOWN  WAIT FOR A TEAMMATE');
  health.sync({ health: 40, maxHealth: 100, down: false });
  assert.equal(health.downLine.hidden, true, 'back on your feet');

  const team = new TeamWidget(doc(), { i18n });
  team.sync({ mates: [{ id: 'p2', name: 'BO', health: 0, maxHealth: 100, down: true, healing: false, hero: null }] });
  assert.match(team.rows[0].state.className, /\bhud-down\b/);
  assert.equal(team.rows[0].state.textContent, 'DOWN');
  assert.equal(team.rows[0].el.classList.contains('is-down'), true);
  assert.match(css, /\.hud-down::before \{[^}]*border-top: [^;]* var\(--fresh\)/, 'the mark is drawn in the danger red');
});

test('PlayerStatus says when the local player is down', () => {
  const player = { id: 'me', downed: true, position: { x: 0, y: 0, z: 0 }, controller: { yaw: 0 },
    damageable: { health: 5, maxHealth: 100, alive: true }, weapons: { current: null, weapons: [], index: -1 } };
  const session = { state: 'playing', wave: 1, canMove: true, context: { time: 0, enemies: [], players: [player] } };
  assert.equal(new PlayerStatus().read(session, 'me').down, true);
  player.downed = false;
  assert.equal(new PlayerStatus().read(session, 'me').down, false);
  assert.equal(new PlayerStatus().down, false);
});

test('online, your own health carries the face of the hero you picked', () => {
  const health = new HealthWidget(doc(), { i18n: new I18n() });
  health.sync({ health: 80, maxHealth: 100, down: false, hero: null });
  assert.equal(health.face.hidden, true, 'single player: no face');
  health.sync({ health: 80, maxHealth: 100, down: false, hero: 'B' });
  assert.equal(health.face.hidden, false);
  assert.match(health.face.innerHTML, /<img src="assets\/ui\/hero-b\.png"/, 'the portrait of the hero picked, as for teammates');
  assert.equal(health.el.classList.contains('has-hero'), true);
  health.sync({ health: 80, maxHealth: 100, down: false, hero: 'no-such-hero' });
  assert.equal(health.face.hidden, true);
  assert.equal(new PlayerStatus().hero, null);
});
