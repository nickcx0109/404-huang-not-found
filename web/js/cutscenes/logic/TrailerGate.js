/** One trailer per fresh gameplay page, before either a solo or online entry. */
export class TrailerGate {
  #pending = true;

  take({ continuing = false, autoplay = false } = {}) {
    if (!this.#pending) return false;
    this.#pending = false;
    return !continuing && !autoplay;
  }
}
