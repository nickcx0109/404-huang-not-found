import { Shot } from './Shot.js';
import { createCardLayouts } from './CardLayouts.js';

const layouts = createCardLayouts();

/**
 * A text card on a dark page, in one of two layouts picked by `layout`:
 *
 *   mission    `{ title, items: [...] }`  a title with a numbered list (① ② ③)
 *   character  `{ image, name, weapon?, line? }`  a framed picture with name, weapon and one line
 *
 * Both reveal their parts one by one and last until the last part has been shown for a moment
 * (`holdSeconds`, default 1.6) unless `duration`, `captions` or a `voice` say otherwise.
 *
 * Why this is not a subclass of `TitleShot`: a title card is an empty black page whose only
 * content is the captions the player types on it, so there is nothing to reuse, and a card needs
 * what a title does not have (pictures to preload, its own timing, elements that animate).
 * The two layouts are Strategy classes in `CardLayouts`, so there is no `if (layout === ...)` here.
 */
export class CardShot extends Shot {
  static durationFor(spec, fallback) {
    return fallback ?? layouts.create(spec, file => file).duration;
  }

  constructor(spec, options) {
    super(spec, options);
    this.layout = layouts.create(spec, options.assetUrl);
  }

  get pictures() {
    return this.layout.pictures;
  }

  resolveDuration(fallback) {
    return fallback ?? this.layout.duration;
  }

  build() {
    return this.layout.build();
  }

  update(progress, timing) {
    this.layout.update(timing?.time ?? 0, progress);
  }

  unmount() {
    this.layout.unmount();
    super.unmount();
  }
}
