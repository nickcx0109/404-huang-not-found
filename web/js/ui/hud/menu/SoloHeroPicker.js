import { HeroCard } from './HeroCard.js';
import { HEROES } from '../../../game/heroes/heroes.js';
import { HERO_APPEARANCES } from '../../../play/heroAppearances.js';
import { I18n } from '../../../i18n/I18n.js';

/**
 * The solo setup screen's 「你的角色」 row (G73): the online hero cards, small, writing Settings.soloHero. Looks only.
 * Pressing the chosen card again gives it up.
 * Under the cards one more toggle button, 「不選角色」 (G81), goes back to "not chosen" (null, as single player always
 * looked); it is the selected one until a card is pressed.
 */
export class SoloHeroPicker {
  /** @param {Document} doc  @param {Settings} settings  @param {{i18n?: I18n}} [options] */
  constructor(doc, settings, { i18n = I18n.default } = {}) {
    this.settings = settings;
    this.i18n = i18n;
    this.el = doc.createElement('div');
    this.el.className = 'hud-heroes is-compact';
    this.el.setAttribute('role', 'group');
    this.label = doc.createElement('p');
    this.label.className = 'hud-net-field-label';
    this.cards = HEROES.map(hero => {
      const look = HERO_APPEARANCES.find(candidate => candidate.id === hero.id) ?? null;
      return new HeroCard(doc, hero, look, { i18n, onPick: id => this.choose(this.settings.get('soloHero') === id ? null : id) });
    });
    this.clearButton = doc.createElement('button');
    this.clearButton.type = 'button';
    // The same toggle button as the other rows' choices.
    this.clearButton.className = 'hud-net-chapter hud-heroes__none';
    this.clearButton.onclick = () => this.choose(null);
    this.note = doc.createElement('p');
    this.note.className = 'hud-net-note';
    // The label, the "no hero" button and the note span the card grid's width.
    this.label.classList.add('hud-heroes__wide');
    this.clearButton.classList.add('hud-heroes__wide');
    this.note.classList.add('hud-heroes__wide');
    this.el.appendChild(this.label);
    for (const card of this.cards) this.el.appendChild(card.el);
    this.el.appendChild(this.clearButton);
    this.el.appendChild(this.note);
    this.retranslate();
    this.refresh();
  }

  /** The three cards, in hero order (for the arrow keys). */
  get buttons() {
    return this.cards.map(card => card.el);
  }

  choose(id) {
    const chosen = this.settings.set('soloHero', id);
    this.refresh();
    return chosen;
  }

  refresh() {
    const chosen = this.settings.get('soloHero');
    for (const card of this.cards) {
      const mine = card.hero.id === chosen;
      // Alone you are the first seat, so your frame is that seat's colour.
      card.show({ state: mine ? 'mine' : 'free', owner: '', slot: mine ? 1 : null }, this.i18n);
    }
    const none = chosen === null;
    this.clearButton.setAttribute('aria-pressed', String(none));
    this.clearButton.classList.toggle('is-selected', none);
  }

  retranslate() {
    const text = this.i18n.t('solo.hero.label');
    this.label.textContent = text;
    this.el.setAttribute('aria-label', text);
    this.note.textContent = this.i18n.t('solo.hero.note');
    this.clearButton.textContent = this.i18n.t('solo.hero.none');
    for (const card of this.cards) card.retranslate(this.i18n);
  }

  dispose() {
    for (const card of this.cards) card.dispose();
    this.clearButton.onclick = null;
  }
}
