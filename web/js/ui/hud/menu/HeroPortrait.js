import { addHeroBody } from '../../../play/bodies/heroBodies.js';

/** The part of the figure each crop shows, in metres: [left, bottom, width, height]. */
const CROPS = Object.freeze({
  full: Object.freeze([-0.6, 0, 1.2, 1.92]),
  head: Object.freeze([-0.26, 1.36, 0.52, 0.52]),
});

const round = value => Math.round(value * 1000) / 1000;
const hex = colour => '#' + colour.toString(16).padStart(6, '0');

/**
 * A hero drawn from the front as flat shapes, from the same parts as the 3D model (heroParts.js),
 * so a card shows the figure the team will see in the game. It stands in until the comic portraits
 * are drawn (MODEL_WISHLIST.md); only this class has to change then.
 */
export class HeroPortrait {
  /**
   * The parts as front-view polygons, far ones first. Each is { fill, points: [[x, y], ...], depth }
   * in metres with y up; x is mirrored, because the hero faces the viewer.
   */
  static shapes(look) {
    const shapes = [];
    addHeroBody(look, (joint, colour, x, y, z, width, height, depth, taper = 0.8, tilt = 0) => {
      const half = width / 2 * look.width;
      const corners = [[-half, -height / 2], [half, -height / 2], [half * taper, height / 2], [-half * taper, height / 2]];
      const cos = Math.cos(tilt);
      const sin = Math.sin(tilt);
      const points = corners.map(([px, py]) => [-(px * cos - py * sin + x * look.width), px * sin + py * cos + y]);
      shapes.push({ fill: hex(colour), points, depth: z });
    });
    // The hero faces -Z: what is further along +Z is behind and is drawn first.
    return shapes.sort((a, b) => b.depth - a.depth);
  }

  /** @param {'full'|'head'} [crop]  @returns {string} an <svg> element as text */
  static markup(look, { crop = 'full' } = {}) {
    const [left, bottom, width, height] = CROPS[crop] ?? CROPS.full;
    const top = bottom + height;
    const polygons = HeroPortrait.shapes(look).map(({ fill, points }) =>
      '<polygon fill="' + fill + '" points="' + points.map(([x, y]) => round(x) + ',' + round(top - y)).join(' ') + '"/>').join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + [left, 0, width, height].join(' ')
      + '" aria-hidden="true" focusable="false">' + polygons + '</svg>';
  }

  /** Puts the portrait into `node` (any element). */
  static draw(node, look, options) {
    node.innerHTML = look ? HeroPortrait.markup(look, options) : '';
    return node;
  }
}
