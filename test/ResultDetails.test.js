import test from 'node:test';
import assert from 'node:assert/strict';
import { ResultDetails } from '../web/js/ui/hud/logic/ResultDetails.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { zhTW as zh } from '../web/js/i18n/locales/zh-TW.js';
import { en } from '../web/js/i18n/locales/en.js';

const row = (extra = {}) => ({ id: 'p1', name: 'ANN', hero: null, you: true, kills: 12, revives: 2, downs: 1, weapon: 'rifle',
  score: 82, shots: 40, hits: 30, friendlyDamage: 0, rescued: 1, friendlyIncidents: 0, ...extra });
const team = () => [row(),
  row({ id: 'p2', name: 'BO', you: false, score: 64, shots: 50, hits: 20, friendlyDamage: 37.5, rescued: 0, friendlyIncidents: 3 }),
  row({ id: 'p3', name: 'CY', you: false, score: 55, shots: 0, hits: 0, friendlyDamage: 12, rescued: 2, friendlyIncidents: 1 })];
const text = (model, key) => model.rows.find(r => r.key === key).cells.map(cell => cell.text);
const zhI18n = () => new I18n();

test('nobody, or records with none of the numbers (an old server), gives no table', () => {
  assert.equal(ResultDetails.build([], zhI18n()), null);
  assert.equal(ResultDetails.build(undefined, zhI18n()), null);
  assert.equal(ResultDetails.build([{ id: 'p1', name: 'A', kills: 1, revives: 0, downs: 0, weapon: null }], zhI18n()), null);
});

test('one row per number and one cell per player, in Traditional Chinese', () => {
  const model = ResultDetails.build(team(), zhI18n());
  assert.deepEqual(model.rows.map(r => r.label), ['分數', '命中率', '命中／射擊', '對隊友傷害', '誤擊隊友（次）', '被救起（次）']);
  assert.deepEqual(model.head.map(h => h.title), ['ANN（你）', 'BO', 'CY']);
  assert.equal(model.team, '全隊');
  assert.deepEqual(text(model, 'score'), ['82', '64', '55']);
  assert.deepEqual(text(model, 'accuracy'), ['75%', '40%', '\u2014']);
  assert.deepEqual(text(model, 'hitsShots'), ['30/40', '20/50', '0/0']);
  assert.deepEqual(text(model, 'friendlyDamage'), ['0', '37.5', '12']);
  assert.deepEqual(text(model, 'friendlyHits'), ['0', '3', '1']);
  assert.deepEqual(text(model, 'rescued'), ['1', '0', '2']);
});

test('the team column adds up damage, hits and rescues and pools accuracy', () => {
  const model = ResultDetails.build(team(), zhI18n());
  const total = key => model.rows.find(r => r.key === key).team.text;
  assert.deepEqual(['score', 'accuracy', 'hitsShots', 'friendlyDamage', 'friendlyHits', 'rescued'].map(total),
    ['67', '56%', '50/90', '49.5', '4', '3']);
});

test('each team number says whether it is the average, all hits over all shots, or a total', () => {
  const model = ResultDetails.build(team(), zhI18n());
  const tag = key => model.rows.find(r => r.key === key).team.tag;
  assert.deepEqual(['score', 'accuracy', 'hitsShots', 'friendlyDamage', 'friendlyHits', 'rescued'].map(tag),
    ['平均', '總命中／總射擊', '合計', '合計', '合計', '合計']);
  // The pooled accuracy (50/90) is not the mean of the players' percentages (75 and 40).
  assert.equal(model.rows.find(r => r.key === 'accuracy').team.text, '56%');
  const en = ResultDetails.build(team(), new I18n({ locale: 'en' }));
  assert.equal(en.rows[0].team.tag, 'AVERAGE');
  assert.ok(en.notes.some(note => note.includes('average')));
});

test('a team number that cannot be worked out has a dash and no tag', () => {
  const model = ResultDetails.build([row(), row({ id: 'p2', you: false, score: undefined, shots: undefined, hits: undefined, rescued: undefined })], zhI18n());
  for (const key of ['score', 'accuracy', 'hitsShots', 'rescued']) {
    const total = model.rows.find(r => r.key === key).team;
    assert.deepEqual([total.text, total.unknown, total.tag], ['\u2014', true, ''], key);
  }
});

test('a player who never fired shows a dash for accuracy and says why; zero hits of real shots is 0%', () => {
  const model = ResultDetails.build([row({ shots: 0, hits: 0 }), row({ id: 'p2', shots: 20, hits: 0, you: false })], zhI18n());
  const [none, zero] = model.rows.find(r => r.key === 'accuracy').cells;
  assert.deepEqual([none.text, none.unknown, none.note], ['\u2014', true, '沒有開槍']);
  assert.deepEqual([zero.text, zero.unknown], ['0%', false]);
});

test('hits can never exceed shots', () => {
  const model = ResultDetails.build([row({ shots: 5, hits: 9 })], zhI18n());
  assert.equal(text(model, 'hitsShots')[0], '5/5');
  assert.equal(text(model, 'accuracy')[0], '100%');
});

test('damage to teammates is rounded to one decimal and never shows .0', () => {
  const model = ResultDetails.build([row({ friendlyDamage: 7.04 }), row({ id: 'p2', friendlyDamage: 7.26, you: false }), row({ id: 'p3', friendlyDamage: 3, you: false })], zhI18n());
  assert.deepEqual(text(model, 'friendlyDamage'), ['7', '7.3', '3']);
});

test('the best score and accuracy are lit, the one who hurt teammates most is marked, and a tie points at nobody', () => {
  const model = ResultDetails.build(team(), zhI18n());
  const marks = key => model.rows.find(r => r.key === key).cells.map(cell => cell.mark);
  assert.deepEqual(marks('score'), ['best', null, null]);
  assert.deepEqual(marks('accuracy'), ['best', null, null]);
  assert.deepEqual(marks('friendlyDamage'), [null, 'worst', null]);
  assert.deepEqual(marks('friendlyHits'), [null, 'worst', null]);
  assert.deepEqual(marks('rescued'), [null, null, null], 'being rescued is not scored');
  const clean = ResultDetails.build([row(), row({ id: 'p2', you: false })], zhI18n());
  for (const key of ['score', 'accuracy', 'friendlyDamage', 'friendlyHits']) {
    assert.deepEqual(clean.rows.find(r => r.key === key).cells.map(cell => cell.mark), [null, null], key);
  }
});

test('bars: score and accuracy are shares, the rest are measured against the largest in the row', () => {
  const model = ResultDetails.build(team(), zhI18n());
  const fill = key => model.rows.find(r => r.key === key).cells.map(cell => cell.fill);
  assert.deepEqual(fill('score'), [0.82, 0.64, 0.55]);
  assert.deepEqual(fill('accuracy'), [0.75, 0.4, null]);
  assert.deepEqual(fill('friendlyDamage'), [0, 1, 12 / 37.5]);
  assert.deepEqual(fill('hitsShots'), [null, null, null]);
});

test('a single player gets one column and no team column, nothing lit, no (you) suffix', () => {
  const model = ResultDetails.build([row({ name: '', you: true, friendlyDamage: 20, friendlyIncidents: 2 })], zhI18n());
  assert.equal(model.team, null);
  assert.deepEqual(model.head, [{ title: '你', you: false }]);
  assert.ok(model.rows.every(r => r.team === null && r.cells.length === 1 && r.cells[0].mark === null));
});

test('the teammate-hit count is "no data", never 0, when the record does not know it', () => {
  const model = ResultDetails.build([row({ friendlyIncidents: null }), row({ id: 'p2', you: false, friendlyIncidents: 2 })], zhI18n());
  const hits = model.rows.find(r => r.key === 'friendlyHits');
  assert.deepEqual([hits.cells[0].text, hits.cells[0].unknown, hits.cells[0].note], ['\u2014', true, '無資料']);
  assert.deepEqual([hits.cells[1].text, hits.cells[1].unknown], ['2', false]);
  assert.deepEqual([hits.team.text, hits.team.unknown], ['\u2014', true], 'a team total is not made up from part of the team');
  assert.ok(model.notes.some(note => note.includes('沒有資料')));
  assert.deepEqual(hits.cells.map(cell => cell.mark), [null, null], 'one known number has nothing to be compared with');
});

test('a native friendlyHits (the game\'s own count) is used before the Observer\'s friendlyIncidents', () => {
  const model = ResultDetails.build([row({ friendlyHits: 5, friendlyIncidents: 1 })], zhI18n());
  assert.equal(text(model, 'friendlyHits')[0], '5');
});

test('old rows with only some numbers fill what they have and dash the rest', () => {
  const model = ResultDetails.build([{ id: 'p1', name: 'A', you: true, kills: 3, revives: 0, downs: 0, weapon: null, score: 70 }, { id: 'p2', name: 'B', kills: 1, revives: 0, downs: 0, weapon: null, score: 40 }], zhI18n());
  assert.deepEqual(text(model, 'score'), ['70', '40']);
  for (const key of ['accuracy', 'hitsShots', 'friendlyDamage', 'friendlyHits', 'rescued']) assert.deepEqual(text(model, key), ['\u2014', '\u2014'], key);
  assert.equal(model.rows.find(r => r.key === 'hitsShots').team.text, '\u2014');
});

test('malformed numbers (negative, fractional shots, NaN, strings) are treated as missing', () => {
  const bad = row({ shots: -1, score: NaN, friendlyDamage: -3, rescued: 1.5, friendlyIncidents: '2' });
  assert.equal(ResultDetails.build([bad], zhI18n()), null, 'a record with nothing usable has no table');
  const model = ResultDetails.build([bad, row({ id: 'p2', you: false })], zhI18n());
  for (const key of ['score', 'accuracy', 'hitsShots', 'friendlyDamage', 'friendlyHits', 'rescued']) assert.equal(text(model, key)[0], '\u2014', key);
});

test('English labels, and every new language key exists in both languages', () => {
  const model = ResultDetails.build(team(), new I18n({ locale: 'en' }));
  assert.deepEqual(model.rows.map(r => r.label), ['SCORE', 'ACCURACY', 'HITS / SHOTS', 'TEAM DAMAGE', 'TEAM HITS', 'TIMES RESCUED']);
  assert.equal(model.team, 'TEAM');
  assert.equal(model.rows.find(r => r.key === 'accuracy').cells[2].note, 'NO SHOTS FIRED');
  const keys = table => Object.keys(table).filter(key => key.startsWith('result.detail.')).sort();
  assert.deepEqual(keys(zh), keys(en));
  assert.equal(keys(zh).length, 16);
});
