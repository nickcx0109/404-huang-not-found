/**
 * A row of tabs over panels, one panel showing at a time (settings: 一般、操作、音訊、畫面).
 * The row is one stop for the keyboard: only the selected tab can be reached with Tab or the
 * up and down keys, and left and right (Home, End) move along the row, selecting as they go.
 */
export class TabStrip {
  /**
   * @param {Document} doc
   * @param {Array<{id: string, labelKey: string}>} tabs
   * @param {{i18n: I18n, onSelect?: (id: string) => void}} options
   */
  constructor(doc, tabs, { i18n, onSelect = null }) {
    this.i18n = i18n;
    /** Told when the player moves to another tab; not for the tab that is open from the start. */
    this.onSelect = null;
    this.selected = null;
    this.el = doc.createElement('div');
    this.el.className = 'hud-tabs';
    this.el.setAttribute('role', 'tablist');
    this._tabs = new Map();
    for (const { id, labelKey } of tabs) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'hud-tab';
      button.setAttribute('role', 'tab');
      button.onclick = () => this.select(id);
      button.addEventListener?.('keydown', event => {
        const next = TabStrip.neighbour(this.ids, id, event.key);
        if (next === null) return;
        event.preventDefault?.();
        event.stopPropagation?.();
        this.select(next);
        this.button(next).focus?.({ preventScroll: true });
      });
      this.el.appendChild(button);
      const panel = doc.createElement('div');
      panel.className = 'hud-tab-panel';
      panel.setAttribute('role', 'tabpanel');
      panel.hidden = true;
      this._tabs.set(id, { button, panel, labelKey });
    }
    this.retranslate();
    if (tabs.length) this.select(tabs[0].id);
    this.onSelect = onSelect;
  }

  /** The tab a key leads to from `id` (the row wraps around), or null when the key does not move along the row. */
  static neighbour(ids, id, key) {
    const index = ids.indexOf(id);
    if (index < 0) return null;
    const step = { ArrowLeft: -1, ArrowRight: 1 }[key];
    if (step) return ids[(index + step + ids.length) % ids.length];
    if (key === 'Home') return ids[0];
    if (key === 'End') return ids[ids.length - 1];
    return null;
  }

  get ids() { return [...this._tabs.keys()]; }

  /** The panel of a tab; the caller fills it and puts it on the page. */
  panel(id) {
    return this._tabs.get(id)?.panel ?? null;
  }

  button(id) {
    return this._tabs.get(id)?.button ?? null;
  }

  /** Shows one tab's panel; an unknown id changes nothing. Returns true when the selection moved. */
  select(id) {
    if (!this._tabs.has(id) || id === this.selected) return false;
    this.selected = id;
    for (const [key, { button, panel }] of this._tabs) {
      const on = key === id;
      panel.hidden = !on;
      button.classList.toggle('is-selected', on);
      button.setAttribute('aria-selected', on ? 'true' : 'false');
      button.tabIndex = on ? 0 : -1;
    }
    this.onSelect?.(id);
    return true;
  }

  retranslate() {
    for (const { button, labelKey } of this._tabs.values()) button.textContent = this.i18n.t(labelKey);
  }

  dispose() {
    for (const { button } of this._tabs.values()) button.onclick = null;
  }
}
