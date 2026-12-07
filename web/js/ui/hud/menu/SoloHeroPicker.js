import { HeroCard } from './HeroCard.js';
import { HEROES } from '../../../game/heroes/heroes.js';
import { HERO_APPEARANCES } from '../../../play/heroAppearances.js';
import { I18n } from '../../../i18n/I18n.js';

/**
 * The solo setup screen's 「你的角色」 row (G73): the online hero cards, small, writing Settings.soloHero. Looks only;
 * there is no way back to "not chosen" once a card is pressed.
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
      return new HeroCard(doc, hero, look, { i18n, onPick: id => this.choose(id) });
    });
    this.note = doc.createElement('p');
    this.note.className = 'hud-net-note';
    // The label and the note span the card grid's width.
    this.label.classList.add('hud-heroes__wide');
    this.note.classList.add('hud-heroes__wide');
    this.el.appendChild(this.label);
    for (const card of this.cards) this.el.appendChild(card.el);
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
    for (const card of this.cards) card.show({ state: card.hero.id === chosen ? 'mine' : 'free', owner: '' }, this.i18n);
  }

  retranslate() {
    const text = this.i18n.t('solo.hero.label');
    this.label.textContent = text;
    this.el.setAttribute('aria-label', text);
    this.note.textContent = this.i18n.t('solo.hero.note');
    for (const card of this.cards) card.retranslate(this.i18n);
  }

  dispose() {
    for (const card of this.cards) card.dispose();
  }
}
