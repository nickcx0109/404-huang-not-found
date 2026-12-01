import { HeroPortrait } from './HeroPortrait.js';

/**
 * One hero in the hero select: the figure, the code name, what they look like, their weapon,
 * and whether the hero is free, yours, or taken by a teammate. The whole card is a button;
 * a hero someone else has cannot be pressed.
 */
export class HeroCard {
  /**
   * @param {Document} doc
   * @param {{id: string, weapon: string}} hero
   * @param {object|null} look  the hero's HERO_APPEARANCES entry
   * @param {{i18n: I18n, onPick: (heroId: string) => void}} options
   */
  constructor(doc, hero, look, { i18n, onPick }) {
    this.hero = hero;
    this.state = 'free';
    this.owner = '';
    const node = (tag, className, parent) => {
      const child = doc.createElement(tag);
      child.className = className;
      parent?.appendChild(child);
      return child;
    };
    this.el = node('button', 'hud-hero');
    this.el.type = 'button';
    this.el.onclick = () => onPick(hero.id);
    this.el.addEventListener?.('pointerenter', () => { if (!this.el.disabled) this.el.focus?.({ preventScroll: true }); });
    this.portrait = HeroPortrait.draw(node('span', 'hud-hero__portrait', this.el), look);
    const words = node('span', 'hud-hero__words', this.el);
    this.name = node('span', 'hud-hero__name', words);
    this.look = node('span', 'hud-hero__look', words);
    this.weapon = node('span', 'hud-hero__weapon', words);
    this.status = node('span', 'hud-hero__state', words);
    this.retranslate(i18n);
  }

  /** The words on a card, as plain text. */
  static describe(hero, i18n, { state = 'free', owner = '' } = {}) {
    return {
      name: i18n.t('hero.' + hero.id + '.name'),
      look: i18n.t('hero.' + hero.id + '.look'),
      weapon: i18n.t('heroes.weapon', { weapon: i18n.t('hero.weapon.' + hero.weapon) }),
      state: state === 'mine' ? i18n.t('heroes.mine') : state === 'taken' ? i18n.t('heroes.taken', { name: owner }) : i18n.t('heroes.free'),
    };
  }

  /** @param {{state: 'free'|'mine'|'taken', owner: string}} card  from HeroLineup.cards */
  show(card, i18n) {
    this.state = card.state;
    this.owner = card.owner;
    this.el.disabled = card.state === 'taken';
    this.el.classList.toggle('is-mine', card.state === 'mine');
    this.el.classList.toggle('is-taken', card.state === 'taken');
    this.el.setAttribute('aria-pressed', card.state === 'mine' ? 'true' : 'false');
    this.retranslate(i18n);
  }

  retranslate(i18n) {
    const text = HeroCard.describe(this.hero, i18n, { state: this.state, owner: this.owner });
    this.name.textContent = text.name;
    this.look.textContent = text.look;
    this.weapon.textContent = text.weapon;
    this.status.textContent = text.state;
  }

  dispose() {
    this.el.onclick = null;
  }
}
