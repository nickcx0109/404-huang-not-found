import test from 'node:test';
import assert from 'node:assert/strict';
import { GameOverScreen } from '../web/js/ui/hud/GameOverScreen.js';
import { VictoryScreen } from '../web/js/ui/hud/VictoryScreen.js';
import { GameClearScreen } from '../web/js/ui/hud/GameClearScreen.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const node = {
    tag, hidden: false, textContent: '', type: '', className: '', children: [], attributes: {}, onclick: null, parentElement: null,
    style: { props: {}, setProperty(name, value) { this.props[name] = value; }, removeProperty(name) { delete this.props[name]; } },
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    appendChild(child) {
      child.parentElement?.children.splice(child.parentElement.children.indexOf(child), 1);
      node.children.push(child);
      child.parentElement = node;
      return child;
    },
    insertBefore(child, before) {
      child.parentElement?.children.splice(child.parentElement.children.indexOf(child), 1);
      node.children.splice(node.children.indexOf(before), 0, child);
      child.parentElement = node;
      return child;
    },
    setAttribute(name, value) { node.attributes[name] = value; },
    removeAttribute(name) { delete node.attributes[name]; },
    remove() {},
    focus() {},
  };
  return node;
}
const fakeDoc = () => ({ createElement: fakeNode, addEventListener() {}, removeEventListener() {} });
const all = node => [node, ...node.children.flatMap(all)];

const row = (extra = {}) => ({ id: 'p1', name: 'ANN', hero: null, you: true, kills: 12, revives: 2, downs: 1, weapon: 'rifle',
  score: 82, shots: 40, hits: 30, friendlyDamage: 0, rescued: 1, friendlyIncidents: 0, grade: 'A', ...extra });
const results = () => [row(), row({ id: 'p2', name: 'BO', you: false, score: 64, shots: 50, hits: 20, friendlyDamage: 37.5, rescued: 0, friendlyIncidents: 3, grade: 'C' }),
  row({ id: 'p3', name: 'CY', you: false, score: 55, shots: 0, hits: 0, friendlyDamage: 12, rescued: 2, friendlyIncidents: null, grade: 'D' })];
const status = (extra = {}) => Object.freeze({ state: 'game-over', wave: 3, kills: 25, finale: false, results: results(), ...extra });

/** The visible text of a details row: label, then each shown cell's value. */
const rowText = node => [node.children[0].textContent, ...node.children.slice(1).filter(cell => !cell.hidden).map(cell => cell.children[0].textContent)];
const detailRows = screen => screen.details.children.filter(child => child.className.startsWith('hud-detail-row'));

test('every result screen describes the comparison table, and nothing without the numbers', () => {
  const i18n = new I18n();
  for (const [Screen, extra] of [[VictoryScreen, { state: 'victory' }], [GameOverScreen, {}], [GameClearScreen, { state: 'victory', finale: true }]]) {
    const described = Screen.describe(status(extra), i18n);
    assert.equal(described.details.rows.length, 6, Screen.name);
    assert.equal(described.players.columns.length, 3, 'the per-player columns are still there');
    const bare = Screen.describe(status({ ...extra, results: results().map(({ id, name, you, kills, revives, downs, weapon }) => ({ id, name, you, kills, revives, downs, weapon })) }), i18n);
    assert.equal('details' in bare, false, Screen.name + ' with an old server keeps its old description');
    assert.ok(bare.players);
  }
});

test('the screen draws the table between the columns and the hint, one row per number, and rewrites it for another language', () => {
  const i18n = new I18n();
  const screen = new GameOverScreen(fakeDoc(), { i18n });
  assert.equal(screen.details.hidden, true);
  screen.sync(status());
  assert.equal(screen.details.hidden, false);
  const order = screen.panel.children;
  assert.ok(order.indexOf(screen.table) < order.indexOf(screen.details) && order.indexOf(screen.details) < order.indexOf(screen.hint));
  const rows = detailRows(screen);
  assert.equal(rows.length, 7, 'a head row and six number rows');
  assert.deepEqual(rowText(rows[0]), ['', 'ANN（你）', 'BO', 'CY', '全隊']);
  assert.deepEqual(rowText(rows[1]), ['分數', '82', '64', '55', '67']);
  assert.deepEqual(rowText(rows[2]), ['命中率', '75%', '40%', '\u2014', '56%']);
  assert.deepEqual(rowText(rows[3]), ['命中／射擊', '30/40', '20/50', '0/0', '50/90']);
  assert.deepEqual(rowText(rows[4]), ['對隊友傷害', '0', '37.5', '12', '49.5']);
  assert.deepEqual(rowText(rows[5]), ['誤擊隊友（次）', '0', '3', '\u2014', '\u2014']);
  assert.deepEqual(rowText(rows[6]), ['被救起（次）', '1', '0', '2', '3']);
  assert.equal(screen.details.style.props['--cols'], '4');
  const lit = rows[1].children.slice(1, 4).map(cell => cell.className);
  assert.ok(lit[0].includes('is-best') && !lit[1].includes('is-best'));
  assert.ok(rows[4].children[2].className.includes('is-worst'));
  assert.ok(rows[5].children[3].className.includes('is-unknown') && rows[5].children[3].attributes.title === '無資料');
  assert.ok(rows[2].children[3].attributes.title === '沒有開槍');
  assert.equal(rows[1].children[1].style.props['--fill'], '0.82');
  assert.equal(rows[5].children[3].style.props['--fill'], undefined, 'no bar for unknown');

  i18n.setLocale('en');
  const english = detailRows(screen);
  assert.deepEqual(rowText(english[0]), ['', 'ANN (You)', 'BO', 'CY', 'TEAM']);
  assert.deepEqual(rowText(english[5]), ['TEAM HITS', '0', '3', '\u2014', '\u2014']);
  assert.ok(rows[5].children[3].attributes.title === 'NO DATA');
  screen.dispose();
});

test('later updates reuse the same nodes, and a smaller team hides the extra cells', () => {
  const screen = new VictoryScreen(fakeDoc(), { i18n: new I18n() });
  screen.sync(status({ state: 'victory' }));
  const count = all(screen.el).length;
  screen.sync(status({ state: 'victory' }));
  assert.equal(all(screen.el).length, count);
  screen.sync(status({ state: 'victory', results: [row({ name: '', you: true })] }));
  const rows = detailRows(screen);
  assert.deepEqual(rowText(rows[0]), ['', '你']);
  assert.deepEqual(rowText(rows[1]), ['分數', '82']);
  assert.equal(screen.details.style.props['--cols'], '1');
  assert.equal(all(screen.el).length, count, 'hidden, not removed');
  screen.sync(status({ state: 'victory', results: [] }));
  assert.equal(screen.details.hidden, true);
  screen.dispose();
});

test('notes: how teammate hits are counted always, and what a dash means only when something is missing', () => {
  const screen = new GameOverScreen(fakeDoc(), { i18n: new I18n() });
  screen.sync(status());
  const notes = () => screen.details.children.filter(child => child.className === 'hud-detail-note' && !child.hidden).map(child => child.textContent);
  assert.equal(notes().length, 4);
  assert.ok(notes()[1].includes('1 秒'));
  assert.ok(notes()[2].includes('平均'));
  screen.sync(status({ results: [row(), row({ id: 'p2', you: false })] }));
  assert.equal(notes().length, 3, 'nothing missing, no note about dashes');
  screen.dispose();
});

test('the buttons and their keys are as before: restart is the focused one and both still emit', () => {
  const events = new EventBus();
  const screen = new GameOverScreen(fakeDoc(), { i18n: new I18n() });
  screen.bind(events);
  screen.sync(status());
  const seen = [];
  events.on(EVENTS.RESTART_REQUESTED, () => seen.push('restart'));
  events.on(EVENTS.MENU_REQUESTED, () => seen.push('menu'));
  screen.button.onclick();
  screen.menuButton.onclick();
  assert.deepEqual(seen, ['restart', 'menu']);
  assert.equal(screen.button.textContent, '重新開始');
  assert.equal(screen.menuButton.textContent, '回到主畫面');
  assert.ok(screen.el.className.includes('hud-result'));
  screen.dispose();
});
