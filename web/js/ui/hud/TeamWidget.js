import { EVENTS } from '../../game/events.js';
import { HudWidget } from './HudWidget.js';
import { TeamPresentation } from './logic/TeamPresentation.js';
import { HealthMeter } from './logic/HealthMeter.js';
import { HeroPortrait } from './menu/HeroPortrait.js';
import { HERO_APPEARANCES } from '../../play/heroAppearances.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * Teammates, bottom left above your own health: a call sign and a very thin bar each.
 * A teammate who is down gets a red call sign, the down mark and the word DOWN, so the state
 * does not rest on colour alone.
 * With nobody else in the game the widget is empty.
 */
export class TeamWidget extends HudWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'team', { holdSeconds: 4 });
    this.i18n = i18n;
    /** One entry per teammate, in the order of PlayerStatus.mates. */
    this.rows = [];
    this._unsubscribe.push(i18n.onChange(() => {
      for (const row of this.rows) this._translate(row);
    }));
  }

  bind(events) {
    // A teammate being hit is worth a glance even before the numbers arrive.
    this.listen(events, EVENTS.ENTITY_DAMAGED, detail => {
      if (this.rows.some(row => row.id === detail.entity.id)) this.attention.poke();
    });
  }

  sync(status) {
    const mates = status.mates;
    if (!this._sameTeam(mates)) this._build(mates);
    let trouble = false;
    for (let index = 0; index < mates.length; index++) {
      const mate = mates[index];
      const row = this.rows[index];
      if (row.meter.set(mate.health, mate.maxHealth) !== 'same') {
        row.fill.style.transform = 'scaleX(' + row.meter.ratio.toFixed(4) + ')';
        row.el.classList.toggle('is-low', row.meter.low);
        this.attention.poke();
      }
      if (mate.down !== row.down) {
        row.down = mate.down;
        row.el.classList.toggle('is-down', mate.down);
        this.attention.poke();
      }
      const hero = mate.hero ?? null;
      if (mate.name !== row.name.textContent || hero !== row.hero) {
        row.name.textContent = mate.name;
        row.hero = hero;
        this._avatar(row, mate.name);
      }
      if (Boolean(mate.healing) !== row.healing) {
        row.healing = Boolean(mate.healing);
        row.icon.hidden = !row.healing;
        this.attention.poke();
      }
      trouble = trouble || mate.down || row.meter.low;
    }
    this.attention.pin(trouble);
  }

  _sameTeam(mates) {
    if (mates.length !== this.rows.length) return false;
    for (let index = 0; index < mates.length; index++) {
      if (mates[index].id !== this.rows[index].id) return false;
    }
    return true;
  }

  _build(mates) {
    for (const row of this.rows) row.el.remove();
    this.rows = mates.map(mate => {
      const el = this.part('div', 'hud-team__row');
      const avatar = this.part('span', 'hud-team__avatar', el);
      avatar.setAttribute('aria-hidden', 'true');
      const name = this.part('span', 'hud-team__name', el);
      const icon = this.part('span', 'hud-team__healing', el);
      icon.textContent = TeamPresentation.healingIcon.glyph;
      icon.setAttribute('role', 'img');
      icon.hidden = true;
      const state = this.part('span', 'hud-team__state hud-down', el);
      const fill = this.part('i', 'hud-team__fill', this.part('div', 'hud-team__bar', el));
      const row = { id: mate.id, el, fill, name, avatar, icon, state, healing: false, meter: new HealthMeter(), down: false, hero: undefined };
      this._translate(row);
      return row;
    });
  }

  /** The round picture before a name: the face of the hero the teammate picked, else their initials. */
  _avatar(row, name) {
    const look = HERO_APPEARANCES.find(candidate => candidate.id === row.hero) ?? null;
    row.avatar.classList.toggle('has-hero', Boolean(look));
    if (look) HeroPortrait.draw(row.avatar, look, { crop: 'head' });
    else row.avatar.textContent = TeamPresentation.avatar(name);
  }

  _translate({ state, icon }) {
    state.textContent = this.i18n.t('team.down');
    const label = this.i18n.t('team.carriesHealing');
    icon.setAttribute('title', label);
    icon.setAttribute('aria-label', label);
  }
}
