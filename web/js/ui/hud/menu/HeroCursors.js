/**
 * The name tags above the hero cards: one per person, in their seat colour, over the hero they are
 * looking at, filled in once it is theirs. A tag is kept per player, so CSS slides it to the next
 * card instead of drawing a new one.
 */
export class HeroCursors {
  /** How far apart two tags on one card are, in em of the tag: its width (menu.css) and a gap. */
  static STEP_EM = 5.8;

  /** @param {Document} doc  @param {readonly string[]} heroIds  the cards, left to right */
  constructor(doc, heroIds) {
    this.doc = doc;
    this.heroIds = heroIds;
    this.el = doc.createElement('div');
    this.el.className = 'hud-hero-cursors';
    this.el.setAttribute('aria-hidden', 'true');
    /** Player id -> their tag. */
    this.tags = new Map();
  }

  /** @param {ReturnType<import('../logic/HeroLineup.js').HeroLineup['cursors']>} cursors */
  show(cursors) {
    const pointing = cursors.filter(cursor => this.heroIds.includes(cursor.hero));
    const seen = new Set();
    for (const cursor of pointing) {
      seen.add(cursor.id);
      let tag = this.tags.get(cursor.id);
      if (!tag) {
        tag = this.doc.createElement('span');
        this.tags.set(cursor.id, tag);
        this.el.appendChild(tag);
      }
      // Players on one card stand side by side, centred over it.
      const together = pointing.filter(other => other.hero === cursor.hero);
      const shift = together.indexOf(cursor) - (together.length - 1) / 2;
      const centre = (this.heroIds.indexOf(cursor.hero) + 0.5) / this.heroIds.length * 100;
      tag.className = 'hud-hero-cursor is-slot-' + cursor.slot + (cursor.locked ? ' is-locked' : '') + (cursor.you ? ' is-you' : '');
      tag.textContent = cursor.name;
      tag.style.left = 'calc(' + centre + '% + ' + (shift * HeroCursors.STEP_EM) + 'em)';
    }
    for (const [id, tag] of this.tags) {
      if (seen.has(id)) continue;
      tag.remove();
      this.tags.delete(id);
    }
  }
}
