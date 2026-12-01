import { ScreenWidget } from './ScreenWidget.js';
import { teamErrorText } from '../../net/teamErrors.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The team room (online only): the team code, big and easy to copy, who has joined, and the
 * start and leave buttons. Shown until the server's game is running (states 'team-lobby' and
 * 'starting' of NetworkedSession). Only the host (room.host) sees the start button.
 */
export class TeamRoomScreen extends ScreenWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'team-screen', null, { i18n });
    this.title.classList.add('hud-net-code-text');
    this.copyButton = this.part('button', 'hud-net-copy', this.panel);
    this.copyButton.type = 'button';
    this.copyButton.textContent = this.i18n.t('team.copy');
    this.panel.insertBefore?.(this.copyButton, this.summary);
    this.roster = this.part('ol', 'hud-net-roster', this.panel);
    this.panel.insertBefore?.(this.roster, this.hint);
    this.error = this.part('p', 'hud-net-status is-error', this.panel);
    this.error.setAttribute('aria-live', 'polite');
    this.leaveButton = this.part('button', 'hud-net-leave', this.panel);
    this.leaveButton.type = 'button';
    this.leaveButton.textContent = this.i18n.t('team.leave');
    this._code = '';
    this._roster = '';
    this.copyButton.onclick = () => this.copy();

    this._unsubscribeScreen.push(this.i18n.onChange(() => {
      this.copyButton.textContent = this.i18n.t('team.copy');
      this.leaveButton.textContent = this.i18n.t('team.leave');
      this._roster = '';
      if (this._lastStatus) this.sync(this._lastStatus);
    }));
  }

  static describe(status, i18n = I18n.default) {
    if (status.state !== 'team-lobby' && status.state !== 'starting') return null;
    const starting = status.state === 'starting';
    const host = status.isHost !== false;
    const waiting = host ? i18n.t('team.waitingHostReady') : i18n.t('team.waitingHost');
    return {
      title: status.teamCode || '----',
      summary: i18n.t('team.summary'),
      hint: starting ? i18n.t('team.starting') : waiting,
      action: starting ? i18n.t('team.actionStarting') : i18n.t('team.startGame'),
      host,
    };
  }

  /** Roster line for one player: displayId (or legacy name), then who hosts and who you are. */
  static label(player, i18n = I18n.default) {
    const display = player.displayId || player.name;
    return display + (player.host ? i18n.t('team.hostSuffix') : '') + (player.you ? i18n.t('team.youSuffix') : '');
  }

  /** @param {() => void} handler  the start button (it also takes the mouse, like single player) */
  onStart(handler) { this.button.onclick = handler; }

  onLeave(handler) { this.leaveButton.onclick = handler; }

  sync(status) {
    super.sync(status);
    if (this.el.hidden) return;
    this._code = status.teamCode;
    this.button.disabled = status.state === 'starting';
    // Only the host may start; the others read 「等房主開始」 in the hint instead of a button.
    this.button.hidden = status.isHost === false;
    const roster = JSON.stringify(status.roster) + '_' + this.i18n.locale;
    if (roster !== this._roster) {
      this._roster = roster;
      this.roster.textContent = '';
      for (let slot = 0; slot < 3; slot++) {
        const player = status.roster?.[slot];
        const item = this.part('li', 'hud-net-player is-slot-' + (slot + 1), this.roster);
        item.textContent = player ? TeamRoomScreen.label(player, this.i18n) : this.i18n.t('team.waitingTeammate');
        if (!player) item.classList.add('is-empty');
      }
    }
    const notice = status.notice ? teamErrorText(status.notice, this.i18n) : '';
    if (this.error.textContent !== notice) this.error.textContent = notice;
  }

  /** Copies the code to the clipboard, or selects it where the clipboard is not allowed. */
  async copy() {
    const code = this._code;
    if (!code) return false;
    try {
      await globalThis.navigator.clipboard.writeText(code);
      this.copyButton.textContent = this.i18n.t('team.copied');
      return true;
    } catch {
      const selection = this.doc.getSelection?.();
      if (selection && this.doc.createRange) {
        const range = this.doc.createRange();
        range.selectNodeContents(this.title);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      this.copyButton.textContent = this.i18n.t('team.copyFailed');
      return false;
    }
  }

  dispose() {
    this.copyButton.onclick = null;
    this.leaveButton.onclick = null;
    super.dispose();
  }
}
