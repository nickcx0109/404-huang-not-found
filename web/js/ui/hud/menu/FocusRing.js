/**
 * Walks the keyboard focus through the controls of one screen, round and round.
 * Shared by the menu screens (MenuScreen) and the full-screen ones (ScreenWidget), so the arrow
 * keys and Tab behave the same on every screen and the focus never leaves the screen in front.
 */
export class FocusRing {
  /** Controls that can take the focus now: enabled, on the page (not in a hidden tab) and not opted out with tabindex -1. */
  static controls(root) {
    return Array.from(root?.querySelectorAll?.('button:enabled, input:enabled, select:enabled') ?? [])
      .filter(control => control.offsetParent !== null && (control.tabIndex ?? 0) >= 0);
  }

  /**
   * Moves the focus by `step` (1 forward, -1 back; 0 only makes sure something inside has it).
   * With the focus outside the screen, forward starts at the first control and back at the last.
   * @returns {boolean} true when a control took the focus
   */
  static move(root, doc, step = 0) {
    const controls = FocusRing.controls(root);
    if (!controls.length) return false;
    const current = controls.indexOf(doc?.activeElement);
    const next = current < 0 ? (step < 0 ? controls.length - 1 : 0) : current + step;
    controls[(next + controls.length) % controls.length].focus({ preventScroll: true });
    return true;
  }

  /**
   * The step a key asks for, or 0: Tab and Shift+Tab always; the arrow keys unless the focus is
   * in a control that uses them itself (a text field, a slider, a select, a tab).
   */
  static stepFor(event) {
    if (event.key === 'Tab') return event.shiftKey ? -1 : 1;
    const target = event.target;
    const vertical = { ArrowUp: -1, ArrowDown: 1 }[event.key] ?? 0;
    if (vertical) return target?.matches?.('input[type="range"], select') ? 0 : vertical;
    const sideways = { ArrowLeft: -1, ArrowRight: 1 }[event.key] ?? 0;
    if (sideways) return target?.matches?.('input, textarea, select, [role="tab"]') ? 0 : sideways;
    return 0;
  }
}
