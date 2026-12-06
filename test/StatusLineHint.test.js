import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { I18n } from '../web/js/i18n/I18n.js';
import { ReachObjective } from '../web/js/game/objectives/ReachObjective.js';
import { BoardObjective } from '../web/js/game/objectives/BoardObjective.js';
import { EndlessObjective } from '../web/js/game/objectives/EndlessObjective.js';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';
import { StatusLine } from '../web/js/ui/hud/StatusLine.js';

const car = { id: 'car', type: 'objective', x: 0, z: -100, r: 2.5 };
const level = { markersOfType: type => (type === 'objective' ? [car] : []) };
const play = (extra = {}) => ({ state: 'playing', canRestart: false, statusLine: 'status.findCar', target: car, x: 0, z: 0, yaw: 0, ...extra });
const zh = () => { const i18n = new I18n({ locale: 'zh-TW' }); return i18n; };

test('a reach objective points to its marker, others to nothing', () => {
  assert.equal(new ReachObjective({ marker: 'car' }).hintTarget(level), car);
  assert.equal(new BoardObjective({ marker: 'car' }).hintTarget(level), car);
  assert.equal(new ReachObjective().hintTarget(level), null);
  assert.equal(new EndlessObjective().hintTarget(level), null);
});

test('an objective\'s focus is the id of the marker it points at', () => {
  assert.equal(new EndlessObjective().focus, null);
  assert.equal(new EndlessObjective().hintTarget(level), null);
  assert.equal(new ReachObjective({ marker: 'car' }).focus, 'car');
  assert.equal(new ReachObjective().focus, null);
});

test('PlayerStatus copies the objective\'s target from the session', () => {
  const objective = new BoardObjective({ marker: 'car', line: 'status.findCar' });
  const session = { context: { level, players: [], enemies: [], time: 0 }, objective, state: 'playing' };
  const status = new PlayerStatus();
  status.read(session, 'me');
  assert.equal(status.target, car);
  assert.equal(status.statusLine, 'status.findCar');
  status.read({ ...session, objective: new EndlessObjective() }, 'me');
  assert.equal(status.target, null);
});

test('the status line adds distance and direction while the car is away', () => {
  assert.equal(StatusLine.describe(play(), zh()), '找到裝甲車：100 公尺 ↑');
  assert.equal(StatusLine.describe(play({ yaw: Math.PI / 2 }), new I18n({ locale: 'en' })), 'FIND THE ARMORED CAR: 100 m →');
});

test('the go-upstairs line gets a distance and direction like the others', () => {
  const stairs = { id: 'to_ch3_2f', x: 0, z: -12, r: 0.8 };
  assert.equal(StatusLine.describe(play({ statusLine: 'status.keycard.upstairs', target: stairs }), zh()), '上二樓找權限卡：12 公尺 ↑');
  assert.ok(StatusLine.describe(play({ statusLine: 'status.elevator.upstairs', target: stairs }), zh()).startsWith('上二樓搭電梯：'));
});

test('the status line stays plain with no target or standing at the car', () => {
  assert.equal(StatusLine.describe(play({ target: null }), zh()), '找到裝甲車');
  assert.equal(StatusLine.describe(play({ z: -99 }), zh()), '找到裝甲車');
  assert.equal(StatusLine.describe(play({ statusLine: null }), zh()), '');
});

test('chapter 1 ends at a marker the status line can point to', async () => {
  const data = JSON.parse(await readFile(new URL('../web/levels/ch1.json', import.meta.url), 'utf8'));
  const objective = new BoardObjective(data.objective);
  const target = objective.hintTarget({ markersOfType: type => data.markers.filter(marker => marker.type === type) });
  assert.equal(target.id, 'car');
  assert.ok(StatusLine.describe(play({ target, x: 0, z: 0 }), zh()).startsWith('找到裝甲車：'));
});

const online = async () => {
  const { SnapshotStatus } = await import('../web/js/ui/hud/SnapshotStatus.js');
  const { NetworkedSession } = await import('../web/js/net/NetworkedSession.js');
  const weapons = { predictedAmmo: ammo => ammo, reloading: false, specOf: () => null };
  const room = { t: 'room', code: 'AB2C', you: 'p1', level: 'ch3', state: 'playing', players: [{ id: 'p1', name: 'Ann' }] };
  const base = { t: 'snapshot', tick: 1, time: 1000, state: 'playing', players: [], enemies: [] };
  const status = (target, lvl) => new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, weapons, target, lvl);
  const view = (extra = {}) => {
    const session = new NetworkedSession({ you: 'p1', room });
    session.applySnapshot({ ...base, ...extra });
    return session;
  };
  return { status, view };
};

test('online status keeps the target it was built with when the snapshot has no focus', async () => {
  const { status, view } = await online();
  assert.equal(status(car).target, car);
  assert.equal(status(null).target, null);
  assert.equal(status(car).read(view()).target, car);
});

test('online status points at the level marker the snapshot focus names, looked up once', async () => {
  const { status, view } = await online();
  const card = { id: 'card', x: 3, z: 4, r: 0.5 };
  let lookups = 0;
  const markers = [{ id: 'other', x: 0, z: 0, r: 1 }, card];
  const spy = { markers: new Proxy(markers, { get: (list, key) => (key === 'find' ? (...args) => { lookups++; return list.find(...args); } : list[key]) }) };
  const hud = status(car, spy);
  assert.equal(hud.read(view({ focus: 'card' })).target, card);
  assert.equal(hud.read(view({ focus: 'card' })).target, card);
  assert.equal(lookups, 1);
  assert.equal(hud.read(view({ focus: null })).target, null, 'null focus beats the constructor target');
  assert.equal(hud.read(view({ focus: 'nowhere' })).target, null);
  assert.equal(hud.read(view()).target, car, 'a snapshot without focus falls back to the constructor target');
});
