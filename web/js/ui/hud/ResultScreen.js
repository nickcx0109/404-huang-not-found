import { ScreenWidget } from './ScreenWidget.js';
import { EVENTS } from '../../game/events.js';
import { I18n } from '../../i18n/I18n.js';
import { ResultColumns } from './logic/ResultColumns.js';

/**
 * The end of a run (GameOverScreen, VictoryScreen): what the team reached and two ways on.
 * 「重新開始」 (the focused one, also Enter) emits RESTART_REQUESTED, 「回到主畫面」 MENU_REQUESTED;
 * what each means is the running GameMode's business (single player plays the level again at
 * once, online play goes back to the team room or leaves the team).
 * Between the summary and the hint sits one column per player (kills, revives, times downed, main weapon),
 * from PlayerStatus.results; with no results (an old server) the table stays hidden.
 */
export class ResultScreen extends ScreenWidget {
  constructor(doc, name, { i18n = I18n.default } = {}) {
    super(doc, name, EVENTS.RESTART_REQUESTED, { i18n });
    /** The per-player columns (G66): nodes are made once per player and reused. */
    this.table = this.part('div', 'hud-result-table', this.panel);
    this.table.hidden = true;
    this.panel.insertBefore?.(this.table, this.hint);
    this._columns = [];
    const actions = this.part('div', 'hud-result-actions', this.panel);
    actions.appendChild(this.button);
    this.menuButton = this.part('button', 'hud-screen-action hud-result-menu', actions);
    this.menuButton.type = 'button';
  }

  bind(events) {
    super.bind(events);
    this.menuButton.onclick = () => events.emit(EVENTS.MENU_REQUESTED);
  }

  sync(status) {
    super.sync(status);
    if (this.el.hidden) return;
    const label = this.i18n.t('result.menu');
    if (this.menuButton.textContent !== label) this.menuButton.textContent = label;
    this.showTable(this.describe(status)?.players ?? null);
  }

  /** Draws `{labels, columns}` (ResultColumns.build) into the reused column nodes, writing only text that changed. */
  showTable(table) {
    this.table.hidden = table === null;
    const columns = table?.columns ?? [];
    for (let index = 0; index < Math.max(columns.length, this._columns.length); index++) {
      const column = this._columns[index] ?? (this._columns[index] = this._makeColumn());
      const data = columns[index];
      column.el.hidden = !data;
      if (!data) continue;
      ResultScreen._text(column.title, data.title);
      this._showGrade(column.grade, data);
      table.labels.forEach((label, row) => {
        ResultScreen._text(column.rows[row].label, label);
        ResultScreen._text(column.rows[row].value, data.values[row]);
      });
    }
  }

  _makeColumn() {
    const el = this.part('div', 'hud-result-column', this.table);
    const title = this.part('h2', 'hud-result-name', el);
    const grade = this.part('span', 'hud-grade', el);
    const rows = ResultColumns.ROWS.map(() => {
      const row = this.part('div', 'hud-result-row', el);
      return { label: this.part('span', 'hud-result-label', row), value: this.part('span', 'hud-result-value', row) };
    });
    return { el, title, grade, rows };
  }

  /** The player's letter grade (G124): shown with its class and spoken label, hidden when the row has none. */
  _showGrade(node, data) {
    node.hidden = !data.grade;
    if (!data.grade) return;
    ResultScreen._text(node, data.grade);
    const className = `hud-grade hud-grade-${data.grade.toLowerCase()}`;
    if (node.className !== className) node.className = className;
    node.setAttribute('aria-label', data.gradeLabel);
    node.setAttribute('title', data.gradeLabel);
  }

  static _text(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  static format(status, i18n = I18n.default) {
    return i18n.t('result.summary', { wave: status.wave, kills: status.kills });
  }

  static result(title, status, i18n = I18n.default) {
    const result = {
      title,
      summary: this.format(status, i18n),
      hint: i18n.t('result.hint'),
      action: i18n.t('result.restart'),
      menu: i18n.t('result.menu'),
    };
    // Only when the status has per-player results (PlayerStatus.results), so a status without them reads as before.
    const players = ResultColumns.build(status.results, i18n);
    if (players) result.players = players;
    return result;
  }

  dispose() {
    this.menuButton.onclick = null;
    super.dispose();
  }
}
