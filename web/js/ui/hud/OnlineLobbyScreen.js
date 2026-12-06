import { MenuScreen } from './MenuScreen.js';
import { TeamCode, TEAM_CODE_LENGTH } from '../../net/TeamCode.js';
import { I18n } from '../../i18n/I18n.js';
import { ChapterCatalog } from '../../level/ChapterCatalog.js';
import { ChapterChoice } from './logic/ChapterChoice.js';
import { ChapterPicker } from './menu/ChapterPicker.js';

/**
 * The multiplayer entry. On top it shows who you will be in the room (the name and, with a
 * PlayerProfile, the #1234 tag of the game ID); under it the two ways in stand side by side: 「我要開隊」 with 「建立隊伍」, and
 * 「我有編號」 with a 4-character code field and 「加入隊伍」. One status line under both says what
 * the server is doing or why it said no. What the buttons do is set with `onTeam`.
 */
export class OnlineLobbyScreen extends MenuScreen {
  /**
   * @param {Document} doc
   * @param {{names?: PlayerName, profile?: PlayerProfile, i18n?: I18n, chapters?: ChapterCatalog, level?: string|null}} options
   *   `level`: the page's ?level=, which preselects its chapter
   */
  constructor(doc, { names = null, profile = null, i18n = I18n.default, chapters = ChapterCatalog.standard(), level = null }) {
    super(doc, i18n.t('online.title'));
    this.el.classList.add('hud-multiplayer-panel');
    this.i18n = i18n;
    this.names = names;
    this.profile = profile;
    const team = this.part('div', 'hud-net');
    this.heading = this.part('p', 'hud-net-label', team);
    this.heading.textContent = i18n.t('online.heading');
    const row = this.part('div', 'hud-net-row hud-net-identity', team);
    this.nameLabel = this.part('span', 'hud-net-field-label', row);
    this.nameInput = this._input(row, 'hud-net-name', i18n.t('online.namePlaceholder'), 24);
    this.nameInput.value = profile ? profile.name : (names?.load() ?? '');
    this.tagEl = null;
    if (profile) {
      this.tagEl = this.part('span', 'hud-net-tag', row);
      this.tagEl.textContent = '#' + profile.tag;
      this._unsubscribe.push(profile.onChange(() => {
        this.nameInput.value = profile.name;
        this.tagEl.textContent = '#' + profile.tag;
      }));
    }
    this.nameNote = this.part('p', 'hud-net-note', team);
    const choices = this.part('div', 'hud-net-choices', team);
    this.createChoice = this._choice(choices);
    this.chapter = new ChapterChoice(chapters, level);
    this.picker = new ChapterPicker(doc, this.chapter, { i18n });
    this.createChoice.el.appendChild(this.picker.el);
    this.createButton = this._button(this.createChoice.el, i18n.t('online.createTeam'));
    this.or = this.part('span', 'hud-net-or', choices);
    this.joinChoice = this._choice(choices);
    const join = this.part('div', 'hud-net-row hud-net-join', this.joinChoice.el);
    this.codeInput = this._input(join, 'hud-net-code', i18n.t('online.codePlaceholder'), TEAM_CODE_LENGTH);
    this.codeInput.setAttribute('autocapitalize', 'characters');
    this.joinButton = this._button(join, i18n.t('online.joinTeam'));
    this.status = this.part('p', 'hud-net-status', team);
    this.status.setAttribute('aria-live', 'polite');
    this._statusMessage = null;
    this.backButton = this.addButton(i18n.t('online.back'), () => this._back?.());
    this.backButton.className = 'hud-net-back-action';
    this._describe();
    this.codeInput.addEventListener('input', () => {
      const code = TeamCode.normalize(this.codeInput.value);
      if (code !== this.codeInput.value) this.codeInput.value = code;
    });
    this._handlers = null;
    this.createButton.onclick = () => this._create();
    this.joinButton.onclick = () => this._join();
    this.codeInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') this._join();
    });

    this._unsubscribe.push(i18n.onChange(() => this.retranslate()));
  }

  retranslate() {
    this.setTitle(this.i18n.t('online.title'));
    this.heading.textContent = this.i18n.t('online.heading');
    this.picker.retranslate();
    this.nameInput.setAttribute('aria-label', this.i18n.t('online.namePlaceholder'));
    this.createButton.textContent = this.i18n.t('online.createTeam');
    this.codeInput.placeholder = this.i18n.t('online.codePlaceholder');
    this.codeInput.setAttribute('aria-label', this.i18n.t('online.codePlaceholder'));
    this.joinButton.textContent = this.i18n.t('online.joinTeam');
    this.backButton.textContent = this.i18n.t('online.back');
    this.status.textContent = this._statusMessage?.(this.i18n) ?? '';
    this._describe();
  }

  /** The words that explain the screen: who you are in the room and what each way in does. */
  _describe() {
    const t = key => this.i18n.t(key);
    const fallback = this.profile?.fallback ?? this.names?.fallback ?? 'PLAYER';
    this.nameLabel.textContent = t('online.nameLabel');
    // The empty field shows the name you get without typing one.
    this.nameInput.placeholder = fallback;
    this.nameNote.textContent = this.i18n.t('online.nameNote', { fallback });
    this.createChoice.title.textContent = t('online.create.title');
    this.createChoice.note.textContent = t('online.create.note');
    this.or.textContent = t('online.or');
    this.joinChoice.title.textContent = t('online.join.title');
    this.joinChoice.note.textContent = t('online.join.note');
  }

  onBack(handler) { this._back = handler; }

  get blocksBack() { return this.backButton.disabled; }

  /** @param {{create(name: string, displayId?: string, level?: string|null): void, join(name: string, code: string, displayId?: string): void}} handlers */
  onTeam(handlers) {
    this._handlers = handlers;
  }

  /** An invite link brought the player here: the code is filled in and one press of 「加入隊伍」 is left. */
  prefill(code) {
    const clean = TeamCode.normalize(code);
    if (!TeamCode.isValid(clean)) return false;
    this.codeInput.value = clean;
    this.setStatus(i18n => i18n.t('online.invited', { code: clean }));
    return true;
  }

  /** Keeps the message renderer so visible status text can follow language changes. */
  setStatus(message, { busy = false, error = false } = {}) {
    this._statusMessage = typeof message === 'function' ? message : () => message;
    this.status.textContent = this._statusMessage(this.i18n) ?? '';
    this.status.classList.toggle('is-error', error);
    this.status.classList.toggle('is-busy', busy);
    this.backButton.disabled = busy;
    this.createButton.disabled = busy;
    this.joinButton.disabled = busy;
    this.picker.setDisabled(busy);
  }

  enter() {
    if (this.profile) {
      this.nameInput.value = this.profile.name;
      if (this.tagEl) this.tagEl.textContent = '#' + this.profile.tag;
    }
    super.enter();
  }

  _create() {
    if (!this._handlers) return;
    if (this.profile) {
      const { name, displayId } = this.profile.resolve(this.nameInput.value);
      this.nameInput.value = name;
      this._handlers.create(name, displayId, this.chapter.level);
      return;
    }
    this._handlers.create(this.names.use(this.nameInput.value), undefined, this.chapter.level);
  }

  _join() {
    if (!this._handlers || this.joinButton.disabled) return;
    const code = TeamCode.normalize(this.codeInput.value);
    if (!TeamCode.isValid(code)) {
      this.setStatus(i18n => i18n.t('online.badCode', { length: TEAM_CODE_LENGTH }), { error: true });
      this.codeInput.focus?.();
      return;
    }
    if (this.profile) {
      const { name, displayId } = this.profile.resolve(this.nameInput.value);
      this.nameInput.value = name;
      this._handlers.join(name, code, displayId);
      return;
    }
    this._handlers.join(this.names.use(this.nameInput.value), code);
  }

  _input(parent, className, placeholder, maxLength) {
    const input = this.part('input', 'hud-net-input ' + className, parent);
    input.type = 'text';
    input.placeholder = placeholder;
    input.maxLength = maxLength;
    input.setAttribute('aria-label', placeholder);
    input.spellcheck = false;
    // Typing a name must not walk the player, reload or restart the game.
    input.addEventListener('keydown', event => event.stopPropagation());
    input.addEventListener('keyup', event => event.stopPropagation());
    return input;
  }

  /** One of the two ways in: a boxed title and note; its controls are added by the caller. */
  _choice(parent) {
    const el = this.part('section', 'hud-net-choice', parent);
    return { el, title: this.part('h2', 'hud-net-choice__title', el), note: this.part('p', 'hud-net-choice__note', el) };
  }

  _button(parent, text) {
    const button = this.part('button', 'hud-screen-action hud-net-action', parent);
    button.type = 'button';
    button.textContent = text;
    return button;
  }

  dispose() {
    this.createButton.onclick = null;
    this.joinButton.onclick = null;
    this.picker.dispose();
    this._handlers = null;
    super.dispose();
  }
}
