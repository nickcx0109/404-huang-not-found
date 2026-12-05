const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'NumLock', 'ScrollLock', 'OS']);

/**
 * Runs `fire` on the player's first key press or mouse press anywhere on the page. Browsers only
 * hand out the mouse (requestPointerLock) during such a gesture, so a page that has just loaded
 * without a click waits for this one instead of for a click on a start screen.
 *
 * Not counted: Escape (it only ever gives the mouse back), modifier keys on their own, shortcuts
 * with Ctrl, Alt or Meta, and the repeats of a key held down since before the page loaded.
 * `fire` is asked again on every later gesture until `done()` says the job is over (the mouse is
 * locked, or the run started), so a browser that refused once is asked again; then it lets go.
 * Pure logic: the event target is injected.
 */
export class FirstInputTrigger {
  /**
   * @param {{addEventListener: Function, removeEventListener: Function}} target  usually `window`
   * @param {() => void} fire  asks for the mouse; runs inside the gesture's own event
   * @param {{done?: () => boolean}} [options]
   */
  constructor(target, fire, { done = () => false } = {}) {
    this.target = target;
    this.fire = fire;
    this.done = done;
    this.armed = true;
    this.fired = 0;
    this._onKey = event => {
      if (event.repeat || event.isComposing || event.code === 'Escape' || event.key === 'Escape') return;
      if (MODIFIER_KEYS.has(event.key) || event.ctrlKey || event.altKey || event.metaKey) return;
      this._input();
    };
    this._onMouse = () => this._input();
    target.addEventListener('keydown', this._onKey);
    target.addEventListener('mousedown', this._onMouse);
  }

  _input() {
    if (!this.armed) return;
    if (this.done()) {
      this.dispose();
      return;
    }
    this.fired++;
    this.fire();
  }

  dispose() {
    if (!this.armed) return;
    this.armed = false;
    this.target.removeEventListener('keydown', this._onKey);
    this.target.removeEventListener('mousedown', this._onMouse);
  }
}
