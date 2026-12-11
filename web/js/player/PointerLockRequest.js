/** Requests raw mouse movement, with an ordinary pointer lock as a fallback. */
export class PointerLockRequest {
  constructor(element, doc) {
    this.element = element;
    this.doc = doc;
    this.pending = null;
    this.disposed = false;
    this.cancelAttempt = null;
  }

  get locked() {
    return this.doc.pointerLockElement === this.element;
  }

  request() {
    if (this.disposed || this.locked || !this.element.requestPointerLock) return;
    this.pending ??= this._request();
    return this.pending;
  }

  async _request() {
    try {
      await this._attempt({ unadjustedMovement: true });
    } catch {
      if (this.disposed || this.locked) return;
      try {
        await this._attempt();
      } catch {
        // A refused lock leaves the menu up so the next click can try again.
      }
    } finally {
      this.pending = null;
    }
  }

  async _attempt(options) {
    const result = options
      ? this.element.requestPointerLock(options)
      : this.element.requestPointerLock();
    if (result?.then) return result;
    if (this.locked) return;

    // Older implementations report success or failure via document events only.
    return new Promise((resolve, reject) => {
      const finish = callback => {
        this.doc.removeEventListener('pointerlockchange', onChange);
        this.doc.removeEventListener('pointerlockerror', onError);
        this.cancelAttempt = null;
        callback();
      };
      const onChange = () => { if (this.locked) finish(resolve); };
      const onError = () => finish(reject);
      this.cancelAttempt = () => finish(resolve);
      this.doc.addEventListener('pointerlockchange', onChange);
      this.doc.addEventListener('pointerlockerror', onError);
    });
  }

  dispose() {
    this.disposed = true;
    this.cancelAttempt?.();
  }
}
