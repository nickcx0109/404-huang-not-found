import { TeamRoomScreen } from './TeamRoomScreen.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The team room again after a lost game (online only, NetworkedSession state 'team-regroup'):
 * the same code, seats and leave button, but nobody waits for the host. Every player has the
 * 「準備」 button, which they may take back (「取消準備」); the seats say who is ready, and the
 * server starts the level over once all of them are.
 */
export class ReadyRoomScreen extends TeamRoomScreen {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, { i18n, name: 'ready-screen' });
    this.el.classList.add('hud-team-screen');
  }

  static describe(status, i18n = I18n.default) {
    if (status.state !== 'team-regroup') return null;
    const roster = status.roster ?? [];
    const counts = { ready: roster.filter(player => player.ready).length, total: roster.length };
    return {
      title: status.teamCode || '----',
      summary: i18n.t('team.regroup.summary'),
      hint: i18n.t(status.ready ? 'team.regroup.waiting' : 'team.regroup.hint', counts),
      action: i18n.t(status.ready ? 'team.regroup.cancel' : 'team.regroup.ready'),
      ready: Boolean(status.ready),
    };
  }

  /** A seat read aloud: the usual label, and whether that player is ready. */
  static label(player, i18n = I18n.default) {
    return TeamRoomScreen.label(player, i18n) + (player.ready ? i18n.t('team.readySuffix') : '');
  }

  /** @param {(ready: boolean) => void} handler  called with what this player now says: ready, or not any more */
  onReady(handler) {
    this.button.onclick = () => handler(!this._lastStatus?.ready);
  }

  /** The start button of the team room is everyone's ready button here. */
  onStart(handler) {}

  sync(status) {
    super.sync(status);
    if (this.el.hidden) return;
    this.button.hidden = false;
    this.button.disabled = false;
    this.button.classList.toggle('is-ready', Boolean(status.ready));
    // The lamp before the hint beats while this player waits for the others.
    this.hint.classList.toggle('is-waiting', Boolean(status.ready));
  }
}
