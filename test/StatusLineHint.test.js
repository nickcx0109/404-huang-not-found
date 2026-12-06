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

test('online status keeps the target it was built with', async () => {
  const { SnapshotStatus } = await import('../web/js/ui/hud/SnapshotStatus.js');
  const weapons = { predictedAmmo: ammo => ammo, reloading: false, specOf: () => null };
  const controller = { x: 0, z: 0, yaw: 0 };
  assert.equal(new SnapshotStatus(controller, weapons, car).target, car);
  assert.equal(new SnapshotStatus(controller, weapons).target, null);
});
