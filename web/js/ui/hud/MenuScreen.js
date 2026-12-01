import { HudWidget } from './HudWidget.js';
import { FocusRing } from './menu/FocusRing.js';

/** A menu state with a titled panel and native keyboard-focusable controls. */
export class MenuScreen extends HudWidget {
  constructor(doc, title) {
    super(doc, 'menu-panel');
    this.el.className = 'hud-screen-panel';
    this.el.hidden = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'true');
    this.el.setAttribute('aria-label', title);
    this.titleEl = this.part('h1', 'hud-screen-title');
    this.titleEl.textContent = title;
  }

  setTitle(title) {
    this.titleEl.textContent = title;
    this.el.setAttribute('aria-label', title);
  }

  addButton(label, action, parent = this.el, className = 'hud-screen-action') {
    const button = this.part('button', className, parent);
    button.type = 'button';
    button.textContent = label;
    button.onclick = action;
    return button;
  }

  /** A screen that takes every key itself (the title sequence) returns true; MenuHud then leaves the key alone. */
  onKey(event) { return false; }

  /** True on a screen the key hints do not belong under. */
  get hidesHints() { return false; }

  enter() {
    this.el.hidden = false;
    this.focus();
  }

  exit() { this.el.hidden = true; }

  focus(step = 0) {
    FocusRing.move(this.el, this.doc, step);
  }
}
