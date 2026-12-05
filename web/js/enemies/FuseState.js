/** A one-shot countdown on simulation time. Reset when the owner returns to its pool. */
export class FuseState {
  constructor(seconds) {
    this.seconds = seconds;
    this.reset();
  }

  get burning() { return this.endsAt !== null; }

  ignite(time) {
    if (this.burning || this.detonated) return false;
    this.endsAt = time + this.seconds;
    return true;
  }

  ready(time) {
    return this.burning && time + 1e-9 >= this.endsAt;
  }

  detonate() {
    if (!this.burning) return false;
    this.endsAt = null;
    this.detonated = true;
    return true;
  }

  reset() {
    this.endsAt = null;
    this.detonated = false;
  }
}
