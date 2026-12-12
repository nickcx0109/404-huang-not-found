import { I18n } from '../../../i18n/I18n.js';
import { GRADE_LETTERS } from '../../../game/stats/Grade.js';

/**
 * The text of the per-player columns on the result screens (G66): one column per player with the
 * player's name (and hero, online), kills, teammates revived, times downed, and the weapon fired
 * or swung most. Plain strings out of the plain records PlayerStatus.results holds; no DOM, so
 * a test can check what a screen will say.
 */
export class ResultColumns {
  /** The four rows, in order: [key in a result record, language key of its label]. */
  static ROWS = Object.freeze([
    ['kills', 'result.col.kills'],
    ['revives', 'result.col.revives'],
    ['downs', 'result.col.downs'],
    ['weapon', 'result.col.weapon'],
  ]);

  /**
   * @param {{id: string, name: string, hero: string|null, you: boolean, kills: number, revives: number,
   *   downs: number, weapon: string|null, grade?: string|null}[]} results  PlayerStatus.results
   * @returns {{labels: string[], columns: {title: string, grade: string|null, gradeLabel: string, values: string[]}[]}|null}
   *   null when there is nobody to list (the screen then shows no table); `values` line up with `labels`;
   *   `grade` is the player's letter S-D (G124) or null when the row has none, `gradeLabel` its spoken text or ''
   */
  static build(results, i18n = I18n.default) {
    if (!Array.isArray(results) || results.length === 0) return null;
    return {
      labels: this.ROWS.map(([, key]) => i18n.t(key)),
      columns: results.map(row => {
        const grade = GRADE_LETTERS.has(row.grade) ? row.grade : null;
        return {
          title: this.title(row, results.length > 1, i18n),
          grade,
          gradeLabel: grade ? i18n.t('result.gradeLabel', { grade }) : '',
          values: this.ROWS.map(([field]) => this.value(field, row, i18n)),
        };
      }),
    };
  }

  /** Name, then the hero when there is one, then 「（你）」 on the local player's column when there are several. */
  static title(row, several, i18n = I18n.default) {
    const hero = row.hero ? ' · ' + i18n.t('hero.' + row.hero + '.name') : '';
    if (!row.name) return i18n.t('team.seat.you') + hero; // single player: the one column is you
    return row.name + hero + (several && row.you ? i18n.t('team.youSuffix') : '');
  }

  static value(field, row, i18n = I18n.default) {
    if (field !== 'weapon') return String(row[field] ?? 0);
    if (!row.weapon) return i18n.t('result.noWeapon');
    const key = 'item.' + row.weapon;
    const name = i18n.t(key);
    return name === key ? row.weapon : name;
  }
}
