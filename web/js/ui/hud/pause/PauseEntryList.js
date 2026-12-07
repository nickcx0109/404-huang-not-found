/** The pause entries as buttons inside a MenuScreen. With no entries it creates nothing. */
export class PauseEntryList {
  #buttons = new Map();

  constructor(screen, entries, { i18n }) {
    this.i18n = i18n;
    this.entries = entries;
    this.events = null;
    this.el = null;
    if (entries.length === 0) return;
    this.el = screen.part('div', 'hud-menu-actions hud-pause-exits');
    for (const entry of entries) {
      const button = screen.addButton(i18n.t(entry.labelKey), () => entry.activate(this.events), this.el, 'hud-screen-action hud-pause-exit');
      button.setAttribute('data-pause-entry', entry.id);
      this.#buttons.set(entry.id, button);
    }
  }

  bind(events) { this.events = events; }

  button(id) { return this.#buttons.get(id) ?? null; }

  get ids() { return this.entries.map(entry => entry.id); }

  /** Disables the buttons whose entry says no for this status; writes only what changed. */
  refresh(status) {
    for (const entry of this.entries) {
      const button = this.#buttons.get(entry.id);
      const disabled = !entry.enabled(status);
      if (button.disabled !== disabled) button.disabled = disabled;
    }
  }

  retranslate() {
    for (const entry of this.entries) this.#buttons.get(entry.id).textContent = this.i18n.t(entry.labelKey);
  }

  dispose() {
    for (const button of this.#buttons.values()) button.onclick = null;
    this.events = null;
  }
}
