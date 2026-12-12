import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HealthWidget } from '../web/js/ui/hud/HealthWidget.js';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { SnapshotWriter } from '../server/game/SnapshotWriter.js';
import { pouncerWorld } from './support/pouncerWorld.js';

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

test('the HUD says in both languages that a teammate has to help while you are pinned', () => {
  const i18n = new I18n();
  const health = new HealthWidget(doc(), { i18n });
  health.sync({ health: 80, maxHealth: 100, down: false, pinned: false });
  assert.equal(health.pinLine.hidden, true);
  health.sync({ health: 70, maxHealth: 100, down: false, pinned: true });
  assert.equal(health.pinLine.hidden, false);
  assert.equal(health.pinLine.textContent, '被撲倒了！隊友快救你');
  assert.equal(health.el.classList.contains('is-pinned'), true);
  i18n.setLocale('en');
  assert.equal(health.pinLine.textContent, 'PINNED - TEAMMATES HELP');
  health.sync({ health: 70, maxHealth: 100, down: false, pinned: false });
  assert.equal(health.pinLine.hidden, true, 'freed');
  assert.equal(health.el.classList.contains('is-pinned'), false);
  assert.match(css, /\.hud-health__pin\[hidden\]/);
});

test('being down replaces the pinned line with the down line', () => {
  const health = new HealthWidget(doc(), { i18n: new I18n() });
  health.sync({ health: 0, maxHealth: 100, down: true, pinned: true });
  assert.equal(health.pinLine.hidden, true);
  assert.equal(health.downLine.hidden, false);
});

test('active downed players see the help input hint in the current language', () => {
  const i18n = new I18n();
  const health = new HealthWidget(doc(), { i18n });
  const status = { health: 0, maxHealth: 100, down: true, canMove: true };
  health.sync(status);
  assert.equal(health.helpLine.hidden, false);
  assert.equal(health.helpLine.textContent, '按左鍵呼救');
  i18n.setLocale('en');
  assert.equal(health.helpLine.textContent, 'Click to shout for help');
  health.sync({ ...status, canMove: false });
  assert.equal(health.helpLine.hidden, true);
  health.sync({ ...status, health: 40, down: false });
  assert.equal(health.helpLine.hidden, true);
});

test('PlayerStatus reads the local player\'s pin', () => {
  const player = { id: 'me', downed: false, pinned: true, position: { x: 0, y: 0, z: 0 }, controller: { yaw: 0 },
    damageable: { health: 90, maxHealth: 100, alive: true }, weapons: { current: null, weapons: [], index: -1 } };
  const session = { state: 'playing', wave: 1, canMove: true, context: { time: 0, enemies: [], players: [player] } };
  assert.equal(new PlayerStatus().read(session, 'me').pinned, true);
  player.pinned = false;
  assert.equal(new PlayerStatus().read(session, 'me').pinned, false);
  assert.equal(new PlayerStatus().pinned, false);
});

/** A running arena where the Pouncer has just caught p1, and the snapshot a client would get from it. */
function pinnedSnapshot() {
  const world = pouncerWorld({ players: [{ id: 'p1', x: 0, z: 0 }, { id: 'p2', x: -10, z: 0 }] });
  const pouncer = world.spawn(10, 0);
  world.until(() => pouncer.pose === 'pin', 5);
  const writer = new SnapshotWriter();
  const frame = writer.frame(world.session, { tick: 1, time: 100 });
  const message = parseServerMessage(JSON.stringify(writer.forViewer(frame, 0)));
  return { world, pouncer, message };
}

test('the server snapshot says who is pinned and what the Pouncer is doing, and the client parser keeps it', () => {
  const { message } = pinnedSnapshot();
  assert.ok(message, 'the client accepts the snapshot');
  const [p1, p2] = message.players;
  assert.equal(p1.pinned, true);
  assert.equal(p1.rooted, true);
  assert.equal(p2.pinned, undefined, 'only a pinned player carries the field');
  const [zombie] = message.enemies;
  assert.equal(zombie.type, 'pouncer');
  assert.equal(zombie.pose, 'pin');
  assert.equal(zombie.lift, undefined, 'on the ground: no lift field');
});

test('a Pouncer in the air carries its lift in the snapshot, and one walking carries neither field', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(12, 0);
  const writer = new SnapshotWriter();
  const walking = writer.frame(world.session, { tick: 1, time: 0 }).enemies[0];
  assert.equal('pose' in walking, false);
  assert.equal('lift' in walking, false);
  world.until(() => pouncer.pose === 'leap', 3);
  world.until(() => pouncer.lift > 0.3, 1);
  const flying = parseServerMessage(JSON.stringify(writer.forViewer(writer.frame(world.session, { tick: 2, time: 0 }), 0))).enemies[0];
  assert.equal(flying.pose, 'leap');
  assert.ok(flying.lift > 0.3);
});

test('the client cannot shoot while the server says it is pinned, and its HUD shows the pin', () => {
  const { message } = pinnedSnapshot();
  const view = new NetworkedSession({ you: 'p1', room: { t: 'room', code: 'AB2C', you: 'p1', level: 'ch2', state: 'playing',
    players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }] } });
  view.applySnapshot(message);
  assert.equal(view.canMove, true);
  assert.equal(view.canAct, false);
  assert.equal(view.rooted, true);
  const status = new SnapshotStatus({ x: 0, z: 0, yaw: 0 },
    { predictedAmmo: ammo => ammo, reloading: false, specOf: () => null }).read(view, 'p1');
  assert.equal(status.pinned, true);
  assert.equal(new SnapshotStatus({ x: 0, z: 0, yaw: 0 },
    { predictedAmmo: ammo => ammo, reloading: false, specOf: () => null }).read(view, 'p2').pinned, false);
});

test('a pinned client can act again once a snapshot says it is free', () => {
  const { world, pouncer, message } = pinnedSnapshot();
  const view = new NetworkedSession({ you: 'p1', room: { t: 'room', code: 'AB2C', you: 'p1', level: 'ch2', state: 'playing',
    players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }] } });
  view.applySnapshot(message);
  world.hurt(pouncer, 1000, 'p2');
  world.run(0.1);
  const writer = new SnapshotWriter();
  const free = parseServerMessage(JSON.stringify(writer.forViewer(writer.frame(world.session, { tick: 2, time: 200 }), 0)));
  view.applySnapshot(free);
  assert.equal(view.canAct, true);
  assert.equal(view.rooted, false);
});
