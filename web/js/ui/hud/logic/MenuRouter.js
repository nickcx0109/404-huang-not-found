/** Routes between registered states and remembers the path back. */
export class MenuRouter {
  #screens = new Map();
  #history = [];
  #current = null;

  get current() { return this.#current; }

  /** True when back() has a screen to return to. */
  get canGoBack() { return this.#history.length > 0; }

  register(id, screen) {
    if (this.#screens.has(id)) throw new Error('Duplicate menu screen: ' + id);
    this.#screens.set(id, screen);
    return this;
  }

  go(id) {
    if (id === this.#current) return false;
    if (!this.#screens.has(id)) throw new Error('Unknown menu screen: ' + id);
    if (this.#current !== null) this.#history.push(this.#current);
    this.#activate(id);
    return true;
  }

  /** Switches to `id` without pushing the current screen onto the back stack. */
  replace(id) {
    if (id === this.#current) return false;
    if (!this.#screens.has(id)) throw new Error('Unknown menu screen: ' + id);
    this.#activate(id);
    return true;
  }

  back() {
    if (!this.#history.length) return false;
    this.#activate(this.#history.pop());
    return true;
  }

  #activate(id) {
    this.#screens.get(this.#current)?.exit();
    this.#current = id;
    this.#screens.get(id).enter();
  }
}
