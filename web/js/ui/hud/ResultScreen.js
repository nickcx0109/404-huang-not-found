import { ScreenWidget } from './ScreenWidget.js';
import { EVENTS } from '../../game/events.js';
import { I18n } from '../../i18n/I18n.js';
import { ResultColumns } from './logic/ResultColumns.js';
import { ResultDetails } from './logic/ResultDetails.js';

/**
 * The end of a run (GameOverScreen, VictoryScreen): what the team reached and two ways on.
 * 「重新開始」 (the focused one, also Enter) emits RESTART_REQUESTED, 「回到主畫面」 MENU_REQUESTED;
 * what each means is the running GameMode's business (single player plays the level again at
 * once, online play goes back to the team room or leaves the team).
 * Between the summary and the hint sits one column per player (kills, revives, times downed, main weapon),
 * from PlayerStatus.results; with no results (an old server) the table stays hidden.
 * Under the columns a comparison table (ResultDetails) lines the players' numbers up row by row: score, accuracy, hits / shots,
 * damage to teammates, teammate hits and rescues. It is hidden when no record carries any of them.
 */
export class ResultScreen extends ScreenWidget {
  constructor(doc, name, { i18n = I18n.default } = {}) {
    super(doc, name, EVENTS.RESTART_REQUESTED, { i18n });
    /** The per-player columns (G66): nodes are made once per player and reused. */
    this.table = this.part('div', 'hud-result-table', this.panel);
    this.table.hidden = true;
    this.panel.insertBefore?.(this.table, this.hint);
    this._columns = [];
    this.el.className += ' hud-result';
    /** The comparison table (ResultDetails): rows and cells are made once and reused. */
    this.details = this.part('div', 'hud-result-details', this.panel);
    this.details.hidden = true;
    this.details.setAttribute('role', 'table');
    this.panel.insertBefore?.(this.details, this.hint);
    this._detail = { head: null, rows: [], notes: [], cols: 0 };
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
    const description = this.describe(status);
    this.showTable(description?.players ?? null);
    this.showDetails(description?.details ?? null);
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

  /** Draws ResultDetails.build's `{head, team, rows, notes}` into the reused nodes, writing only what changed. */
  showDetails(model) {
    this.details.hidden = model === null;
    if (!model) return;
    const detail = this._detail;
    const cols = model.head.length + (model.team ? 1 : 0);
    if (detail.cols !== cols) {
      detail.cols = cols;
      this.details.style?.setProperty('--cols', String(cols));
    }
    detail.head ??= this._makeDetailRow(null, 'hud-detail-head');
    this._fillDetailRow(detail.head, '', [...model.head.map(person => ({ text: person.title, className: person.you ? ' is-you' : '' })),
      ...(model.team ? [{ text: model.team, className: ' is-team' }] : [])], cols);
    ResultDetails.ROWS.forEach((spec, index) => {
      const data = model.rows[index];
      const row = detail.rows[index] ?? (detail.rows[index] = this._makeDetailRow(spec.key, ''));
      const cells = data.cells.map(cell => ({ ...cell, className: (cell.unknown ? ' is-unknown' : '') + (cell.mark ? ' is-' + cell.mark : '') }));
      if (data.team) cells.push({ ...data.team, fill: null, note: '', className: ' is-team' + (data.team.unknown ? ' is-unknown' : '') });
      this._fillDetailRow(row, data.label, cells, cols);
    });
    for (let index = 0; index < Math.max(model.notes.length, detail.notes.length); index++) {
      const note = detail.notes[index] ?? (detail.notes[index] = this.part('p', 'hud-detail-note', this.details));
      note.hidden = index >= model.notes.length;
      if (!note.hidden) ResultScreen._text(note, model.notes[index]);
    }
  }

  _makeDetailRow(key, extra) {
    const el = this.part('div', 'hud-detail-row' + (extra ? ' ' + extra : '') + (key ? ' hud-detail-' + key : ''), this.details);
    el.setAttribute('role', 'row');
    const label = this.part('span', 'hud-detail-label', el);
    label.setAttribute('role', extra ? 'presentation' : 'rowheader');
    return { el, label, cells: [] };
  }

  _fillDetailRow(row, label, cells, cols) {
    ResultScreen._text(row.label, label);
    for (let index = 0; index < Math.max(cols, row.cells.length); index++) {
      const node = row.cells[index] ?? (row.cells[index] = this._makeDetailCell(row));
      const data = cells[index];
      node.el.hidden = !data || index >= cols;
      if (node.el.hidden) continue;
      const isHead = row.el.className.includes('hud-detail-head');
      ResultScreen._text(node.value, data.text);
      ResultScreen._text(node.tag, data.tag ?? '');
      const className = (isHead ? 'hud-detail-cell hud-detail-name' : 'hud-detail-cell') + data.className;
      if (node.el.className !== className) node.el.className = className;
      const fill = typeof data.fill === 'number' ? String(Math.round(data.fill * 1000) / 1000) : '';
      if (node.fill !== fill) {
        node.fill = fill;
        if (fill === '') node.el.style?.removeProperty('--fill');
        else node.el.style?.setProperty('--fill', fill);
      }
      const note = data.note ?? '';
      if (node.note !== note) {
        node.note = note;
        if (note) { node.el.setAttribute('title', note); node.el.setAttribute('aria-label', data.text + ' ' + note); }
        else { node.el.removeAttribute?.('title'); node.el.removeAttribute?.('aria-label'); }
      }
    }
  }

  _makeDetailCell(row) {
    const el = this.part('span', 'hud-detail-cell', row.el);
    el.setAttribute('role', 'cell');
    const value = this.part('span', 'hud-detail-value', el);
    this.part('i', 'hud-detail-bar', el);
    const tag = this.part('small', 'hud-detail-tag', el);
    return { el, value, tag, fill: '', note: '' };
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
    // The comparison table (ResultDetails), only when a record has any of its numbers.
    const details = ResultDetails.build(status.results, i18n);
    if (details) result.details = details;
    return result;
  }

  dispose() {
    this.menuButton.onclick = null;
    super.dispose();
  }
}
