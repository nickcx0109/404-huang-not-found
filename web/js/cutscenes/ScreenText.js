/**
 * Words that belong to the picture and not to anybody's voice: a warning that
 * jumps up over the stage. A shot asks for them with `onScreen: { style, lines }` in its JSON, and they are
 * drawn on the shot itself, never in the caption bar.
 */
export class ScreenText {
  static STYLES = Object.freeze(['alert']);

  /** @param {{style?: string, lines: string[]}} spec  @param {Document} [doc] */
  static element(spec, doc = globalThis.document) {
    const style = ScreenText.STYLES.includes(spec.style) ? spec.style : ScreenText.STYLES[0];
    const box = doc.createElement('div');
    box.className = `cs-screen-text cs-screen-text--${style}`;
    for (const line of spec.lines ?? []) {
      const row = doc.createElement('span');
      row.textContent = line;
      box.appendChild(row);
    }
    return box;
  }
}
