import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';

test('PlayerStatus copies plain numbers out of the session', () => {
  const weapon = { ammo: 5, magazine: 12, reserve: 20, reloading: false };
  const player = { id: 'p1', position: { x: 3, y: 0, z: -4 }, controller: { yaw: 0.5 },
    damageable: { health: 75, maxHealth: 100 }, weapons: { current: weapon } };
  const session = { state: 'wave-break', wave: 2, kills: 17, canRestart: false, canMove: true, breakEndsAt: 13.2,
    context: { time: 10, players: [player],
      enemies: [{ id: 'z1', position: { x: 1, y: 0, z: 2 } }, { id: 'z2', position: { x: -5, y: 0, z: 0 } }] } };
  const status = new PlayerStatus();
  assert.equal(status.read(session, 'p1'), status);
  assert.deepEqual({ ...status }, { health: 75, maxHealth: 100, down: false, pinned: false, stamina: 1, staminaLocked: false, sprinting: false, hero: null, armed: true, ammo: 5, magazine: 12, reserve: 20,
    reloading: false, pickup: null, pickupKey: null, pickupSwap: false, pickupFull: false, pickupVerb: null, pickupNote: null,
    action: null, actionKey: null, actionName: null, actionProgress: 0, slots: [], selected: -1,
    state: 'wave-break', wave: 2, enemies: 2, breakSeconds: 4, canMove: true,
    canRestart: false, kills: 17, goal: 'SURVIVE THE WAVES', objective: null, statusLine: null, target: null, tally: null, carrying: null, gauge: null, access: null, finale: false, continues: false, cornerGoal: null,
    x: 3, z: -4, yaw: 0.5, threats: [{ id: 'z1', x: 1, z: 2 }, { id: 'z2', x: -5, z: 0 }], mates: [], pinnedMates: [], results: [] });

  player.weapons.current = null;
  session.state = 'playing';
  status.read(session, 'p1');
  assert.equal(status.armed, false);
  assert.equal(status.ammo, 0);
  assert.equal(status.breakSeconds, 0);

  const kept = status.threats[0];
  session.context.enemies.pop();
  status.read(session, 'p1');
  assert.equal(status.threats.length, 1);
  assert.equal(status.threats[0], kept, 'records are reused, not rebuilt every frame');
});

test('PlayerStatus lists the other players as teammates', () => {
  const body = (id, health, extra = {}) => ({ id, position: { x: 0, y: 0, z: 0 }, damageable: { health, maxHealth: 100 },
    weapons: { current: null }, ...extra });
  const session = { state: 'playing', wave: 1, canMove: true,
    context: { time: 0, enemies: [], players: [body('p1', 100), body('p2', 40, { name: 'Mako' }), body('p3', 0, { downed: true })] } };
  const status = new PlayerStatus().read(session, 'p2');
  assert.equal(status.health, 40);
  assert.deepEqual(status.mates, [
    { id: 'p1', name: 'P1', health: 100, maxHealth: 100, down: false, pinned: false, healing: false, hero: null, order: null, addressed: false },
    { id: 'p3', name: 'P3', health: 0, maxHealth: 100, down: true, pinned: false, healing: false, hero: null, order: null, addressed: false },
  ]);

  session.context.players[2].downed = false;
  session.context.players.shift();
  status.read(session, 'p2');
  assert.deepEqual(status.mates, [{ id: 'p3', name: 'P3', health: 0, maxHealth: 100, down: false, pinned: false, healing: false, hero: null, order: null, addressed: false }]);
});

test('PlayerStatus copies the objective gauge, or null without one or without an objective', () => {
  const player = { id: 'p1', position: { x: 0, y: 0, z: 0 }, damageable: { health: 100, maxHealth: 100 }, weapons: { current: null } };
  const session = { state: 'playing', wave: 1, canMove: true, context: { time: 0, enemies: [], players: [player] } };
  const status = new PlayerStatus();
  assert.equal(status.gauge, null);
  assert.equal(status.read(session, 'p1').gauge, null, 'no objective at all');
  session.objective = { goal: 'SURVIVE', gauge: null };
  assert.equal(status.read(session, 'p1').gauge, null, 'an objective without a boss');
  session.objective = { goal: 'KILL', get gauge() { return { label: 'boss.name', value: 420, max: 1000, phase: 2 }; } };
  assert.deepEqual(status.read(session, 'p1').gauge, { label: 'boss.name', value: 420, max: 1000, phase: 2 });
  session.objective = { goal: 'OLD' };
  assert.equal(status.read(session, 'p1').gauge, null, 'an objective class that predates the gauge hook');
});

test('PlayerStatus says whether winning this level finishes the story (Objective.finale)', () => {
  const player = { id: 'p1', position: { x: 0, y: 0, z: 0 }, damageable: { health: 100, maxHealth: 100 }, weapons: { current: null } };
  const session = { state: 'victory', wave: 0, canMove: false, context: { time: 0, enemies: [], players: [player] } };
  const status = new PlayerStatus();
  assert.equal(status.finale, false);
  assert.equal(status.read(session, 'p1').finale, false, 'no objective at all');
  session.objective = { goal: 'OLD' };
  assert.equal(status.read(session, 'p1').finale, false, 'an objective class that predates the hook');
  session.objective = { goal: 'KILL', finale: true };
  assert.equal(status.read(session, 'p1').finale, true);
});

test('PlayerStatus copies the access status of the objective, null without one', () => {
  const player = { id: 'p1', position: { x: 0, y: 0, z: 0 }, damageable: { health: 100, maxHealth: 100 }, weapons: { current: null } };
  const session = { state: 'playing', wave: 1, canMove: true, context: { time: 0, enemies: [], players: [player] } };
  const status = new PlayerStatus();
  assert.equal(status.read(session, 'p1').access, null);
  session.objective = { accessStatus: { keycard: true, open: false } };
  assert.deepEqual(status.read(session, 'p1').access, { keycard: true, open: false });
});

test('PlayerStatus.results is empty while playing and lists every player once the run has ended', () => {
  const mine = { id: 'p1', name: undefined, position: { x: 0, z: 0 }, damageable: { health: 1, maxHealth: 1 }, weapons: {} };
  const mate = { id: 'p2', name: 'Bo', position: { x: 0, z: 0 }, damageable: { health: 1, maxHealth: 1 }, weapons: {} };
  const rows = [
    { id: 'p1', kills: 4, revives: 1, downs: 0, weapon: 'rifle' },
    { id: 'p2', kills: 2, revives: 0, downs: 3, weapon: null },
  ];
  const session = { state: 'playing', wave: 1, kills: 6, results: rows, context: { time: 0, players: [mine, mate], enemies: [] } };
  const status = new PlayerStatus();
  status.read(session, 'p1');
  assert.deepEqual(status.results, []);
  session.state = 'victory';
  status.read(session, 'p1');
  assert.deepEqual(status.results, [
    { id: 'p1', kills: 4, revives: 1, downs: 0, weapon: 'rifle', name: '', hero: null, you: true },
    { id: 'p2', kills: 2, revives: 0, downs: 3, weapon: null, name: 'BO', hero: null, you: false },
  ]);
  session.state = 'game-over';
  session.results = undefined;
  status.read(session, 'p1');
  assert.deepEqual(status.results, [], 'a session without stats gives no columns');
  session.state = 'lobby';
  session.results = rows;
  status.read(session, 'p1');
  assert.deepEqual(status.results, []);
});

test('PlayerStatus reads the hero the single-player setup gave each player (G73)', () => {
  const make = (id, name, hero) => ({ id, name, hero, position: { x: 0, z: 0 }, damageable: { health: 1, maxHealth: 1 }, weapons: {} });
  const mine = make('p1', undefined, 'B');
  const mate = make('p2', 'Ai', 'A');
  const rows = [{ id: 'p1', kills: 1, revives: 0, downs: 0, weapon: null }, { id: 'p2', kills: 0, revives: 0, downs: 0, weapon: null }];
  const session = { state: 'playing', wave: 1, kills: 0, results: rows, context: { time: 0, players: [mine, mate], enemies: [] } };
  const status = new PlayerStatus();
  status.read(session, 'p1');
  assert.equal(status.hero, 'B');
  assert.equal(status.mates[0].hero, 'A');
  session.state = 'victory';
  status.read(session, 'p1');
  assert.deepEqual(status.results.map(row => row.hero), ['B', 'A']);
  // nobody tagged (never chose a hero, or a server's player): all null, as before
  delete mine.hero;
  delete mate.hero;
  status.read(session, 'p1');
  assert.equal(status.hero, null);
  assert.equal(status.mates[0].hero, null);
  assert.deepEqual(status.results.map(row => row.hero), [null, null]);
});
