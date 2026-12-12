import { Hud } from '../../Hud.js';
import { HudAssets } from './HudAssets.js';
import { PlayerStatus } from './PlayerStatus.js';
import { HealthWidget } from './HealthWidget.js';
import { StaminaWidget } from './StaminaWidget.js';
import { AmmoWidget } from './AmmoWidget.js';
import { StatusLine } from './StatusLine.js';
import { ObjectiveCornerWidget } from './ObjectiveCornerWidget.js';
import { CrosshairWidget } from './CrosshairWidget.js';
import { DamageOverlay } from './DamageOverlay.js';
import { PromptWidget } from './PromptWidget.js';
import { EventCard } from './EventCard.js';
import { TeamWidget } from './TeamWidget.js';
import { PinnedAlertWidget } from './PinnedAlertWidget.js';
import { InventoryWidget } from './InventoryWidget.js';
import { SlashWidget } from './SlashWidget.js';
import { ObjectiveWidget } from './ObjectiveWidget.js';
import { ObjectiveBarWidget } from './ObjectiveBarWidget.js';
import { TallyWidget } from './TallyWidget.js';
import { BossBarWidget } from './BossBarWidget.js';
import { StoryBeatWidget } from './StoryBeatWidget.js';
import { CarryWidget } from './CarryWidget.js';
import { LobbyScreen } from './LobbyScreen.js';
import { GameOverScreen } from './GameOverScreen.js';
import { VictoryScreen } from './VictoryScreen.js';
import { GameClearScreen } from './GameClearScreen.js';
import { ContinueGuard } from './ContinueGuard.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The in-game HUD: a composite of HudWidget objects on one layer above the 3D view.
 * It extends the viewer's Hud, so the start prompt, the error panel and the info text keep working.
 *
 * To add an element: write a HudWidget subclass in this folder and add one line to `standard()`.
 */
export class SurvivalHud extends Hud {
  /**
   * @param {HTMLElement} root   element holding #start, #error and #info (document.body)
   * @param {EventBus} events    the game's event bus
   * @param {string} playerId    the player this screen belongs to
   */
  constructor(root, events, playerId, status = new PlayerStatus(), { i18n = I18n.default } = {}) {
    super(root);
    const doc = root.ownerDocument;
    this.doc = doc;
    this.events = events;
    this.playerId = playerId;
    this.status = status;
    this.i18n = i18n;
    this.widgets = [];
    this.layer = doc.createElement('div');
    this.layer.className = 'hud';
    this.assets = new HudAssets(doc).install(this.layer);
    root.appendChild(this.layer);
    const instructions = this.start.querySelector('p');
    if (instructions) instructions.textContent = i18n.t('hud.instructions');
    this._unsubscribeHud = [
      i18n.onChange(() => {
        if (instructions) instructions.textContent = i18n.t('hud.instructions');
      }),
    ];
  }

  /**
   * The HUD with every finished widget.
   * @param {{lobby?: LobbyScreen|null, leadsOn?: () => boolean}} [options]  lobby: start screen to use instead of
   *   the plain one; leadsOn: whether a win here goes straight on to the next chapter (PlayerStatus.continues)
   */
  static standard(root, events, playerId, { lobby = null, extra = [], i18n = I18n.default, leadsOn = () => false } = {}) {
    return SurvivalHud.compose(new SurvivalHud(root, events, playerId, new PlayerStatus({ leadsOn }), { i18n }), {
      lobby: lobby ?? new LobbyScreen(root.ownerDocument, { i18n }), extra,
    });
  }

  /**
   * Adds the standard widget set to `hud`; online play passes its own crosshair and screens.
   * @param {SurvivalHud} hud
   * @param {{lobby: LobbyScreen, crosshair?: HudWidget, extra?: HudWidget[]}} parts
   */
  static compose(hud, { lobby, crosshair = null, extra = [] }) {
    const doc = hud.doc;
    const language = { i18n: hud.i18n };
    // The overlay goes first so every other widget is drawn on top of it.
    hud.add(new DamageOverlay(doc))
      .add(new HealthWidget(doc, language))
      .add(new AmmoWidget(doc, language))
      .add(new StatusLine(doc, language))
      .add(crosshair ?? new CrosshairWidget(doc))
      .add(new PromptWidget(doc, language))
      .add(new EventCard(doc, language))
      .add(new TeamWidget(doc, language))
      .add(new StaminaWidget(doc))
      .add(new InventoryWidget(doc))
      .add(new SlashWidget(doc))
      .add(new ObjectiveWidget(doc, language))
      .add(new ObjectiveBarWidget(doc, language))
      .add(new TallyWidget(doc, language))
      .add(new CarryWidget(doc, language))
      .add(new BossBarWidget(doc, language))
      .add(new StoryBeatWidget(doc, language))
      .add(new PinnedAlertWidget(doc, language))
      .add(new ObjectiveCornerWidget(doc, language))
      .add(lobby)
      .add(new GameOverScreen(doc, language))
      .add(new VictoryScreen(doc, language))
      .add(new GameClearScreen(doc, language))
      .add(new ContinueGuard(doc));
    for (const widget of extra) hud.add(widget);
    return hud;
  }

  onStartClick(handler) {
    if (this._startHandler) this.start.removeEventListener('click', this._startHandler);
    this._startHandler = handler;
    super.onStartClick(handler);
    for (const widget of this.widgets) widget.onStartClick?.(handler);
  }

  setStartVisible(visible) {
    for (const widget of this.widgets) widget.setStartVisible?.(visible);
    super.setStartVisible(visible && !this.widgets.some(widget => widget.blocksStart));
  }

  /** True while any layer asks the player to take the mouse back: the plain start prompt or the pause screen. */
  get resumeLayerShown() {
    return super.resumeLayerShown || this.widgets.some(widget => widget.offersResume === true);
  }

  add(widget) {
    widget.mount(this.layer).bind(this.events, this.playerId);
    this.widgets.push(widget);
    return this;
  }

  /** Called by App once per frame while the game runs; `dt` in seconds. */
  updateGame(dt, session) {
    const status = this.status.read(session, this.playerId);
    for (const widget of this.widgets) {
      widget.sync(status);
      widget.tick(dt);
    }
  }

  dispose() {
    for (const unsub of this._unsubscribeHud) unsub?.();
    if (this._startHandler) this.start.removeEventListener('click', this._startHandler);
    for (const widget of this.widgets) widget.dispose();
    this.widgets.length = 0;
    this.assets.dispose();
    this.layer.remove();
  }
}
