/**
 * Puts text on the clipboard: the async Clipboard API first, `execCommand('copy')` second.
 * Both are injected, so it is tested without a DOM. The second matters because
 * `navigator.clipboard` does not exist on plain-http pages that are not localhost (a LAN test),
 * where `execCommand` still works.
 */
export class ClipboardWriter {
  #clipboard;
  #legacy;

  /**
   * @param {{clipboard?: () => ({writeText(text: string): Promise<void>}|null),
   *          legacy?: (text: string) => boolean}} [parts]
   */
  constructor({ clipboard = () => null, legacy = () => false } = {}) {
    this.#clipboard = clipboard;
    this.#legacy = legacy;
  }

  /** 'copied' or 'failed'. Never throws. */
  async write(text) {
    if (typeof text !== 'string' || text === '') return 'failed';
    try {
      const clipboard = this.#clipboard();
      if (clipboard?.writeText) {
        await clipboard.writeText(text);
        return 'copied';
      }
    } catch {
      // Refused (permissions, focus): try the old way.
    }
    try {
      if (this.#legacy(text) === true) return 'copied';
    } catch {
      // Falls through to 'failed'.
    }
    return 'failed';
  }

  /** The page's writer: `navigator.clipboard` is read at write time, `legacyCopy` is the fallback. */
  static forPage(doc) {
    return new ClipboardWriter({
      clipboard: () => globalThis.navigator?.clipboard ?? null,
      legacy: text => ClipboardWriter.legacyCopy(doc, text),
    });
  }

  /** Copies through a hidden readonly textarea. False when the page cannot, or it throws. */
  static legacyCopy(doc, text) {
    if (!doc?.body || typeof doc.execCommand !== 'function') return false;
    const area = doc.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-100em';
    area.style.opacity = '0';
    doc.body.appendChild(area);
    try {
      area.select();
      return doc.execCommand('copy') === true;
    } catch {
      return false;
    } finally {
      area.remove();
    }
  }
}
