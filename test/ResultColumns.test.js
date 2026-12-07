import test from 'node:test';
import assert from 'node:assert/strict';
import { ResultColumns } from '../web/js/ui/hud/logic/ResultColumns.js';
import { I18n } from '../web/js/i18n/I18n.js';

const row = (extra = {}) => ({ id: 'p1', name: 'ANN', hero: null, you: false, kills: 12, revives: 2, downs: 1, weapon: 'rifle', ...extra });

test('nobody to list means no table', () => {
  assert.equal(ResultColumns.build([], new I18n()), null);
  assert.equal(ResultColumns.build(undefined, new I18n()), null);
});

test('one column per player: the four labels and each player\'s four values, in Traditional Chinese', () => {
  const table = ResultColumns.build([row(), row({ id: 'p2', name: 'BO', you: true, hero: 'B', kills: 3, revives: 0, downs: 4, weapon: 'bat' })], new I18n());
  assert.deepEqual(table.labels, ['擊殺', '救起隊友', '倒地', '最常用武器']);
  assert.deepEqual(table.columns, [
    { title: 'ANN', values: ['12', '2', '1', '步槍'] },
    { title: 'BO · B（你）', values: ['3', '0', '4', '球棒'] },
  ]);
});

test('English labels and names', () => {
  const table = ResultColumns.build([row({ you: true }), row({ id: 'p2', name: 'BO', weapon: null })], new I18n({ locale: 'en' }));
  assert.deepEqual(table.labels, ['KILLS', 'REVIVES', 'DOWNED', 'MAIN WEAPON']);
  assert.deepEqual(table.columns.map(column => column.title), ['ANN (You)', 'BO']);
  assert.equal(table.columns[0].values[3], 'RIFLE');
  assert.equal(table.columns[1].values[3], '-', 'nothing fired');
});

test('the single player has one column titled you, with no suffix; a weapon with no name shows its id', () => {
  const table = ResultColumns.build([row({ name: '', you: true, weapon: 'laser' })], new I18n());
  assert.deepEqual(table.columns, [{ title: '你', values: ['12', '2', '1', 'laser'] }]);
  assert.equal(ResultColumns.build([row({ name: '', you: true })], new I18n({ locale: 'en' })).columns[0].title, 'YOU');
});

test('a lone online player keeps their name and gets no (you) suffix', () => {
  const table = ResultColumns.build([row({ you: true })], new I18n());
  assert.equal(table.columns[0].title, 'ANN');
});

test('the single player\'s column says which hero they played, once they chose one (G73)', () => {
  assert.equal(ResultColumns.title({ name: '', hero: 'B' }, false, new I18n()), '你 · B');
  assert.equal(ResultColumns.title({ name: '', hero: 'B' }, false, new I18n({ locale: 'en' })), 'YOU · B');
  assert.equal(ResultColumns.title({ name: '', hero: null }, false, new I18n()), '你');
});
