import { ScreenWidget } from './ScreenWidget.js';
import { teamErrorText } from '../../net/teamErrors.js';
import { I18n } from '../../i18n/I18n.js';
import { SeatCard } from './menu/SeatCard.js';
import { TeamSeats, TEAM_SIZE } from './logic/TeamSeats.js';
import { ChapterChoice } from './logic/ChapterChoice.js';
import { InviteButton } from './menu/InviteButton.js';
import { SkillPicker } from './menu/SkillPicker.js';
import { RoomSkillChoice } from './logic/RoomSkillChoice.js';

/**
 * The team room (online only). From the top: the team code, big, with a copy button; how to pass
 * it on; the three seats (who sits there, who hosts, which one is you, or 「等待加入」); then what
 * happens next. Only the host (room.host) gets the start button, the others read 「等房主開始」.
 * Shown until the server's game is running (states 'team-lobby' and 'starting' of NetworkedSession).
 */
export class TeamRoomScreen extends ScreenWidget {
  /**
   * @param {{i18n?: I18n, name?: string, invite?: object}} [options]  `name`: the CSS name, for a screen built on this one;
   *   `invite`: options of the InviteButton (the page URL and the clipboard writer, for tests)
   */
  constructor(doc, { i18n = I18n.default, name = 'team-screen', invite = {} } = {}) {
    super(doc, name, null, { i18n });
    this.title.classList.add('hud-net-code-text');
    this.codeLabel = this.part('p', 'hud-room-label', this.panel);
    this.codeLabel.textContent = this.i18n.t('team.codeTitle');
    const code = this.part('div', 'hud-room-code', this.panel);
    this.copyButton = this.part('button', 'hud-net-copy', code);
    this.copyButton.type = 'button';
    this.copyButton.textContent = this.i18n.t('team.copy');
    this.invite = new InviteButton(doc, { i18n: this.i18n, keys: () => TeamRoomScreen.copyKeys(), ...invite });
    code.appendChild(this.invite.button);
    this.chapterLine = this.part('p', 'hud-room-chapter', this.panel);
    this.roster = this.part('ol', 'hud-net-roster', this.panel);
    this.seats = [];
    for (let slot = 1; slot <= TEAM_SIZE; slot++) {
      const seat = new SeatCard(doc, slot);
      this.roster.appendChild(seat.el);
      this.seats.push(seat);
    }
    this.botNote = this.part('p', 'hud-room-botnote', this.panel);
    this.botNote.textContent = this.i18n.t('team.botNote');
    this.botNote.hidden = true;
    // How well the AI seats play (G80): the room's level, shown while it has AI seats; only the host's buttons work.
    this.skillChoice = new RoomSkillChoice(SkillPicker.LEVELS);
    this.skill = new SkillPicker(doc, this.skillChoice, { i18n: this.i18n });
    this.skill.el.classList.add('hud-room-skill');
    this.skill.el.hidden = true;
    this.skillHostNote = this.part('p', 'hud-net-note', this.skill.el);
    this.skillHostNote.textContent = this.i18n.t('team.skillHostOnly');
    this.skillHostNote.hidden = true;
    this.error = this.part('p', 'hud-net-status is-error', this.panel);
    this.error.setAttribute('aria-live', 'polite');
    const actions = this.part('div', 'hud-room-actions', this.panel);
    this.addBotButton = this.part('button', 'hud-net-addbot', actions);
    this.addBotButton.type = 'button';
    this.addBotButton.textContent = this.i18n.t('team.addBot');
    this.addBotButton.hidden = true;
    this.leaveButton = this.part('button', 'hud-net-leave', actions);
    this.leaveButton.type = 'button';
    this.leaveButton.textContent = this.i18n.t('team.leave');
    // ScreenWidget made the title, the summary, the hint and the button; put everything in reading order.
    code.insertBefore?.(this.title, this.copyButton);
    actions.insertBefore?.(this.button, this.addBotButton);
    for (const node of [this.codeLabel, code, this.invite.field, this.chapterLine, this.summary, this.roster, this.botNote, this.skill.el, this.error, this.hint, actions]) {
      this.panel.appendChild(node);
    }
    this._code = '';
    this._roster = '';
    this.copyButton.onclick = () => this.copy();

    this._unsubscribeScreen.push(this.i18n.onChange(() => {
      this.codeLabel.textContent = this.i18n.t('team.codeTitle');
      this.copyButton.textContent = this.i18n.t('team.copy');
      this.leaveButton.textContent = this.i18n.t('team.leave');
      this.addBotButton.textContent = this.i18n.t('team.addBot');
      this.botNote.textContent = this.i18n.t('team.botNote');
      this.skill.retranslate();
      this.skillHostNote.textContent = this.i18n.t('team.skillHostOnly');
      this.invite.retranslate();
      this._roster = '';
      if (this._lastStatus) this.sync(this._lastStatus);
    }));
  }

  static describe(status, i18n = I18n.default) {
    if (status.state !== 'team-lobby' && status.state !== 'starting') return null;
    // A team that chose heroes stays on the hero select while the game is set up (HeroSelectScreen).
    if (status.state === 'starting' && status.hero) return null;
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

  /** One player as a sentence (read by screen readers): the game ID or name, then who hosts and who you are. */
  static label(player, i18n = I18n.default) {
    const display = player.displayId || player.name;
    return display + (player.bot ? i18n.t('team.botSuffix') : '') + (player.host ? i18n.t('team.hostSuffix') : '')
      + (player.you ? i18n.t('team.youSuffix') : '');
  }

  /** @param {() => void} handler  the start button (it also takes the mouse, like single player) */
  onStart(handler) { this.button.onclick = handler; }

  onLeave(handler) { this.leaveButton.onclick = handler; }

  /** @param {() => void} handler  「新增 AI 隊友」 (the host, in the lobby) */
  onAddBot(handler) { this.addBotButton.onclick = handler; }

  /** @param {(id: string) => void} handler  「移除」 on an AI seat, with that seat's player id */
  onRemoveBot(handler) {
    for (const seat of this.seats) seat.onRemove(handler);
  }

  /** @param {(skill: string) => void} handler  an AI skill button the room does not have yet (the host, in the lobby) */
  onSkill(handler) { this.skillChoice.handler = handler; }

  sync(status) {
    super.sync(status);
    if (this.el.hidden) return;
    this._code = status.teamCode;
    const chapter = ChapterChoice.roomLine(status.level, this.i18n);
    if (this.chapterLine.textContent !== chapter) this.chapterLine.textContent = chapter;
    this.chapterLine.hidden = !chapter;
    // Only a room that still takes members is worth inviting to (the regroup room and hero select refuse: `started`).
    this.invite.show({ code: status.teamCode, level: status.level, open: status.state === 'team-lobby' });
    this.button.disabled = status.state === 'starting';
    // Only the host may start; the others read 「等房主開始」 in the hint instead of a button.
    this.button.hidden = status.isHost === false;
    // The lamp before the hint beats while this player can only wait: for the host, or for the server.
    this.hint.classList.toggle('is-waiting', this.button.hidden || this.button.disabled);
    // AI teammates are the host's to add and remove, and only while the room is still a lobby (the server says `started` after).
    const hosting = status.state === 'team-lobby' && status.isHost !== false;
    this.addBotButton.hidden = !(hosting && TeamSeats.canAddBot(status.roster, this.seats.length));
    this.addBotButton.disabled = status.state === 'starting';
    this.botNote.hidden = !hosting;
    this.syncSkill(status, hosting);
    const roster = JSON.stringify(status.roster) + '_' + status.isHost + '_' + status.state + '_' + this.i18n.locale;
    if (roster !== this._roster) {
      this._roster = roster;
      const seats = TeamSeats.arrange(status.roster, this.seats.length);
      for (let index = 0; index < seats.length; index++) {
        const player = status.roster?.[index];
        const label = player ? this.constructor.label(player, this.i18n) : this.i18n.t('team.seat.empty');
        this.seats[index].show(seats[index], this.i18n, label, { removable: hosting && seats[index].bot });
      }
    }
    const notice = status.notice ? teamErrorText(status.notice, this.i18n) : '';
    if (this.error.textContent !== notice) this.error.textContent = notice;
  }

  /**
   * The AI skill row (G80): shown before the run while the room has an AI seat, with the room's level selected.
   * Everyone sees it; the host may press it in the lobby, the others read 「由房主選擇」 under disabled buttons.
   */
  syncSkill(status, hosting) {
    const before = status.state === 'team-lobby' || status.state === 'starting';
    this.skill.el.hidden = !(before && (status.roster ?? []).some(player => player.bot));
    if (this.skillChoice.show(status.botSkill)) this.skill.refresh();
    const locked = !hosting || status.state === 'starting';
    for (const button of this.skill.buttons.values()) button.disabled = locked;
    this.skillHostNote.hidden = this.skill.el.hidden || status.isHost !== false;
  }

  /** The keys that copy a selection on this machine: ⌘C on Apple systems, Ctrl+C elsewhere. */
  static copyKeys(platform = globalThis.navigator?.platform ?? '') {
    return /Mac|iPhone|iPad/.test(platform) ? '\u2318C' : 'Ctrl+C';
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
      this.copyButton.textContent = this.i18n.t('team.copyFailed', { keys: TeamRoomScreen.copyKeys() });
      return false;
    }
  }

  dispose() {
    this.copyButton.onclick = null;
    this.invite.dispose();
    this.leaveButton.onclick = null;
    this.addBotButton.onclick = null;
    this.skill.dispose();
    this.skillChoice.handler = null;
    for (const seat of this.seats) seat.dispose();
    super.dispose();
  }
}
