import { I18n } from '../../../i18n/I18n.js';
import { ResultColumns } from './ResultColumns.js';

/**
 * The comparison table under the per-player columns on the result screens: score, accuracy, hits / shots, damage dealt
 * to teammates, times a teammate was hit and times rescued, one row per number and one column per player (and the team
 * as a last column when there are several). Plain strings and fractions out of the plain records PlayerStatus.results
 * holds; no DOM, so a test can check what a screen will say.
 *
 * A number the record does not have (an older server, a player who never fired) is shown as 「—」 and marked
 * `unknown`; it is never made up and never turned into 0. The teammate-hit count (`friendlyHits` when the game keeps
 * one itself, else FriendlyHitTally's `friendlyIncidents`) is the only number that can be unknown for a reason other
 * than "never fired": the row says so in a note.
 */
export class ResultDetails {
  static DASH = '\u2014';

  /**
   * One row of the table: `key` names the field and the language key `result.detail.<key>`; `better` marks which end
   * of the row is worth pointing at: 'high' (the best player is lit amber) or 'low' (the player with the most is lit red).
   */
  static ROWS = Object.freeze([
    { key: 'score', better: 'high' },
    { key: 'accuracy', better: 'high' },
    { key: 'hitsShots', better: null },
    { key: 'friendlyDamage', better: 'low' },
    { key: 'friendlyHits', better: 'low' },
    { key: 'rescued', better: null },
  ]);

  /**
   * @param {object[]} results  PlayerStatus.results
   * @returns {{head: {title: string, you: boolean}[], team: string|null, rows: {key: string, label: string,
   *   cells: {text: string, fill: number|null, mark: 'best'|'worst'|null, unknown: boolean, note: string}[],
   *   team: {text: string, unknown: boolean, tag: string}|null}[], notes: string[]}|null}
   *   null when there is nobody to list or no row has any of these numbers (an old server): the screen then shows no table
   */
  static build(results, i18n = I18n.default) {
    if (!Array.isArray(results) || results.length === 0) return null;
    const people = results.map(row => this.read(row));
    if (people.every(person => person.none)) return null;
    const several = people.length > 1;
    const rows = this.ROWS.map(({ key, better }) => {
      const values = people.map(person => person[key]);
      const cells = values.map((value, index) => this.cell(key, value, people[index], i18n));
      this.fill(key, values, cells);
      this.mark(better, values, cells);
      return { key, label: i18n.t('result.detail.' + key), cells, team: several ? this.total(key, people, i18n) : null };
    });
    return {
      head: results.map(row => ({ title: ResultColumns.title(row, several, i18n), you: Boolean(row.you) && several })),
      team: several ? i18n.t('result.detail.team') : null,
      rows,
      notes: this.notes(people, i18n, several),
    };
  }

  /** The numbers of one record, `null` for each one it does not have. */
  static read(row) {
    const count = value => (Number.isInteger(value) && value >= 0 ? value : null);
    const known = count(row.shots) !== null && count(row.hits) !== null; // shots without hits is an old record: not usable
    const shots = known ? row.shots : null;
    const hits = known ? Math.min(row.shots, row.hits) : null;
    const person = {
      score: Number.isFinite(row.score) ? Math.min(100, Math.max(0, Math.round(row.score))) : null,
      shots, hits, hitsShots: known ? hits + '/' + shots : null,
      accuracy: known && shots > 0 ? hits / shots : null,
      friendlyDamage: Number.isFinite(row.friendlyDamage) && row.friendlyDamage >= 0 ? row.friendlyDamage : null,
      friendlyHits: count(row.friendlyHits) ?? count(row.friendlyIncidents),
      rescued: count(row.rescued),
    };
    person.none = ['score', 'shots', 'friendlyDamage', 'friendlyHits', 'rescued'].every(key => person[key] === null);
    return person;
  }

  /** `12.5`, `12`, never `12.0`; one decimal at most. */
  static number(value) {
    return String(Math.round(value * 10) / 10);
  }

  static cell(key, value, person, i18n) {
    if (value === null) {
      const note = i18n.t(key === 'accuracy' && person.shots === 0 ? 'result.detail.noShots' : 'result.detail.noData');
      return { text: this.DASH, fill: null, mark: null, unknown: true, note };
    }
    const text = key === 'accuracy' ? Math.round(value * 100) + '%' : key === 'friendlyDamage' ? this.number(value) : String(value);
    return { text, fill: null, mark: null, unknown: false, note: '' };
  }

  /** Bar lengths, 0..1: scores and accuracy are shares already, the rest are measured against the largest in the row. */
  static fill(key, values, cells) {
    const known = values.filter(value => typeof value === 'number');
    const largest = Math.max(0, ...known);
    cells.forEach((cell, index) => {
      const value = values[index];
      if (typeof value !== 'number') return;
      cell.fill = key === 'score' ? value / 100 : key === 'accuracy' ? value : largest > 0 ? value / largest : 0;
    });
  }

  /** Lights the leader of a row, but only when the players differ, so a row of equal numbers points at nobody. */
  static mark(better, values, cells) {
    if (!better) return;
    const known = values.filter(value => typeof value === 'number');
    if (known.length < 2 || known.every(value => value === known[0])) return;
    const top = Math.max(...known);
    if (better === 'low' && top === 0) return;
    cells.forEach((cell, index) => {
      if (values[index] === top) cell.mark = better === 'high' ? 'best' : 'worst';
    });
  }

  /**
   * The team's column: sums (damage, hits, rescues), the pooled accuracy (all hits over all shots, not the mean of the
   * players' percentages), the mean score. Each number carries a `tag` that says which of the three it is, so the
   * average score is not read as a total. Unknown (and untagged) when any player's number is.
   */
  static total(key, people, i18n) {
    const unknown = { text: this.DASH, unknown: true, tag: '' };
    const tag = name => i18n.t('result.detail.tag' + name);
    const all = field => (people.some(person => person[field] === null) ? null : people.reduce((sum, person) => sum + person[field], 0));
    if (key === 'score') {
      const sum = all('score');
      return sum === null ? unknown : { text: String(Math.round(sum / people.length)), unknown: false, tag: tag('Average') };
    }
    if (key === 'accuracy') {
      const shots = all('shots');
      const hits = all('hits');
      return shots === null || hits === null || shots === 0 ? unknown : { text: Math.round(hits / shots * 100) + '%', unknown: false, tag: tag('Pooled') };
    }
    if (key === 'hitsShots') {
      const shots = all('shots');
      const hits = all('hits');
      return shots === null || hits === null ? unknown : { text: hits + '/' + shots, unknown: false, tag: tag('Sum') };
    }
    const sum = all(key);
    if (sum === null) return unknown;
    return { text: key === 'friendlyDamage' ? this.number(sum) : String(sum), unknown: false, tag: tag('Sum') };
  }

  /** What the reader needs to know about the numbers: how teammate hits are counted and what 「—」 means. */
  static notes(people, i18n, several = people.length > 1) {
    const notes = [i18n.t('result.detail.noteAccuracy'), i18n.t('result.detail.noteHits')];
    if (several) notes.push(i18n.t('result.detail.noteTeam'));
    if (people.some(person => person.friendlyHits === null || person.shots === null || person.score === null || person.rescued === null || person.friendlyDamage === null)) {
      notes.push(i18n.t('result.detail.noteNoData'));
    }
    return notes;
  }
}
