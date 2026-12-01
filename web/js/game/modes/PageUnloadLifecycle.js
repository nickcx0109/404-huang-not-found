/**
 * Runs `onUnload` once when the page actually unloads (`pagehide` with `persisted !== true`).
 * When the browser freezes the page into BFCache (`event.persisted === true`), teardown is
 * skipped and the listener stays attached so a BFCache restore keeps the live mode and online
 * seat intact while a later non-persisted unload still cleans up.
 */
export class PageUnloadLifecycle {
  /**
   * @param {{addEventListener(type: string, fn: Function): void, removeEventListener(type: string, fn: Function): void}} target
   * @param {() => void} onUnload
   */
  constructor(target, onUnload) {
    this.target = target;
    this.onUnload = onUnload;
    this.disposed = false;
    this._onPageHide = event => {
      if (event?.persisted) return;
      this.dispose();
      this.onUnload();
    };
    target.addEventListener('pagehide', this._onPageHide);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.target.removeEventListener('pagehide', this._onPageHide);
  }
}
