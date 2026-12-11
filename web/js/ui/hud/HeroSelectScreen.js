import { ScreenWidget } from './ScreenWidget.js';
import { HeroCard } from './menu/HeroCard.js';
import { HeroCursors } from './menu/HeroCursors.js';
import { HeroLineup } from './logic/HeroLineup.js';
import { HEROES, HERO_IDS } from '../../game/heroes/heroes.js';
import { HERO_APPEARANCES } from '../../play/heroAppearances.js';
import { teamErrorText } from '../../net/teamErrors.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * Hero select (online only), shown after the host pressed start: three HeroCards, one per hero,
 * with each player's name tag (HeroCursors) over the one they are looking at.
 * Each player picks one and may press it again to give it back; the server decides who gets a hero
 * two players want (the loser reads 「這個角色剛被選走了」). A moment after everyone has picked the
 * game begins by itself. The host also gets a button to begin at once, giving the undecided the
 * heroes that are left.
 * The screen only reports what the player does (`onPick`, `onUnpick`, `onWant`, `onForce`,
 * `onLeave`); it never talks to the server.
 */
export class HeroSelectScreen extends ScreenWidget {
  /**
   * @param {Document} doc
   * @param {{i18n?: I18n, now?: () => number, settleMs?: number}} [options]
   *   now: milliseconds; settleMs: how long after the screen appears a press on a card is still
   *   taken for the press that brought the screen up (the host's Enter on 「開始遊戲」, repeated)
   */
  constructor(doc, { i18n = I18n.default, now = () => globalThis.performance?.now?.() ?? Date.now(), settleMs = 400 } = {}) {
    super(doc, 'hero-screen', null, { i18n });
    this._now = now;
    this._settleMs = settleMs;
    this._shownAt = -Infinity;
    this._mineAt = -Infinity;
    this._wanted = null;
    this._choosing = false;
    this._autoFocus = false;
    this.stage = this.part('div', 'hud-hero-stage', this.panel);
    this.cursors = new HeroCursors(doc, HERO_IDS);
    this.stage.appendChild(this.cursors.el);
    this.list = this.part('div', 'hud-heroes', this.stage);
    this.cards = HEROES.map(hero => {
      const look = HERO_APPEARANCES.find(candidate => candidate.id === hero.id) ?? null;
      const card = new HeroCard(doc, hero, look, { i18n: this.i18n, onPick: id => this.choose(id), onWant: id => this.look(id) });
      this.list.appendChild(card.el);
      return card;
    });
    this.error = this.part('p', 'hud-net-status is-error', this.panel);
    this.error.setAttribute('aria-live', 'polite');
    const actions = this.part('div', 'hud-room-actions', this.panel);
    this.leaveButton = this.part('button', 'hud-net-leave', actions);
    this.leaveButton.type = 'button';
    this.forceNote = this.part('p', 'hud-net-note', this.panel);
    // ScreenWidget made the title, the summary, the hint and the button; put everything in reading order.
    actions.insertBefore?.(this.button, this.leaveButton);
    for (const node of [this.title, this.summary, this.stage, this.error, this.hint, actions, this.forceNote]) {
      this.panel.appendChild(node);
    }
    this.button.classList.add('hud-net-leave');
    this.button.classList.remove('hud-screen-action');
    this._lineup = '';
    this._translate();
    this._unsubscribeScreen.push(this.i18n.onChange(() => {
      this._translate();
      this._lineup = '';
      if (this._lastStatus) this.sync(this._lastStatus);
    }));
  }

  /** What the line under the cards says: choose, wait for someone, or all set. */
  static waiting(roster, i18n = I18n.default) {
    if (HeroLineup.complete(roster)) return i18n.t('heroes.confirming');
    if (!HeroLineup.mine(roster)) return i18n.t('heroes.pickOne');
    return i18n.t('heroes.waiting', { names: HeroLineup.waitingFor(roster).join(i18n.t('heroes.and')) });
  }

  static describe(status, i18n = I18n.default) {
    // Also while the game is being set up after the last pick, so the team room does not flash back in.
    const starting = status.state === 'starting' && Boolean(status.hero);
    if (status.state !== 'hero-select' && !starting) return null;
    // A server that limits the choosing says for how long; the screen passes it on.
    const limit = status.pickSeconds > 0 ? ' ' + i18n.t('heroes.limit', { seconds: status.pickSeconds }) : '';
    return {
      title: i18n.t('heroes.title'),
      summary: i18n.t('heroes.summary') + limit,
      hint: starting ? i18n.t('heroes.allSet') : HeroSelectScreen.waiting(status.roster, i18n),
      action: i18n.t('heroes.force'),
    };
  }

  /**
   * The focus starts on a hero, never on 「不等了，直接開始」: a second Enter after 「開始遊戲」 must
   * not skip the choosing for the whole team.
   */
  focusFirst() {
    const card = this.cards.find(candidate => !candidate.el.disabled && candidate.state !== 'mine')
      ?? this.cards.find(candidate => !candidate.el.disabled);
    // The screen putting the focus somewhere is not the player looking at that hero.
    this._autoFocus = true;
    card?.el.focus?.({ preventScroll: true });
    this._autoFocus = false;
  }

  /** The pointer or the focus is on a hero: reported once, while this player has none. */
  look(heroId) {
    if (this._autoFocus || !this._choosing || HeroLineup.mine(this._roster) || heroId === this._wanted) return false;
    this._wanted = heroId;
    this._want?.(heroId);
    return true;
  }

  /**
   * A card was pressed: reported, unless the screen has only just appeared under the player's finger.
   * Pressing your own hero gives it back, but not with the second half of a double click.
   */
  choose(heroId) {
    if (this._now() - this._shownAt < this._settleMs) return false;
    this._wanted = null;
    if (HeroLineup.mine(this._roster) === heroId) {
      if (this._now() - this._mineAt < this._settleMs) return false;
      this._unpick?.();
      return true;
    }
    this._pick?.(heroId);
    return true;
  }

  /** @param {(heroId: string) => void} handler */
  onPick(handler) { this._pick = handler; }

  /** @param {() => void} handler  the player gives their hero back */
  onUnpick(handler) { this._unpick = handler; }

  /** @param {(heroId: string) => void} handler  the hero the player is looking at */
  onWant(handler) { this._want = handler; }

  /** @param {() => void} handler  the host's 「不等了，直接開始」 */
  onForce(handler) { this.button.onclick = handler; }

  onLeave(handler) { this.leaveButton.onclick = handler; }

  sync(status) {
    const wasHidden = this.el.hidden;
    super.sync(status);
    if (this.el.hidden) return;
    if (wasHidden) {
      this._shownAt = this._now();
      this._wanted = null;
    }
    const choosing = status.state === 'hero-select';
    this._choosing = choosing;
    if (HeroLineup.mine(status.roster) !== HeroLineup.mine(this._roster)) this._mineAt = this._now();
    this._roster = status.roster;
    // Only the host may hurry the team, and only while someone is still choosing.
    const canForce = choosing && status.isHost !== false && !HeroLineup.complete(status.roster);
    this.button.hidden = !canForce;
    this.forceNote.hidden = !canForce;
    this.hint.classList.toggle('is-waiting', Boolean(HeroLineup.mine(status.roster)));
    const lineup = JSON.stringify(status.roster) + '_' + status.state;
    if (lineup !== this._lineup) {
      this._lineup = lineup;
      const cards = HeroLineup.cards(status.roster, HERO_IDS);
      this.cursors.show(HeroLineup.cursors(status.roster));
      for (let index = 0; index < this.cards.length; index++) {
        this.cards[index].show(cards[index], this.i18n);
        // Once the game is being set up nothing can change any more.
        if (!choosing) this.cards[index].el.disabled = true;
      }
      // The card that had the focus may just have been taken: keep the focus on something that can be pressed.
      const active = this.doc.activeElement;
      if (!active || active.disabled || this.el.contains?.(active) === false) this.focusFirst();
    }
    const notice = status.notice ? teamErrorText(status.notice, this.i18n) : '';
    if (this.error.textContent !== notice) this.error.textContent = notice;
  }

  _translate() {
    this.list.setAttribute('aria-label', this.i18n.t('heroes.title'));
    this.leaveButton.textContent = this.i18n.t('team.leave');
    this.forceNote.textContent = this.i18n.t('heroes.forceNote');
    for (const card of this.cards) card.retranslate(this.i18n);
  }

  dispose() {
    for (const card of this.cards) card.dispose();
    this.leaveButton.onclick = null;
    this._pick = null;
    this._unpick = null;
    this._want = null;
    super.dispose();
  }
}
