import { HeroPortrait } from './HeroPortrait.js';

/**
 * One hero in a hero select: only the picture. The whole card is a button; its frame takes the colour
 * of whoever has the hero, and a hero someone else has cannot be pressed. The code name and who has
 * it are the button's spoken label.
 */
export class HeroCard {
  /**
   * @param {Document} doc
   * @param {{id: string}} hero
   * @param {object|null} look  the hero's HERO_APPEARANCES entry
   * @param {{i18n: I18n, onPick: (heroId: string) => void, onWant?: (heroId: string) => void}} options
   *   `onWant`: the player's pointer or focus is on the card
   */
  constructor(doc, hero, look, { i18n, onPick, onWant = null }) {
    this.hero = hero;
    this.state = 'free';
    this.owner = '';
    this.slot = null;
    this.el = doc.createElement('button');
    this.el.className = 'hud-hero';
    this.el.type = 'button';
    this.el.onclick = () => onPick(hero.id);
    const want = () => { if (!this.el.disabled) onWant?.(hero.id); };
    this.el.addEventListener?.('pointerenter', () => {
      if (this.el.disabled) return;
      this.el.focus?.({ preventScroll: true });
      want();
    });
    this.el.addEventListener?.('focus', want);
    const portrait = doc.createElement('span');
    portrait.className = 'hud-hero__portrait';
    this.el.appendChild(portrait);
    this.portrait = HeroPortrait.draw(portrait, look);
    this.retranslate(i18n);
  }

  /** What the card says to a screen reader. */
  static describe(hero, i18n, { state = 'free', owner = '' } = {}) {
    return {
      name: i18n.t('hero.' + hero.id + '.name'),
      state: state === 'mine' ? i18n.t('heroes.mine') : state === 'taken' ? i18n.t('heroes.taken', { name: owner }) : i18n.t('heroes.free'),
    };
  }

  /** @param {{state: 'free'|'mine'|'taken', owner: string, slot?: number|null}} card  from HeroLineup.cards */
  show(card, i18n) {
    this.state = card.state;
    this.owner = card.owner;
    this.el.disabled = card.state === 'taken';
    this.el.classList.toggle('is-mine', card.state === 'mine');
    this.el.classList.toggle('is-taken', card.state === 'taken');
    if (this.slot) this.el.classList.remove('is-slot-' + this.slot);
    this.slot = card.slot ?? null;
    if (this.slot) this.el.classList.add('is-slot-' + this.slot);
    this.el.setAttribute('aria-pressed', card.state === 'mine' ? 'true' : 'false');
    this.retranslate(i18n);
  }

  retranslate(i18n) {
    const text = HeroCard.describe(this.hero, i18n, { state: this.state, owner: this.owner });
    this.el.setAttribute('aria-label', text.name + ' ' + text.state);
  }

  dispose() {
    this.el.onclick = null;
  }
}
