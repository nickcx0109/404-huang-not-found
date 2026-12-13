import { ScreenWidget } from './ScreenWidget.js';
import { teamErrorText } from '../../net/teamErrors.js';
import { I18n } from '../../i18n/I18n.js';
import { SeatCard } from './menu/SeatCard.js';
import { TeamSeats, TEAM_SIZE } from './logic/TeamSeats.js';
import { ChapterChoice } from './logic/ChapterChoice.js';
import { InviteButton } from './menu/InviteButton.js';
import { SkillPicker } from './menu/SkillPicker.js';
import { StartLevelPicker } from './menu/StartLevelPicker.js';
import { RoomStartChoice } from './logic/RoomStartChoice.js';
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
    this.startChoice = new RoomStartChoice();
    this.startLevel = new StartLevelPicker(doc, this.startChoice, { i18n: this.i18n });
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
    this.skillHostNote = this.part('p', 'hud-room-hostnote hud-net-note', this.panel);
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
    for (const node of [this.codeLabel, code, this.invite.field, this.chapterLine, this.startLevel.el, this.summary, this.roster, this.botNote,
      this.skill.el, this.skillHostNote, this.error, this.hint, actions]) {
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
      this.startLevel.retranslate();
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

  /** One player as a sentence (read by screen readers): the name, then who hosts and who you are. */
  static label(player, i18n = I18n.default) {
    return player.name + (player.bot ? i18n.t('team.botSuffix') : '') + (player.host ? i18n.t('team.hostSuffix') : '')
      + (player.you ? i18n.t('team.youSuffix') : '');
  }

  /** @param {() => void} handler  the start button (it also takes the mouse, like single player) */
  onStart(handler) { this.button.onclick = handler; }

  onLeave(handler) { this.leaveButton.onclick = handler; }

  /** @param {() => void} handler  「新增 AI 隊友」 (the host, in the lobby) */
  onAddBot(handler) {
    this.addBotButton.onclick = () => {
      if (!this.addBotButton.hidden && !this.addBotButton.disabled) handler();
    };
  }

  /** @param {(id: string) => void} handler  「移除」 on an AI seat, with that seat's player id */
  onRemoveBot(handler) {
    for (const seat of this.seats) seat.onRemove(handler);
  }

  /** @param {(level: string) => void} handler  request a starting level (the host, in the lobby) */
  onStartLevel(handler) { this.startChoice.handler = handler; }

  /** @param {(skill: string) => void} handler  an AI skill button the room does not have yet (the host, in the lobby) */
  onSkill(handler) { this.skillChoice.handler = handler; }

  sync(status) {
    super.sync(status);
    if (this.el.hidden) return;
    this._code = status.teamCode;
    this.startLevel.sync(status);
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
    const bots = TeamSeats.botControls(status, this.seats.length);
    this.addBotButton.hidden = !bots.showAdd;
    this.addBotButton.disabled = !bots.canEdit;
    this.botNote.hidden = !bots.inLobby;
    this.skillHostNote.hidden = !bots.showHostNote;
    this.syncSkill(status.botSkill, bots);
    const roster = JSON.stringify(status.roster) + '_' + status.isHost + '_' + status.state + '_' + this.i18n.locale;
    if (roster !== this._roster) {
      this._roster = roster;
      const seats = TeamSeats.arrange(status.roster, this.seats.length);
      for (let index = 0; index < seats.length; index++) {
        const player = status.roster?.[index];
        const label = player ? this.constructor.label(player, this.i18n) : this.i18n.t('team.seat.empty');
        this.seats[index].show(seats[index], this.i18n, label, {
          showRemove: bots.inLobby && seats[index].bot,
          removeDisabled: !bots.canEdit,
        });
      }
    }
    const notice = status.notice ? teamErrorText(status.notice, this.i18n) : '';
    if (this.error.textContent !== notice) this.error.textContent = notice;
  }

  /**
   * The AI skill row (G80): shown before the run while the room has an AI seat, with the room's level selected.
   * The host may edit the level while the row is visible in the lobby.
   */
  syncSkill(level, { showSkill, canEdit }) {
    this.skill.el.hidden = !showSkill;
    this.skillChoice.locked = !showSkill || !canEdit;
    if (this.skillChoice.show(level)) this.skill.refresh();
    for (const button of this.skill.buttons.values()) button.disabled = this.skillChoice.locked;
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
    this.startLevel.dispose();
    this.skillChoice.handler = null;
    for (const seat of this.seats) seat.dispose();
    super.dispose();
  }
}
