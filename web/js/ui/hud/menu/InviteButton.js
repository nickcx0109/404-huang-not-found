import { ClipboardWriter } from '../logic/ClipboardWriter.js';
import { TeamLinks } from '../../../net/TeamLinks.js';
import { I18n } from '../../../i18n/I18n.js';

/**
 * 「複製邀請連結」 and, when nothing could be copied, a readonly field that shows the link already
 * selected. The page URL and the clipboard are read when used, never in the constructor.
 */
export class InviteButton {
  #state = 'idle';

  /**
   * @param {Document} doc
   * @param {{i18n?: I18n, writer?: ClipboardWriter, href?: () => string|null, keys?: () => string}} [options]
   *   href: the current page URL; keys: the copy shortcut text shown when copying failed
   */
  constructor(doc, {
    i18n = I18n.default,
    writer = ClipboardWriter.forPage(doc),
    href = () => globalThis.location?.href ?? null,
    keys = () => 'Ctrl+C',
  } = {}) {
    this.i18n = i18n;
    this.writer = writer;
    this.href = href;
    this.keys = keys;
    this.link = null;
    this.button = doc.createElement('button');
    this.button.type = 'button';
    this.button.className = 'hud-net-copy hud-net-invite';
    this.button.hidden = true;
    this.button.onclick = () => this.copy();
    this.field = doc.createElement('input');
    this.field.type = 'text';
    this.field.readOnly = true;
    this.field.hidden = true;
    this.field.className = 'hud-net-input hud-net-invite-link';
    // Ctrl+C in the field must not reach the game.
    this.field.addEventListener?.('keydown', event => event.stopPropagation());
    this.field.addEventListener?.('keyup', event => event.stopPropagation());
    this.retranslate();
  }

  /** Builds the link for this room; `open` says whether the room still takes members. */
  show({ code, level, open }) {
    const link = TeamLinks.invite({ href: this.href(), code, level });
    this.button.hidden = !open || !link;
    if (link !== this.link) {
      this.link = link;
      this.#state = 'idle';
      this.field.hidden = true;
      this.retranslate();
    }
  }

  /** 'copied' or 'failed'; on failure the link is shown selected to copy by hand. */
  async copy() {
    if (!this.link) return 'failed';
    const result = await this.writer.write(this.link);
    this.#state = result === 'copied' ? 'copied' : 'failed';
    if (result === 'copied') {
      this.field.hidden = true;
    } else {
      this.field.value = this.link;
      this.field.hidden = false;
      this.field.select?.();
      this.field.focus?.();
    }
    this.retranslate();
    return result;
  }

  retranslate() {
    const t = this.i18n.t.bind(this.i18n);
    this.button.textContent = this.#state === 'copied' ? t('team.inviteCopied')
      : this.#state === 'failed' ? t('team.inviteFailed', { keys: this.keys() })
      : t('team.invite');
    this.button.setAttribute('title', t('team.inviteNote'));
  }

  dispose() {
    this.button.onclick = null;
  }
}
