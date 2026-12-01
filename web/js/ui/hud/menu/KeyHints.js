/**
 * The line of keyboard hints under a menu (「↑↓ 選擇　Enter 確認　Esc 返回」).
 * Each hint is { id, keys, labelKey }; a screen hides the ones that do nothing there with show().
 */
export class KeyHints {
  /** @param {Document} doc  @param {Array<{id: string, keys: string[], labelKey: string}>} hints */
  constructor(doc, hints, i18n) {
    this.i18n = i18n;
    this.el = doc.createElement('p');
    this.el.className = 'hud-key-hints';
    // The buttons themselves are what a screen reader operates; this line only repeats the keys.
    this.el.setAttribute('aria-hidden', 'true');
    this._hints = new Map();
    for (const hint of hints) {
      const item = this._part(doc, 'span', 'hud-key-hint', this.el);
      for (const key of hint.keys) this._part(doc, 'kbd', 'hud-key', item).textContent = key;
      const label = this._part(doc, 'span', 'hud-key-hint__label', item);
      this._hints.set(hint.id, { item, label, labelKey: hint.labelKey });
    }
    this.retranslate();
  }

  /** Shows or hides one hint; unknown ids are ignored. */
  show(id, visible) {
    const hint = this._hints.get(id);
    if (hint && hint.item.hidden === visible) hint.item.hidden = !visible;
  }

  retranslate() {
    for (const hint of this._hints.values()) hint.label.textContent = this.i18n.t(hint.labelKey);
  }

  _part(doc, tag, className, parent) {
    const node = doc.createElement(tag);
    node.className = className;
    parent.appendChild(node);
    return node;
  }
}
