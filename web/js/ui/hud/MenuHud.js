import { HudWidget } from './HudWidget.js';
import { MenuScreen } from './MenuScreen.js';
import { MainMenuScreen } from './MainMenuScreen.js';
import { ChapterSelectScreen } from './ChapterSelectScreen.js';
import { IntroScreen } from './IntroScreen.js';
import { ProfileScreen } from './ProfileScreen.js';
import { SettingsScreen } from './SettingsScreen.js';
import { SoloSetupScreen } from './SoloSetupScreen.js';
import { KeyHints } from './menu/KeyHints.js';
import { FocusRing } from './menu/FocusRing.js';
import { MenuRouter } from './logic/MenuRouter.js';
import { SecretKeySequence } from './logic/SecretKeySequence.js';
import { I18n } from '../../i18n/I18n.js';

/** Hosts the registered pre-game menu states in one HUD overlay. */
export class MenuHud extends HudWidget {
  #router = new MenuRouter();
  #screens = new Map();
  #start = null;
  /** True while the multiplayer entry should open as soon as the main menu is reached. */
  #thenMultiplayer = false;
  /** The story's start while it waits for the cutscene check, so a double press launches once. */
  #launching = null;

  /**
   * @param {Document} doc
   * @param {MenuScreen|null} multiplayer  the wired multiplayer entry, or null without a server
   * @param {{openMultiplayer?: boolean, settings?: Settings, qualityOverride?: string|null, i18n?: I18n,
   *   profile?: PlayerProfile|null, intro?: boolean, chapters?: object|null, soloSquad?: {settings: Settings}|null}} [options]
   *   intro: open with the title sequence;
   *   chapters: { catalog, openings, currentLevel, launcher, selectable? } makes 「單人模式」 start the
   *   story at its first chapter (its opening cutscene, then the chapter); the chapter select is hidden
   *   behind C pressed five times on the main menu (SecretKeySequence), or opened by 「單人模式」 itself
   *   with `selectable` (`?chapters=1`). Without it the button starts the loaded level at once.
   *   soloSquad: { settings } puts the solo setup screen (AI teammates, G70) between 「單人模式」 and all of that;
   *   without it the button starts as it always did.
   */
  constructor(doc, multiplayer = null, { openMultiplayer = false, settings, qualityOverride, i18n = I18n.default, profile = null, intro = false, chapters = null, soloSquad = null } = {}) {
    super(doc, 'menu');
    this.el.className += ' hud-screen';
    this.el.hidden = true;
    this.attention.pin(true);
    this.i18n = i18n;
    this.profile = profile;

    const back = () => this.back();
    const start = () => this.#start?.();
    const soloStart = !chapters ? start
      : chapters.selectable ? () => this.go('chapters')
        : () => this.#startStory(chapters, start);
    const solo = soloSquad ? () => this.go('solo') : soloStart;
    const actions = [
      { id: 'solo', labelKey: 'menu.solo', label: '單人模式', activate: solo },
      { id: 'multiplayer', labelKey: 'menu.multiplayer', label: '多人模式', activate: () => this.go('multiplayer') },
      { id: 'settings', labelKey: 'menu.settings', label: '設定', activate: () => this.go('settings') },
    ];
    if (profile) {
      this.register('profile', new ProfileScreen(doc, profile, () => {
        this.replace('main');
        this.#enterMultiplayerIfAsked();
      }, { i18n }));
    }
    // The chapter select is for demos and development: no entry or key hint leads there.
    const shortcuts = chapters ? [{ sequence: new SecretKeySequence(), activate: () => this.go('chapters') }] : [];
    this.register('main', new MainMenuScreen(doc, actions, { i18n, profile, shortcuts }));
    this.register('settings', new SettingsScreen(doc, back, settings, qualityOverride, { i18n }));
    if (soloSquad) {
      this.register('solo', new SoloSetupScreen(doc, { settings: soloSquad.settings, onStart: soloStart, onBack: back, i18n }));
    }
    if (chapters) {
      this.register('chapters', new ChapterSelectScreen(doc, {
        catalog: chapters.catalog, openings: chapters.openings, currentLevel: chapters.currentLevel, i18n,
        onChoose: chapter => chapters.launcher.launch(chapter, start),
        onPlayCurrent: start,
        onBack: back,
      }));
    }
    if (multiplayer) {
      multiplayer.onBack(back);
    } else {
      multiplayer = new MenuScreen(doc, i18n.t('menu.multiplayer'));
      const summary = multiplayer.part('p', 'hud-screen-summary');
      summary.textContent = i18n.t('menu.noServer');
      const backBtn = multiplayer.addButton(i18n.t('menu.back'), back);
      this._unsubscribe.push(i18n.onChange(() => {
        multiplayer.setTitle(i18n.t('menu.multiplayer'));
        summary.textContent = i18n.t('menu.noServer');
        backBtn.textContent = i18n.t('menu.back');
      }));
    }
    this.register('multiplayer', multiplayer);

    // Under every screen: what the keys do.
    this.hints = new KeyHints(doc, [
      { id: 'move', keys: ['\u2191', '\u2193'], labelKey: 'menu.hint.move' },
      { id: 'confirm', keys: ['Enter'], labelKey: 'menu.hint.confirm' },
      { id: 'back', keys: ['Esc'], labelKey: 'menu.hint.back' },
    ], i18n);
    this.el.appendChild(this.hints.el);
    this._unsubscribe.push(i18n.onChange(() => this.hints.retranslate()));

    // Where a visit begins: a first-time player names themselves, everyone else gets the main menu.
    // A page that asks for the multiplayer entry (back from a team, or an invite link) gets it
    // right after, so a first-time player names themselves before they enter a room.
    const first = profile && !profile.hasName ? 'profile' : 'main';
    this.#thenMultiplayer = openMultiplayer;
    const begin = () => {
      this.replace(first);
      if (first === 'main') this.#enterMultiplayerIfAsked();
    };
    if (intro && !openMultiplayer) {
      this.register('intro', new IntroScreen(doc, begin, { i18n }));
      this.go('intro');
    } else {
      begin();
    }

    this.handleKey = event => {
      if (this.el.hidden || event.isComposing) return;
      if (this.#screens.get(this.#router.current).onKey(event)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.back();
        return;
      }
      // Tab walks the same ring as the arrows, so the focus never leaves the menu for the page behind it.
      const step = FocusRing.stepFor(event);
      if (!step) return;
      event.preventDefault();
      event.stopPropagation();
      this.#screens.get(this.#router.current).focus(step);
    };
    doc.addEventListener?.('keydown', this.handleKey, true);
  }

  register(id, screen) {
    this.#router.register(id, screen);
    this.#screens.set(id, screen.mount(this.el));
  }

  go(id) {
    const moved = this.#router.go(id);
    this.#showHints();
    return moved;
  }

  back() {
    if (this.#screens.get(this.#router.current)?.blocksBack) return false;
    const moved = this.#router.back();
    this.#showHints();
    return moved;
  }

  /**
   * 「單人模式」: the story from its first chapter, as ChapterLauncher starts any chapter. The
   * answer about cutscenes may still be on its way (ChapterOpenings.probe), so it is awaited first;
   * a second press meanwhile does nothing.
   */
  #startStory(chapters, start) {
    if (this.#launching) return this.#launching;
    const [first] = chapters.catalog.list();
    if (!first) {
      start();
      return Promise.resolve('started');
    }
    this.#launching = Promise.resolve(chapters.openings?.ready)
      .catch(() => {})
      .then(() => chapters.launcher.launch(first, start))
      .finally(() => { this.#launching = null; });
    return this.#launching;
  }

  #enterMultiplayerIfAsked() {
    if (!this.#thenMultiplayer) return;
    this.#thenMultiplayer = false;
    this.go('multiplayer');
  }

  /** Shows `id` in place of the current screen, which Esc will not come back to. */
  replace(id) {
    const moved = this.#router.replace(id);
    this.#showHints();
    return moved;
  }

  /** The Esc hint is shown only where Esc leads somewhere: not on the first screen, not while a screen holds the player. */
  #showHints() {
    const screen = this.#screens.get(this.#router.current);
    if (!this.hints) return;
    this.hints.el.hidden = Boolean(screen?.hidesHints);
    this.hints.show('back', this.#router.canGoBack && !screen?.blocksBack);
  }

  onStartClick(handler) { this.#start = handler; }

  get blocksStart() { return !this.el.hidden; }

  sync(status) {
    const wasHidden = this.el.hidden;
    this.el.hidden = status.state !== 'lobby';
    if (this.el.hidden) return;
    const screen = this.#screens.get(this.#router.current);
    this.#showHints();
    screen.sync(status);
    if (wasHidden) screen.focus();
  }

  dispose() {
    this.doc.removeEventListener?.('keydown', this.handleKey, true);
    for (const screen of this.#screens.values()) screen.dispose();
    super.dispose();
  }
}
