import { MissionLayout } from './MissionLayout.js';
import { CharacterLayout } from './CharacterLayout.js';

/**
 * Registry (Factory) from the `layout` of a card shot to its layout class, the same idea as
 * `ShotTypes`: a new kind of card is a new class and one `register` call, and `CardShot`
 * never checks the layout name itself. A layout class offers `pictures`, `duration`,
 * `build()`, `update(time, progress)` and `unmount()`.
 */
export class CardLayouts {
  #layouts = new Map();

  register(name, LayoutClass) {
    if (this.#layouts.has(name)) throw new Error(`Card layout "${name}" is already registered`);
    this.#layouts.set(name, LayoutClass);
    return this;
  }

  has(name) {
    return this.#layouts.has(name);
  }

  create(spec, assetUrl) {
    const LayoutClass = this.#layouts.get(spec.layout);
    if (!LayoutClass) {
      throw new RangeError(`Unknown card layout "${spec.layout}" (known: ${[...this.#layouts.keys()].join(', ')})`);
    }
    return new LayoutClass(spec, assetUrl);
  }
}

export function createCardLayouts() {
  return new CardLayouts()
    .register('mission', MissionLayout)
    .register('character', CharacterLayout);
}
