import test from 'node:test';
import assert from 'node:assert/strict';
import { GameClearScreen } from '../web/js/ui/hud/GameClearScreen.js';
import { VictoryScreen } from '../web/js/ui/hud/VictoryScreen.js';
import { GameOverScreen } from '../web/js/ui/hud/GameOverScreen.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const node = {
    tag, hidden: false, textContent: '', type: '', className: '', children: [], attributes: {}, onclick: null,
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
    remove() {},
    focus() {},
  };
  return node;
}
const fakeDoc = () => ({ createElement: fakeNode, addEventListener() {}, removeEventListener() {} });

const row = (extra = {}) => ({ id: 'p1', name: 'ANN', hero: 'A', you: true, kills: 12, revives: 2, downs: 1, weapon: 'rifle', ...extra });
const team = [row(), row({ id: 'p2', name: 'BO', hero: 'B', you: false, kills: 9, revives: 0, downs: 3, weapon: 'bat' }),
  row({ id: 'p3', name: 'CY', hero: 'C', you: false, kills: 4, revives: 3, downs: 0, weapon: null })];
const status = (extra = {}) => Object.freeze({ state: 'victory', wave: 3, kills: 25, finale: false, results: team, ...extra });

/** What a column shows, as plain text: [title, [label value, ...]]. */
const textOf = column => [column.children[0].textContent, column.children.slice(2).map(r => r.children.map(c => c.textContent).join(' '))];

test('the result screens put the players\' columns in their description, and nothing extra without results', () => {
  const zh = new I18n();
  for (const [Screen, extra] of [[VictoryScreen, {}], [GameOverScreen, { state: 'game-over' }], [GameClearScreen, { finale: true }]]) {
    const described = Screen.describe(status(extra), zh);
    assert.equal(described.players.columns.length, 3, Screen.name);
    assert.deepEqual(described.players.labels, ['擊殺', '救起隊友', '倒地', '最常用武器']);
    assert.equal(described.title.length > 0, true);
    const bare = Screen.describe(status({ ...extra, results: [] }), zh);
    assert.equal('players' in bare, false, Screen.name + ' without results keeps its old description');
    assert.equal(Screen.describe({ state: 'victory', wave: 1, kills: 1, finale: extra.finale === true, ...extra }, zh).players, undefined);
  }
});

test('a result screen shows one column per player and rewrites them in the other language', () => {
  const i18n = new I18n();
  const screen = new VictoryScreen(fakeDoc(), { i18n });
  assert.equal(screen.table.hidden, true);
  screen.sync(status());
  assert.equal(screen.table.hidden, false);
  assert.equal(screen.table.children.length, 3);
  assert.deepEqual(textOf(screen.table.children[0]), ['ANN · A（你）', ['擊殺 12', '救起隊友 2', '倒地 1', '最常用武器 步槍']]);
  assert.deepEqual(textOf(screen.table.children[1]), ['BO · B', ['擊殺 9', '救起隊友 0', '倒地 3', '最常用武器 球棒']]);
  assert.deepEqual(textOf(screen.table.children[2]).at(1).at(3), '最常用武器 -');
  const order = screen.panel.children;
  assert.ok(order.indexOf(screen.summary) < order.indexOf(screen.table) && order.indexOf(screen.table) < order.indexOf(screen.hint),
    'between the summary and the hint');
  i18n.setLocale('en');
  assert.deepEqual(textOf(screen.table.children[0]), ['ANN · A (You)', ['KILLS 12', 'REVIVES 2', 'DOWNED 1', 'MAIN WEAPON RIFLE']]);
  screen.dispose();
});

test('single player gets one column titled 你, and the totals line stays', () => {
  const screen = new GameClearScreen(fakeDoc(), { i18n: new I18n() });
  screen.sync(status({ finale: true, kills: 12, results: [row({ name: '', hero: null })] }));
  assert.equal(screen.table.children.length, 1);
  assert.deepEqual(textOf(screen.table.children[0]), ['你', ['擊殺 12', '救起隊友 2', '倒地 1', '最常用武器 步槍']]);
  assert.equal(screen.summary.textContent, '擊殺 12');
  assert.equal(screen.title.textContent, '全破');
  assert.equal(screen.story.textContent, '老黃得救了，四人搭上火箭前往火星。');
  screen.dispose();
});

test('a graded result shows the letter in a hud-grade span, hides it for an ungraded row and follows a new letter (G124)', () => {
  const screen = new VictoryScreen(fakeDoc(), { i18n: new I18n() });
  screen.sync(status({ results: [row({ grade: 'A', score: 80 }), row({ id: 'p2', name: 'BO', you: false })] }));
  const grade = column => column.children[1];
  assert.equal(grade(screen.table.children[0]).textContent, 'A');
  assert.equal(grade(screen.table.children[0]).className, 'hud-grade hud-grade-a');
  assert.equal(grade(screen.table.children[0]).attributes['aria-label'], '評級 A');
  assert.equal(grade(screen.table.children[0]).attributes.title, '評級 A');
  assert.equal(grade(screen.table.children[0]).hidden, false);
  assert.equal(grade(screen.table.children[1]).hidden, true, 'no grade, nothing shown');
  assert.equal(screen.table.children[0].children[0].tag, 'h2', 'the grade sits right after the name');
  screen.sync(status({ results: [row({ grade: 'S', score: 95 }), row({ id: 'p2', name: 'BO', you: false, grade: 'D', score: 10 })] }));
  assert.equal(grade(screen.table.children[0]).textContent, 'S');
  assert.equal(grade(screen.table.children[0]).className, 'hud-grade hud-grade-s');
  assert.equal(grade(screen.table.children[1]).className, 'hud-grade hud-grade-d');
  assert.equal(grade(screen.table.children[1]).hidden, false);
  screen.dispose();
});

test('the table follows the results: fewer players hide the spare columns, none hides the table', () => {
  const screen = new VictoryScreen(fakeDoc(), { i18n: new I18n() });
  screen.sync(status());
  screen.sync(status({ results: team.slice(0, 2) }));
  assert.deepEqual(screen.table.children.map(column => column.hidden), [false, false, true]);
  assert.equal(screen.table.children[0].children[0].textContent, 'ANN · A（你）');
  screen.sync(status({ results: [] }));
  assert.equal(screen.table.hidden, true);
  assert.equal(screen.el.hidden, false, 'the screen itself still shows');
  const made = screen.table.children.length;
  screen.sync(status());
  assert.equal(screen.table.children.length, made, 'nodes are reused');
  screen.sync(status({ state: 'playing' }));
  assert.equal(screen.el.hidden, true);
  screen.dispose();
});
